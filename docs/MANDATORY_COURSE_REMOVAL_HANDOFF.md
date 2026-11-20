# Mandatory-course removal: stories 64 and 69

## Dependency boundary agreed on 11 November 2026

The requirements workbook declares #64 → #60 and #69 → #70. Those declarations remain unchanged. The user explicitly authorized implementing #64 and #69 before #60, with this integration handoff for the teammate implementing #60.

**Status (20 November 2026):** #60 (bachelor projects) is now built, and the Coordinator's request list and search (#65, #66) are on the **Course removals** page. Filters (#67) and request details (#68) are still open. The integration rules for #60 below stay in force for any change to either feature.

#64 needs existing academic records, the term's derived mandatory courses, the Advisor assignment and the student's schedule. It does not need a bachelor project to exist. #69 needs the removal request and those same schedule records. The existing #70 eligible-course workflow is available. There is no runtime dependency on #60 and no placeholder bachelor-project implementation in this change.

Source: user-provided `GUC_316_70_71577_2026-10-05T10_27_22 (1).xlsx`, requirement #64 on row 65 and #69 on row 70 of the user-stories sheet. The workbook specifies categories of restricted pairs but does not enumerate exact course pairs.

## What is built

- Advisor: Student directory → open an assigned advising student → Planning → Mandatory-course removals. Select a mandatory course, a structured removal basis and a required reason. A Pending request leaves the course mandatory and keeps its seats reserved. Only the assigned Advisor can submit.
- Coordinator: open the same student's Planning tab, enter a required response note, then Approve removal or Reject request. Decisions are made only from this student-specific view. The Coordinator's **Course removals** page lists and searches every request (#65, #66) read-only.
- `GET /api/students/advising/:userId/mandatory-course-removals` returns current-term eligibility, courses, requests and whether the schedule is processed. Advisors can access assigned students; Coordinators can access any advising student.
- `POST` to that path takes `{ courseId, reasonType, reason, conflictingCourse? }`. `reasonType` is `makeup1`, `makeup2`, `completedHours` or `restrictedPair`. `reasonCategory` is derived. Another Pending request for the course is rejected.
- `PATCH .../mandatory-course-removals/:requestId` takes `{ decision, decisionNote, expectedVersion, confirmRestrictedPair? }`. Only Coordinators can decide. Notes are required for both decisions. Repeated/stale decisions return 409. Request ownership and current term are checked.

## Academic rules and their evidence

`mandatoryRemovalEligibility.service.js` derives eligibility from `CourseRecord`, current mandatory-course IDs and scheduled offerings. It stores no completed-hour totals or workflow statuses.

- Passed courses earn credit once. A past failed/unattended course with any passing record is not mandatory.
- First makeup has no failed-course-count cap. An already recorded makeup attempt in the course's latest attempted academic year cannot be reused as first-makeup eligibility. A new regular failed/unattended attempt in a later year starts a new opportunity. This uses recorded attempts; the project has no examination eligibility/calendar system.
- Second makeup requires the target to be an outstanding failed course and the student to have one or two distinct outstanding failed courses. A recorded second makeup for the latest attempted year cannot be reused. Unattended-only courses do not count as failed courses for this check.
- Completed-hours deferral requires strictly more than `MANDATORY_REMOVAL_DEFERRAL_HOURS` (157), not 157 exactly.
- Restricted-pair deferral identifies another mandatory or scheduled course, with both courses in the CSEN, MATH or PHYS subject families. This is supporting evidence, not automatic proof of a university restriction. The Coordinator must explicitly verify the restriction when approving, and that staff ID is retained as `restrictedPairVerifiedBy`. No official pair list is invented. If course staff supply one, put it in `academicRules.js` and use it in the shared eligibility service at both submission and approval. A naming prefix alone must never automatically prove a restriction.
- Approval rechecks the course and reason against current records. A request that has become invalid can still be rejected with a response note. Older requests without `reasonType` remain readable/rejectable; approval requires an eligible structured request.

## Schedule and concurrency contract

Request creation and approval use MongoDB transactions. Submission writes the existing schedule's version to serialize against #81 processing. If no schedule exists, it creates only a private empty Draft as the transaction's schedule guard. A Pending removal blocks processing through the existing #81 validation check.

Approval removes the course from all matching offering entries in the student's current unprocessed schedule, releases every assigned lecture/tutorial/lab seat via `syncSeats`, updates the request decision and increments the schedule version in one transaction. Failure rolls back the seats, schedule and decision together. A course's Pending slot-change requests must be resolved before its removal so they are not orphaned.

If the schedule was Ready for Student Review, approval clears `readyForReviewAt` and `readyForReviewBy`. It becomes a private Draft and must be validated and marked Ready again through #80. Processed schedules must first be reopened through #82. Rejection changes only the request and preserves the mandatory course, readiness and seats. History and CourseRecord facts are retained. No money is charged, refunded or deferred by this feature.

Approved removals apply only to their recorded term. `mandatoryIds(studentId, termId, session)` and the existing mandatory-course endpoint exclude approved courses. An exemption does not rewrite academic history or mark a failed course as passed. It does not make a course ineligible if staff later deliberately add it as an optional course.

## Integration rules with #60

1. Preserve the existing optional `Schedule.bachelorProject` structure. Removals change course entries, not project metadata.
2. Read current-term mandatory courses through `mandatoryIds` instead of regenerating an unfiltered list of failures. Do not automatically reinsert a course removed by an approved #69 request.
3. Keep all schedule writes versioned and transactional. Use the existing seat-accounting helpers and draft edit restrictions. Approval of a removal invalidates a Ready schedule; processed schedules require reopening.
4. Bachelor-project companion courses follow the extra-hours approval/payment flow and retain `entries[].extraHoursRequest` provenance. Removal approval does not reverse a financial request. The extra-hours owner must revalidate course additions before activation and handle any cancellation/refund through the separate financial flow.
5. Reuse #79/#80/#81 validation and existing processing blockers. Do not treat the existence of a bachelor-project object as approval of a removal, extra-hours request or payment.

## Validation

Run `node --test tests/mandatoryRemoval.test.js tests/advisingLifecycle.test.js tests/advisingAdvisor.test.js tests/scheduleView.test.js` from `server/`. The isolated fixtures cover eligibility boundaries, duplicate requests, permissions, decision races, seat release, rollback, processed/Ready schedules and mandatory-list integration without touching the shared database. Run `npm run lint` and `npm run build` from `client/`.
