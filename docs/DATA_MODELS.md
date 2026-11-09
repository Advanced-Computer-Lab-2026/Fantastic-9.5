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
- Submission is blocked after `term.swapDeadline`.

### `ScheduleActivity` (Sprint 2, #123)
`student` (`User` ref), `term` (`AcademicTerm` ref), `action`, `scheduleVersion`, `performedBy` (`User` ref), `performedByRole`, `reopenReason`, `createdAt`.
- Append-only history of staff actions on an advising schedule. `action` is `processed | reopened` (`SCHEDULE_ACTIVITY_ACTIONS`). Never update or delete entries.
- Written only by `recordScheduleActivity` (`scheduleActivity.service.js`), which the processing (#81) and reopening (#82) services must call inside their own transaction, passing `req.user` as the actor. Clients never create entries.
- `scheduleVersion` is the number of times the student's schedule has been processed in the term: a `processed` entry is version N, a `reopened` entry names the version N it reopened. Reopening with no earlier processing is rejected.
- `performedByRole` snapshots the staff role. `reopenReason` is required when `action` is `reopened`.
- Indexes on `(student, createdAt)` and `createdAt` serve the per-student and global history (newest first, paged).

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

## Not models

Offering duplication (#24) creates ordinary `CourseOffering` documents (unpublished, `assignedCount` 0) and adds no model. Workflow status and blocking step (#6), remaining capacity, academic history and transcripts (#54, #55), and the CSV import (#128) are computed in services. Transcript PDF files (#56) are rendered in the browser from authenticated transcript responses, without persisting a document.
