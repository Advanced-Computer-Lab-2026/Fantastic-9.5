// Advisor side of office hours (#98): publish blocks of slots, list them, delete them and block slots.
import mongoose from 'mongoose';
import { OfficeHourBlock } from '../models/OfficeHourBlock.js';
import { OfficeHourSlot } from '../models/OfficeHourSlot.js';
import { OFFICE_HOUR_MAX_SLOTS_PER_BLOCK } from '../constants/officeHours.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { campusInstant, startOfCampusDay } from '../utils/campusDate.js';
import { campusDay, generateSlots, minutesOf } from './officeHoursSlots.js';
import { withOfficeHoursLock } from './officeHoursLock.js';

// A slot as the advisor who owns it sees it: booked slots name the student and the topic.
export function advisorSlotView(slot) {
  return {
    id: String(slot._id), startsAt: slot.startsAt, endsAt: slot.endsAt, status: slot.status,
    blockReason: slot.blockReason ?? null,
    booking: slot.booking ? {
      studentName: slot.booking.student?.fullName ?? null, topic: slot.booking.topic, bookedAt: slot.booking.bookedAt,
    } : null,
  };
}

function blockView(block, slots) {
  return {
    id: String(block._id), date: block.date, startTime: block.startTime, endTime: block.endTime,
    slotLengthMinutes: block.slotLengthMinutes, location: block.location,
    startsAt: block.startsAt, endsAt: block.endsAt, slots: slots.map(advisorSlotView),
  };
}

export async function publishBlock(actor, input, now = new Date()) {
  const startsAt = campusInstant(input.date, minutesOf(input.startTime));
  const endsAt = campusInstant(input.date, minutesOf(input.endTime));
  if (startsAt <= now) throw new BadRequestError('Office hours must start in the future. Choose a later day or time.');
  const times = generateSlots(input);
  if (times.length > OFFICE_HOUR_MAX_SLOTS_PER_BLOCK) {
    throw new BadRequestError(`One block can have at most ${OFFICE_HOUR_MAX_SLOTS_PER_BLOCK} slots. Use longer slots or split the day.`);
  }
  return withOfficeHoursLock(actor.id, async (session) => {
    const clash = await OfficeHourBlock.findOne({ advisor: actor.id, startsAt: { $lt: endsAt }, endsAt: { $gt: startsAt } })
      .select('date startTime endTime').session(session).lean();
    if (clash) {
      throw new ConflictError(`These times overlap your office hours on ${clash.date} from ${clash.startTime} to ${clash.endTime}.`);
    }
    const [block] = await OfficeHourBlock.create([{ advisor: actor.id, ...input, startsAt, endsAt }], { session });
    const slots = await OfficeHourSlot.insertMany(
      times.map((time) => ({ block: block._id, advisor: actor.id, ...time })), { session });
    return blockView(block, slots);
  });
}

// The advisor's blocks from today on, each with its slots in time order.
export async function listMyBlocks(actor, now = new Date()) {
  const blocks = await OfficeHourBlock.find({ advisor: actor.id, endsAt: { $gte: startOfCampusDay(campusDay(now)) } })
    .sort({ startsAt: 1 }).lean();
  const slots = await OfficeHourSlot.find({ block: { $in: blocks.map((block) => block._id) } })
    .populate('booking.student', 'fullName').sort({ startsAt: 1 }).lean();
  return blocks.map((block) => blockView(block, slots.filter((slot) => String(slot.block) === String(block._id))));
}

// A block with bookings cannot be deleted: the students must be told first (cancel the bookings).
export async function deleteBlock(actor, id) {
  const block = await OfficeHourBlock.findOne({ _id: id, advisor: actor.id }).select('_id').lean();
  if (!block) throw new NotFoundError('These office hours no longer exist.');
  await mongoose.connection.transaction(async (session) => {
    await OfficeHourSlot.deleteMany({ block: id, status: { $ne: 'booked' } }, { session });
    if (await OfficeHourSlot.exists({ block: id }).session(session)) {
      throw new ConflictError('Students have booked some of these slots. Cancel their bookings before deleting the office hours.');
    }
    await OfficeHourBlock.deleteOne({ _id: id }, { session });
  });
  return { deleted: true };
}

// Block or free one slot, or every slot of the same block from :id to `toSlot`. All or nothing: a booked or
// started slot in the range rejects the whole change.
export async function setSlotBlock(actor, id, { status, reason, toSlot }, now = new Date()) {
  const slot = await OfficeHourSlot.findOne({ _id: id, advisor: actor.id }).select('block startsAt').lean();
  if (!slot) throw new NotFoundError('This slot no longer exists.');
  let [from, to] = [slot.startsAt, slot.startsAt];
  if (toSlot) {
    const other = await OfficeHourSlot.findOne({ _id: toSlot, advisor: actor.id, block: slot.block }).select('startsAt').lean();
    if (!other) throw new BadRequestError('Choose the end of the range from the same office hours.');
    [from, to] = other.startsAt < from ? [other.startsAt, from] : [from, other.startsAt];
  }
  const range = { block: slot.block, startsAt: { $gte: from, $lte: to } };
  const targets = await OfficeHourSlot.find(range).select('status startsAt').lean();
  if (targets.some((item) => item.status === 'booked')) {
    throw new ConflictError('A student has booked a slot in this range. Cancel that booking first.');
  }
  if (targets.some((item) => item.startsAt <= now)) throw new BadRequestError('Slots that have started cannot be changed.');
  return mongoose.connection.transaction(async (session) => {
    const result = await OfficeHourSlot.updateMany({ _id: { $in: targets.map((item) => item._id) }, status: { $ne: 'booked' } },
      { $set: { status, blockReason: reason } }, { session });
    if (result.matchedCount !== targets.length) {
      throw new ConflictError('A student just booked a slot in this range. Reload and try again.');
    }
    const updated = await OfficeHourSlot.find(range).sort({ startsAt: 1 }).session(session).lean();
    return updated.map(advisorSlotView);
  });
}
