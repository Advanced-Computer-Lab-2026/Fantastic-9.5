# Data Models — Sprints 1 and 2

Field reference for the Mongoose models in `server/src/models/`, written from the implemented code. Enums and limits live in `server/src/constants/academicRules.js`. Shared sub-schemas (`majorSemesterSchema`, `scheduleEntrySchema`, `relatedRefSchema`) live in `models/sharedSchemas.js`.

## Conventions

- Students, advisors and staff are all `User` documents. Every `student` / `advisor` / `recipient` field refs `User`; look the `StudentProfile` up by `user`.
- Never store derived values: schedule status, remaining capacity, advisor membership, completed hours and remaining courses, workflow status and blocking step.
- Seats change only through an atomic update on `slots.$[s].assignedCount` (see AGENTS.md).
- Times are minutes from midnight (8:15 = 495). Days are `saturday`–`thursday`.
- Money is integer piastres. GPA uses the German scale (0.7 best, 5.0 worst).

## Identity and people

### `User`
`fullName`, `email` (unique, lowercase), `passwordHash` (`select: false`), `role` (`student | advisor | coordinator | admin`), `isActive`.
- Students must use `@student.guc.edu.eg`, all other roles `@guc.edu.eg` (#1).
- Deactivation (#10) only sets `isActive: false`.

### `StudentProfile`
`user` (unique), `studentId` (unique, 1–2 digits, dash, 1–5 digits), `studentType` (`normal | advising`), `faculty` (`MET`), `major` (`CS | DMET`), `currentSemester` (1–10), `studyGroup` (optional), `academicStanding` (`good | probation`), `gpa` (optional), `advisingReason` (required for advising students), `currentAdvisor`, `enrollmentStatus` (`active | inactive`).
- `advisingReason`: `probation | failedOrUnattended | transfer | undeclaredMajor`.
- `currentAdvisor` is a denormalized copy of the open `AdvisorAssignment`, for list filters (#8, #52).
- For normal students, `studyGroup` is the standard schedule group assigned in #30; set it together with `Schedule.template`.

### `AdvisorProfile`
`user` (unique), `addedAt`, `removedAt`.
- Adding (#11) sets `addedAt` and clears `removedAt`; removing (#12) sets `removedAt`.
- `isInAdvisingSystem` is a virtual (`removedAt == null`). Query on `removedAt`, not the virtual.

### `AdvisorAssignment`
`student`, `advisor`, `assignedBy`, `endedAt` (null while open), `assignedAt`.
- Advisor history (#14): reassigning sets `endedAt` on the open record and creates a new one, in the same transaction that updates `StudentProfile.currentAdvisor`.

## Academic structure

### `AcademicTerm`
`academicYear` (`2026/2027`), `season` (`winter | spring | summer`), `termStartDate`, `termEndDate`, `teachingStartDate`, `teachingEndDate`, `advisingDeadline`, `swapDeadline`.
- Unique on `(academicYear, season)`. Validators check the year pair, date order, teaching dates inside the term, and deadlines not after term end.
- Update through `save()`, not `findOneAndUpdate`, or the validators are skipped.

### `Course`
`code` (unique), `name`, `creditHours`, `type` (`core | elective | huma`), `curriculum[{ major, semester }]`, `offeringSeasons[]`, `prerequisites[]` (refs to `Course`), `lectureHours`, `tutorialHours`, `labHours`.
- `curriculum` is an array because one course can sit at different semesters in different majors (DMET 502: DMET sem 5, CS sem 7).
- When any hours are set, `creditHours` must equal lecture + tutorial + lab. Language courses have no breakdown, so their hours stay 0.
- No self-prerequisite and no duplicates.

### `CourseOffering`
`course`, `term`, `instructors[]` (names), `eligibleGroups[{ major, semester }]`, `isPublished`, `slots[]`.
- A slot is a lecture, tutorial or lab group: `type`, `groupNumber`, `sessions[{ day, startMinute, endMinute, room }]`, `capacity`, `assignedCount`, plus a `remainingCapacity` virtual.
- Unique on `(course, term)`; unique `(type, groupNumber)` within an offering. `capacity` cannot drop below `assignedCount`.

## Scheduling

### `ScheduleTemplate`
`term`, `major`, `semester`, `groupNumber`, `isPublished`, `entries[]`.
- Unique on `(term, major, semester, groupNumber)`.
- An entry is `{ offering, lectureSlot, tutorialSlot, labSlot }`; the slot ids are `_id`s of `CourseOffering.slots`. A slot is set only when the course has hours of that type.
- The course-code set used for swap matching (#34) is derived from the entries.

### `Schedule`
`student`, `term`, `template` (null for advisor-built), `entries[]`, `readyForReviewAt`, `readyForReviewBy`, `processedAt`, `processedBy`, `lastUpdatedBy`.
- Unique on `(student, term)`; a course appears once per schedule.
- Sprint 2 (optional, absent on existing documents): `bachelorProject` `{ season: winter | spring, addedBy, addedAt }` (#60), and `entries[].extraHoursRequest` (`ExtraHoursRequest` ref) marking a course added through extra hours, so a reversal (#102) can revoke exactly those entries. Reopening (#82) clears `readyForReviewAt` and `processedAt`; the history lives in `ScheduleActivity`.
- Status is derived: `processedAt` set = processed; else `readyForReviewAt` set = ready for student review; else draft. No document = not started.

### `SchedulingPreference`
`student`, `term`, `items[]`, `note`.
- Unique on `(student, term)`. Items are stored in priority order (index 0 is highest).
- An item has `kind` (`preferredDay | avoidedDay | dayOff | preferredTimeRange | avoidedTimeRange | preferredGroup`) plus the fields that kind needs: `day`, `startMinute` / `endMinute`, or `course` / `groupNumber`.
- Services must reject changes after `term.advisingDeadline` (#57).

### `SwapRequest` (Sprint 2, #35–#39)
`student` (`User` ref), `term` (`AcademicTerm` ref), `currentGroupNumber` (snapshot at submission, may be null), `desiredGroupNumbers[]` (at least one), `status`, `statusChangedAt`, `statusChangedBy`.
- `status` is one of `open | completed | withdrawn | expired` (`SWAP_REQUEST_STATUSES`). Only `open` requests are active; the rest are history and are never hard-deleted.
- Partial unique index on `student` where `status: 'open'` gives one open request per student; the service checks it too. A second index on `(term, status)` serves the matching view (#36).
- `desiredGroupNumbers` are the eligible destinations (#34 exact course-code-set match) chosen at submission and are revalidated when the swap completes (#37).
- Completion (#37) and withdrawal (#39) change `status` only through a status-conditioned update (`status: 'open'`), so exactly one actor wins; both record `statusChangedAt` / `statusChangedBy`.
- Submission is blocked after `term.swapDeadline`. Once it passes, an `open` request becomes `expired` (#38, `swapExpiry.service.js`) through the same status-conditioned update, with `statusChangedAt` set and `statusChangedBy` null.
- Optional, set on completion (#37, read by #38): `completedWith` (the partner, never exposed in the matching view) and `newGroupNumber` (the group the requester moved into — the completing student's group before the exchange).

### `ScheduleActivity` (Sprint 2, #123)
`student` (`User` ref), `term` (`AcademicTerm` ref), `action`, `scheduleVersion`, `performedBy` (`User` ref), `performedByRole`, `reopenReason`, `createdAt`.
- Append-only history of staff actions on an advising schedule. `action` is `processed | reopened` (`SCHEDULE_ACTIVITY_ACTIONS`). Never update or delete entries.
- Written only by `recordScheduleActivity` (`scheduleActivity.service.js`), which the processing (#81) and reopening (#82) services must call inside their own transaction, passing `req.user` as the actor. Clients never create entries.
- `scheduleVersion` is the number of known processings of the student's schedule in the term: a `processed` entry is version N, a `reopened` entry names the version N it reopened. Reopening without a processed schedule is rejected. A processed schedule that predates activity logging may reopen as version 1 using its `processedAt` as evidence, without inventing a historical activity entry. Subsequent processing increments the latest recorded version.
- `performedByRole` snapshots the staff role. `reopenReason` is required when `action` is `reopened`.
- Indexes on `(student, createdAt)` and `createdAt` serve the per-student and global history (newest first, paged).

### `SlotChangeRequest` (Sprint 2, #40–#48)
`student`, `term`, `advisor` (snapshot of the assigned advisor at submission, for the #45 filter), `offering`, `slotType`, `currentSlot` (an `_id` of `CourseOffering.slots`), `preferenceNote` (max 500), `status`, `replacementSlot`, `responseNote`, `respondedBy`, `respondedAt`.
- `status` is `pending | approved | rejected | withdrawn`, stored and changed only with a status-conditioned update (as `SwapRequest`), so exactly one actor resolves a request.
- Approval needs a `replacementSlot` that differs from `currentSlot`; approval and rejection need `respondedBy`.
- Partial unique on `(student, offering, slotType)` where `status: 'pending'`. Also `(advisor, status, createdAt)` and `(status, createdAt)`.
- Approval moves the slot in the `Schedule` and both slots' `assignedCount` atomically (service rule).

### `MandatoryCourseRemovalRequest` (Sprint 2, #64–#69)
`student`, `course`, `term`, `requestedBy`, `reasonCategory` (`incorrectDesignation | deferral`), `reason`, `decision` (`approved | rejected`, null = pending), `decisionNote`, `decidedBy`, `decidedAt`.
- Optional #64/#69 additions: `reasonType` (`makeup1 | makeup2 | completedHours | restrictedPair`, default null for older requests), `conflictingCourse` (`Course` ref, default null), `restrictedPairVerifiedBy` (`User` ref, default null, recorded only on a verified restricted-pair approval). Services require response notes for both approval and rejection without tightening the shared model's legacy validation. See [the integration handoff](MANDATORY_COURSE_REMOVAL_HANDOFF.md).
- A decision needs `decidedBy` and `decidedAt`; rejection needs `decisionNote`.
- Partial unique on `(student, course)` while undecided.
- The mandatory list stays derived from `CourseRecord` (#61); an approved request removes the course from it.

### `ExtraHoursRequest` (Sprint 2, #83–#88, #95, #96)
`student`, `term`, `requestedBy`, `items[]` (`course`, `hours`, `kind` `repeated | new`, `unitPrice`, `subtotal`), `totalHours`, `totalAmount`, `eligibility` (`allowanceHours`, `graduatingWithinYear` snapshot), `decision`, `decisionNote`, `decidedBy`, `decidedAt`, `settlementOption` (`payNow | deferred`, null until chosen), `withdrawnAt`, `activatedAt`, `revokedAt`, `cancelledAt`, `cancelledBy`, `cancelReason`.
- Money is integer piastres, prices are snapshotted per item (`EXTRA_HOUR_PRICES_PIASTRES`), and the model checks `subtotal = hours × unitPrice` and that the totals add up.
- Status (Awaiting Payment Choice, Paid, Deferred to Next Installment, Failed, Cancelled, Refunded) is derived from these fields plus `ExtraHoursPayment`, `DeferredCharge` and `ExtraHoursReversal`.
- Withdrawal only before a decision (#96). A decision needs who, when and a note (#87). Settlement needs approval. `activatedAt` needs a settlement option (hours are active only after payment or deferral). Cancellation only on an approved request.
- Partial unique on `(student, term)` while undecided and not withdrawn.

### `ExtraHoursPayment` (Sprint 2, #91, #93, #94, #97–#101)
`request`, `student`, `attempt`, `method` (`wallet | gateway`), `amount`, `status` (`pending | succeeded | failed | cancelled`), `reference`, `walletTransaction`, `completedAt`.
- One document per attempt; a retry (#93) is a new attempt. No card data is stored, only the gateway reference.
- A succeeded payment needs `reference` and `completedAt`; a succeeded wallet payment needs `walletTransaction`; a gateway payment has none.
- Unique `(request, attempt)`, unique `reference` when set, and a partial unique on `request` where `status: 'succeeded'` (a request is paid once).

### `DeferredCharge` (Sprint 2, #92, #94, #97–#102)
`request`, `student`, `amount`, `installment` (`label`, `dueDate`; the university installment system is not modelled), `reference` (unique), `status` (`outstanding | cancelled`), `confirmedAt`, `cancelledAt`.
- A cancelled charge needs `cancelledAt`; charges are cancelled, never deleted. Partial unique on `request` while outstanding.

### `ExtraHoursReversal` (Sprint 2, #102)
`request`, `student`, `kind` (`refund | deferredCancellation`), `payment`, `deferredCharge`, `walletTransaction`, `amount`, `performedBy`, `reason`, `createdAt`.
- Append-only. A refund names one payment and its wallet credit; a deferred cancellation names one charge and never credits the wallet.
- Unique on `payment` and on `deferredCharge`, so neither can be reversed twice.

### `CalendarConnection` (Sprint 2, #116)
`user`, `provider` (`google | microsoft`), `accountEmail`, `accessToken` and `refreshToken` (`select: false`; the service encrypts them), `tokenExpiresAt`, `scopes[]`, `status` (`connected | revoked | error`), `lastSyncedAt`, `lastSyncError`, `syncedEvents[]` (`offering`, `slot`, `providerEventId`).
- OAuth only: no password field. A new connected document needs an access token. One synced event per slot. Unique on `(user, provider)`. Events use `UNIVERSITY_TIMEZONE`.

### `Notification` (Sprint 2 extension, #117, #119–#121)
New optional `dedupeKey`: a partial unique index on `(recipient, dedupeKey)` (only when set) makes reminders and event notifications idempotent. `related.kind` values used by Sprint 2: `swapRequest`, `slotChangeRequest`, `mandatoryCourseRemovalRequest`, `extraHoursRequest`, `extraHoursPayment`, `deferredCharge`, `extraHoursReversal`, `graduationPlan`, `exitExamRequest`, `schedule`.
- #121 uses existing fields only. `related.kind: 'academicTerm'` links a staff summary to its term. `dedupeKey` is `advisingDeadline:<termId>:<deadlineISO>:<windowHours>h`, scoped by the existing recipient index. Insert-only upserts preserve read state and history. No schedule status or reminder counter is added to a shared model.

### `GraduationPlan` (Sprint 2, #103–#107)
`student`, `createdBy`, `terms[{ academicYear, season, courses[] }]`, `exitExamRequest`, `submittedAt`.
- Terms are year + season (future terms usually have no `AcademicTerm` yet); each has at least one course and appears once.
- Status is derived: `submittedAt` null = private draft visible only to `createdBy`. A draft may be unfinished (#106); what it still lacks is derived on read, never stored.
- Unique on `(student, createdBy)` while `submittedAt` is null, so an Advisor has one draft per student.
- Submitting (#107) sets `submittedAt` once the plan is complete; it is then read-only and awaits the Coordinator's decision. Only one plan per student awaits a decision at a time.
- Updates (#104) and deletes (#105) are allowed only for `createdBy` while `submittedAt` is null; `__v` is the version a client must send back. Deleting removes the draft document; submitted plans are never deleted.
- `exitExamRequest` is set when an approved exit exam replaces the one failed course left out of the plan (#103).

### `ExitExamRequest` (Sprint 2, #108)
`student`, `course`, `reasonType` (`notOffered | noValidPlacement | other`), `reason`, `requestedBy`, `decision` (`approved | rejected`, null while pending), `decidedAt`, `decidedBy`.
- Created by #108 only for the student's single remaining failed course. Unique on `(student, course)` while `decision` is null. Only `decision: 'approved'` lets a graduation plan omit its failed course.
- Still needed by later stories: `ExitExamRequest.responseNote` (#109), and on `GraduationPlan` a Coordinator `decision` (`accepted | rejected`), `decisionNote`, `decidedBy`, `decidedAt` plus a way to keep decision history when a rejection returns the plan to a draft (#113).

## Academic history

### `CourseRecord`
`student`, `course`, `academicYear`, `sitting` (`winter | spring | summer | makeup1 | makeup2`), `status` (`passed | failed | unattended | current`), `grade`.
- `grade` is required for `passed` and `failed`.
- Unique on `(student, course, academicYear, sitting)`. Used for #54, #55, #61; remaining courses and completed hours are derived from these.

## Money and messaging

### `Wallet`
`student` (unique), `balance` (integer piastres, never negative).
- Change the balance only with an atomic `$inc` in the same transaction that appends the `WalletTransaction`.

### `WalletTransaction`
`wallet`, `type` (`refundCredit | paymentDebit`), `amount` (positive piastres), `balanceAfter`, `related`, `createdAt`.
- Append-only (#89). `related` is `{ kind, item }`, so Sprint 2 requests and payments can attach to it.

### `Notification`
`recipient`, `title`, `message`, `readAt` (null = unread), `related`, `createdAt`.
- Indexed on `(recipient, readAt, createdAt)`.

### `PasswordResetOtp`
`user`, `otpHash` (`select: false`), `expiresAt`, `attempts`, `usedAt`, `createdAt`.
- Store only a bcrypt hash. A TTL index deletes the document after `expiresAt`. Delete a user's older OTPs before issuing a new one (#2).

### `ProbationSemester`
`student` (`User` ref), `term` (`AcademicTerm` ref), `warnedAt` (null until the warning), `createdAt`.
- Unique index on `(student, term)`. One record per probation semester (#118) is the only probation history: the second consecutive probation semester sets `warnedAt` beside the previous record; a semester without probation leaves a gap that resets the consecutive count. Reruns of the evaluation are idempotent through the unique pair.

## Seat management

### `WaitlistEntry`
`student`, `term`, `offering`, `slotType`, `slot` (a `CourseOffering.slots` id), `status` (`waiting | enrolled | left | cancelled | expired`), `statusChangedAt`, `priorityMove` (`SeatMove` ref when a Coordinator gave the seat), `lastSkippedAt`, `lastSkipReason`, `lastSkipMessage`, `closedNote`, timestamps.
- Partial unique index on `(student, slot)` for `waiting`. Queue position is derived, never stored: graduation-priority students first, then by `createdAt` then `_id` among the group's waiting entries. Entries are never deleted. Advising students only.

### `SeatMove`
`term`, `offering`, `slotType`, `action` (`moved | removed`), `student`, `fromSlot`, `fromGroupNumber`, `toSlot`/`toGroupNumber` (null when removed), `beneficiary`, `waitlistEntry`, `reason`, `performedBy`, `createdAt`.
- Append-only audit of graduation-priority seating (who, when, from and to which group, reason).

## Not models

Offering duplication (#24) creates ordinary `CourseOffering` documents (unpublished, `assignedCount` 0) and adds no model. Workflow status and blocking step (#6), remaining capacity, academic history and transcripts (#54, #55), and the CSV import (#128) are computed in services. Transcript PDF files (#56) are rendered in the browser from authenticated transcript responses, without persisting a document.
