# AGENTS.md — Fantastic-9.5

**GUC University Scheduling System** — a MERN app (React + Vite in `client/`, Express + Mongoose in `server/`, MongoDB Atlas).
10 people work on this repo. Match existing patterns over personal style.

**Before building a feature, read its requirement in [`REQUIREMENTS.md`](REQUIREMENTS.md)** (by `#ID`). The notes under each requirement are grading rules, not suggestions. **Sprints 1 and 2 are in scope** (Sprint 1 is built and must keep working; Sprint 2 is the current work, listed under "Sprint 2" in that file) — don't build features that aren't listed there.

## Domain

**Roles** (no sign-up — accounts are seeded; only active accounts can log in):
- **Normal Student** — gets a standard schedule from a group template; can request whole-schedule swaps with other students.
- **Advising Student** — irregular student (probation, failed/unattended courses, transfer, undeclared major); gets a custom schedule built by an Advisor.
- **Advisor** — builds advising students' schedules, requests extra hours, creates graduation plans.
- **Coordinator** — approves requests (removals, extra hours, exit exams, graduation plans), manages advisors and templates.
- **Administrator** — manages terms, course catalogue, course offerings, user accounts.

Staff emails end in `@guc.edu.eg`, students in `@student.guc.edu.eg`. Student IDs are 1–2 digits, a dash, then 1–5 digits (e.g. `64-12345`, `61-305`).

**Sprint 1 models** (`server/src/models/`, one per file; shared sub-schemas in `sharedSchemas.js`): `User`, `StudentProfile`, `AdvisorProfile`, `AdvisorAssignment`, `AcademicTerm`, `Course`, `CourseOffering` (embeds `slots`, each with `sessions`), `ScheduleTemplate`, `Schedule`, `SchedulingPreference`, `CourseRecord`, `Wallet`, `WalletTransaction`, `Notification`, `PasswordResetOtp`. Sprint 2 adds `SwapRequest`, `ProbationSemester`, `ScheduleActivity`, `SlotChangeRequest`, `MandatoryCourseRemovalRequest`, `ExtraHoursRequest`, `ExtraHoursPayment`, `DeferredCharge`, `ExtraHoursReversal` and `CalendarConnection` and `GraduationPlan` and `ExitExamRequest` (#103–#108). Sprint 2 constants (allowances, extra-hour prices and limits, statuses) are in `academicRules.js`. Fields for each are in [`DATA_MODELS.md`](DATA_MODELS.md) — read it before touching a model.

**Sprint 2 (current scope)** covers: duplicating offerings across terms (#24), whole-schedule swaps, slot-change requests, mandatory-course removal, extra-hours requests and payments, graduation plans, exit exams, activity history. Build them from their `REQUIREMENTS.md` entries; new models follow the same one-per-file rules.
**Sprint 2 progress — whole-schedule swap requests (#35)** are built: `SwapRequest` model, student-only `GET/POST /api/schedules/me/swap-request` (`swapRequest.service.js`), multi-select submission on `#swapGroups` through `useSwapRequest`. Eligibility reuses the #34 exact course-code-set match (`findEligibleGroups` in `scheduleSwap.service.js`); the `swapDeadline` and the one-open-request rule are enforced in the service, within a transaction. The matching view (**#36**) lists the open requests a student can complete through `GET /api/schedules/me/swap-requests` (`swapCandidates.service.js`, anonymous DTO, `useSwapCandidates`) on the second tab of the same page. Completion (**#37**, `swapCompletion.service.js`, `POST .../:requestId/complete`) revalidates everything in-transaction and exchanges slots release-first-then-claim with the #30 atomic seat pattern before marking the request `completed` with a status-conditioned update, exactly one winner per request. Withdrawal (**#39**, `DELETE /api/schedules/me/swap-request`) flips the student's own open request to `withdrawn` through the same conditional-update pattern — ownership is the session user's filter, never a client id. My own request history (**#38**, `GET /api/schedules/me/swap-request-history`, `swapHistory.service.js`, `useSwapRequestHistory`, the `SwapRequestHistory` component on the third tab of the same page) lists every request the student submitted, newest first and across terms, with the group at submission, the desired groups and the status label (`SWAP_REQUEST_STATUS_LABELS`); `completedWith` and `statusChangedBy` stay on the server, so the partner is never named. Completion records `completedWith` and `newGroupNumber` (the group the requester moved into) so a completed request can show its group details. Open requests become `expired` after `term.swapDeadline` through `expireSwapRequests` (`swapExpiry.service.js`), run by `swapExpiry.worker.js` from `server.js` and for the student's own requests when the history is read.
**Offering duplication (#24)** is built: admin-only `POST /api/offerings/duplicate` (`offeringDuplication.service.js`) copies a previous term's offerings into an existing term as unpublished drafts with zeroed seats, skips (never overwrites) courses already offered or not offered in the target season, and returns copied/skipped/room-and-instructor-conflict lists. UI: "Duplicate from term" tab on the offerings page (`OfferingDuplicateForm`, `useDuplicateOfferings`).
**Schedule activity history (#123)** is built: append-only `ScheduleActivity` model, read-only coordinator/admin `GET /api/schedule-activity` (all advising students) and `/students/:studentId` (`scheduleActivity.service.js`), a "Schedule history" page and a "Schedule activity" tab on advising students' details. **#81 (process) and #82 (reopen) call `recordScheduleActivity` in their schedule transaction**. Versioning uses the latest recorded version; reopening a schedule processed before logging existed records its first known version as 1. #124–#126 (filter, search, export) extend the same service.
**Graduation-plan and exit-exam decisions (#109, #113)** use Coordinator-only decision endpoints with required response notes, optimistic versions, decision history for plans, and Coordinator inbox notifications on submission. Rejected plans return to the creating Advisor's private draft; accepted plans remain read-only.
**Calendar sync (#116)** uses Google OAuth only when `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, and `CALENDAR_OAUTH_REDIRECT_URI` are configured. Tokens are encrypted at rest and recurring events use `Africa/Cairo`; the server never receives a calendar password.
**Schedule lifecycle (#80–#82)** is built in `advisingLifecycle.service.js`, using the existing assigned-Advisor/Coordinator access checks and versioned draft APIs. `POST .../schedule-draft/ready-for-review`, `/process` and `/reopen` accept `expectedVersion`; reopening requires a reason. Review and processing revalidate; processing also checks Pending slot changes, unresolved removal/extra-hours approvals and settlement. Reopening clears review/processing fields and hides the draft from its student. Student schedule reads expose `canRequestSlotChange` for visible Ready schedules before the advising deadline. The separate request submission and decision workflows are not implemented by these stories. Run `node --test tests/advisingLifecycle.test.js tests/scheduleView.test.js` in `server/` for isolated coverage.
**Mandatory-course removal (#64/#69)** is built independently of the unimplemented #60 bachelor-project workflow, with explicit user authorization. Read [MANDATORY_COURSE_REMOVAL_HANDOFF.md](MANDATORY_COURSE_REMOVAL_HANDOFF.md) before implementing #60 or changing these flows. It documents the dependency boundary, APIs, academic rules, Coordinator verification of restricted pairs, and transaction/seat/visibility contracts. Staff use the student's Planning tab to request and decide. The Coordinator-only directory `GET /api/mandatory-course-removals` (`mandatoryRemovalList.service.js`, `#removalRequests` → `MandatoryRemovalRequestsPage`) has the #65 list and #66 search; #67 filters and #68 details extend that service and page. Approval revalidates, removes the course and seats atomically and turns any Ready schedule back into private Draft; rejection preserves it. Required response notes apply to both decisions. Academic history is never rewritten.

**Rules that apply everywhere:**
- **Workflow status is derived**, never set manually. Compute it from completed actions (see #6).
- **Enforce permissions and deadlines on the server.** Hiding a button is not enough — each role may only see/act on what its requirement allows.
- **Seat capacity must be atomic.** Assigning, changing, or swapping slots uses a conditional atomic update (e.g. `findOneAndUpdate` with `assignedCount < capacity` + `$inc`) or a Mongoose transaction. Two users must never get the last seat. Swaps and multi-document changes run in one transaction — no partial updates.
- **Never hard-delete history.** Deactivate users, keep audit/activity records, keep reversal history.
- **Academic rules live in one file** (`server/src/constants/academicRules.js`): credit-hour allowances, probation reduction, extra-hour limits and prices, status enums. Never hardcode these numbers elsewhere.
- **Data conventions:**
  - Students are referenced by their `User` id everywhere; look up the `StudentProfile` by `user`.
  - Never store derived values: schedule status (from `readyForReviewAt` / `processedAt`), remaining capacity, advisor membership (`AdvisorProfile.removedAt == null`), completed hours and remaining courses (from `CourseRecord`).
  - Seats live on `CourseOffering.slots[].assignedCount`; change them only with the atomic update above.
  - Update `AcademicTerm` through `save()`, not `findOneAndUpdate`, or its date checks are skipped.
  - Money is integer piastres and `WalletTransaction` is append-only. Times are minutes from midnight; days are `saturday`–`thursday`.
  - GPA uses the German scale (0.7 is best, 5.0 is worst).

**UX rules that are graded:**
- **Every page needs in-app navigation back** — never rely on the browser back button (marks lost per page).
- **Search → filter → select → details** repeats across ~10 requirements. Build it once as a reusable list/table component and reuse it.
- Show clear feedback for every action and helpful error messages (design for errors is heavily weighted).
- **Earlier sprints must keep working.** Don't break a finished requirement while building a new one.

## Rules

**Advising deadline reminders (#121):** `advisingDeadlineReminder.worker.js` starts from `server.js` after DB connection, checks immediately and hourly, and stops on server close. It is not imported by `app.js`. The service creates insert-only, deduplicated summaries in the existing Notifications inbox inside 72h and 24h windows. Current active Advisors receive only their own advisees; active Coordinators oversee all open advising schedules because no Coordinator assignment model exists. Only active enrolled advising students with existing unprocessed schedules qualify. Defaults live in `ADVISING_REMINDER_*` in `academicRules.js`; the requirement supplies no lead times. Keys include recipient, term, deadline instant and window. Never reset read state or mutate schedules to send a reminder. See the README's #121 section for scope, catch-up and uptime behavior. Test with `node --test tests/advisingDeadlineReminder.test.js test/notification.test.js` in `server/` (isolated clock and DB mocks).

Code quality is graded, so architecture matters. Follow these strictly.

1. **Split by responsibility, not line count.** One component, controller, or service per file. Around 300 lines is a signal to split, but don't create a file for a single tiny function or scatter one feature across many small files.
2. **Layering (server):** `routes/` → `controllers/` → `services/` → `models/`.
   - Routes: path + middleware only.
   - Controllers: read the request, call a service, send the response. No business logic, no Mongoose calls.
   - Services: all business logic and database access. Never touch `req`/`res`.
3. **Layering (client):** components never call `fetch` directly. API calls go in `src/api/<resource>Api.js`, used through hooks in `src/hooks/`. Pages compose components; shared UI lives in `components/`.
4. **API response shape:** success → `{ ok: true, data }`, failure → `{ ok: false, error: { message } }` with a proper HTTP status. Throw errors in services and let one central error-handling middleware format them — no try/catch + `res.status(500)` copied into every controller.
5. **Validate input** at the route/controller boundary before it reaches a service. Never pass `req.body` straight into a Mongoose query.
6. **Auth:** JWT in an `httpOnly` cookie, never `localStorage`. Protected routes use the auth middleware and read the user from `req.user` — never trust a user ID or role sent in the request body. Check role/ownership before any write.
7. **Every page handles loading, error, and empty states**, not just the happy path.
8. **Styling:** follow the [Design System — Meridian](#design-system--meridian) below. Define its tokens once as CSS variables in `index.css` and use them in components — never hardcode colors, radii, shadows or fonts — and make pages work on mobile and desktop.
9. **Naming:** files `camelCase.js` on the server (`user.service.js`, `user.controller.js`, `user.routes.js`), models `PascalCase.js` (`User.js`), React components `PascalCase.jsx`, hooks `useX.js`.
10. **Secrets stay in `server/.env`** (never committed). If you add an env var, add it to the `.env` list in the README.
11. **Don't add new npm packages without checking with the team.**
12. **Models are shared: add, never delete.** Every feature depends on them. You may add a field, but it must be optional or have a default. Never remove, rename or retype an existing field, tighten its validation, or remove an enum value, and don't edit `sharedSchemas.js` without telling the data-layer owner. Ask first if a change needs more than a new field.

## Shared building blocks

Already built. Use them instead of writing your own.

- **Stubs:** every Sprint 1 route, controller and service already exists as a stub whose TODO header names its requirements and models, and every route file is mounted in `app.js`. Fill the stubs in; don't create parallel files or new mount points for the same feature.
- **Errors:** in services, throw `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError` or `ConflictError` (or `new AppError(message, status)`) from `utils/errors.js`. `middleware/errorHandler.js` formats them, and also turns Mongoose validation, bad-id and duplicate-key errors and JWT errors into clean 400/401/409 responses. The body is `{ ok: false, error: { message, details? } }`, where `details` lists field-level messages. Messages are shown to users, so make them actionable. No try/catch in controllers; Express 5 forwards async errors.
- **Profile and workflow:** `GET /api/users/me` returns only the authenticated user's profile. `scheduleWorkflow.service.js` shares term selection and derived status with the student directory. Frontend hash navigation uses `useAppPage`; there is no separate profile route — the profile (`ProfileContent`) is the dashboard (`#home`) for every role. Staff reach the student directory on its own page, `#students`, from the nav bar. Profile data goes through `usersApi.js` and `useProfile`.
- **Notifications (#5):** `GET /api/notifications?page=1&status=all` (status: all/unread/read) lists the session user's inbox (20 per page). `PATCH /api/notifications/:notificationId/read` marks only an owned notification and preserves its first read timestamp. `PATCH /api/notifications/read-all` marks all owned unread records in one transaction. `GET /api/notifications/unread-count` powers `NotificationNavLink` through `useUnreadNotificationCount`, refreshed by the `notifications-changed` event and window focus. Frontend API calls go through `notificationsApi.js` and `useNotifications`; `useAppPage` handles hash navigation.
- **Advisor membership and notification (#11–#13):** coordinator-only `GET /api/advisors/lookup?email=…`, `POST /api/advisors` and `PATCH /api/advisors/remove` manage existing advisor accounts through `AdvisorProfile`. Membership changes preserve users, current student assignments and all history. The `#advisors` page uses `advisorsApi.js` and `useAdvisorManagement`. Each change creates an in-app `Notification` for the advisor (no email is sent), returned as `data.notification`. A notification failure never rolls back membership.
- **Probation warning emails (#118):** coordinator/admin-only `POST /api/students/probation-warnings` runs the evaluation once per term; the evaluated semester comes from `findCurrentTerm()`. The `ProbationSemester` model keeps one register record per (student, term) under a unique index — the only probation history — records `warnedAt` on the second consecutive probation semester and resets naturally when a semester without probation leaves a register gap. `probationWarning.service.js` filters to advising students on probation with an active account, active enrollment and a valid GUC student email, then notifies via `createNotification` and `sendEmail` (`email.service.js`, SMTP to the student's login address), best effort like #13 — a failed delivery is reported, never thrown or retried.
- **Advisor assignment (#14–#15):** coordinator-only `GET /api/advisors` lists eligible active members. `PATCH /api/students/:userId/advisor` takes `{ advisorId, expectedAdvisorId }` (null for no current advisor). `student.service.js` updates `StudentProfile.currentAdvisor`, ends the open `AdvisorAssignment` records and appends the new assignment in one transaction; no schedules or other student records change. `AdvisorAssignmentForm` uses `useAdvisorAssignment`; `useStudentDetails` reloads the selected student and history. Advising students see the latest advisor through the existing own-profile endpoint, shown on their dashboard profile.
- **Academic history and transcripts (#54–#56):** `GET /api/students/:userId/academic-history` and `GET /api/students/:userId/transcript?academicYear=2026%2F2027` allow advising students to read only their own records, and Advisors/Coordinators to read any advising student. The existing directory also accepts Advisors and restricts their results/details to advising students. `academicHistory.service.js` derives unique passed courses, completed hours, current courses, remaining major-catalogue courses and attended years from `CourseRecord`. `AcademicHistoryPage` uses `studentsApi.js`, `useAcademicHistory` and `useTranscript`. The PDF download revalidates access and displays the same fresh transcript before rendering paginated image-based PDF pages in the browser; it adds no npm dependency. Hash routes are `#academicHistory` for students and `#academicHistory/<userId>` for staff.
- **Schedule views (#31–#34, #49):** `resolveScheduleEntries(entries)` in `scheduleView.service.js` turns schedule or template entries into courses with their lecture, tutorial and lab groups, credit-hour total and days off; use `loadOfferings` first to resolve several schedules with one query. `GET /api/schedules/me` (students) and `GET /api/schedules/students/:studentId` (advisor, coordinator, admin) apply the #31 visibility rules on the server. On the client, render any week with `WeekCalendar` and shape data with `client/src/utils/scheduleFormat.js`.
- **Password reset email (#2):** `requestPasswordReset` emails the OTP to the account's login address through `email.service.js` (nodemailer over SMTP, configured by `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `MAIL_FROM`). If sending fails the stored OTP is deleted and a 502 is returned (503 when SMTP is not configured); the response shows only a masked address. Tests mock `nodemailer.createTransport` and never send real mail.
- **Course offerings (#22–#27):** admin-only `/api/offerings` (`offering.routes.js` → `offering.controller.js` → `offering.service.js`, input checked in `middleware/offeringValidation.js`) is backed by the `CourseOffering` model. `POST /` creates an offering with its lecture, tutorial and lab slots: one offering per course and term, the term season must be in the course's `offeringSeasons`, eligible groups must come from the course curriculum, each type with contact hours needs a group with `ceil(hours / CONTACT_HOURS_PER_SESSION)` sessions, and a room cannot be double-booked in a term. `assignedCount` is never accepted from clients and `remainingCapacity` is derived. `GET /course-requirements/:courseId` tells the form which groups to scaffold. Slot capacity/session edits and deletes use conditional atomic updates on `assignedCount`. The `#courseOfferings` page uses `courseOfferingsApi.js`, `useCourseOfferings`, `useOfferingTerms` and the `Offering*` components. The old in-memory `/api/course-offerings` prototype was removed.
- **Graduation plans (#103–#107):** advisor-only `/api/graduation-plans` (`graduationPlan.routes.js` → `graduationPlan.controller.js` → `graduationPlan.service.js`, body shape checked in `middleware/graduationPlanValidation.js`). `GET /students/:studentId/options` returns the advising student's remaining courses (core and huma, split from electives), the next `GRADUATION_PLAN_MAX_TERMS` Winter/Spring/Summer terms after the current term with each term's credit-hour limit, and the Advisor's own unsubmitted plan. `POST /` takes `{ student, terms: [{ academicYear, season, courses }] }`; `checkPlan` splits findings into `errors` (wrong now: season, prerequisite planned in the same or a later term, credit limit, finished/unknown course, term outside the window) and `incomplete` (#106: unassigned courses, elective count, prerequisite not planned yet). Saving a draft rejects only `errors`, reported together in `error.details`; `incomplete` comes back as `plan.issues` (also on options), and `POST /:planId/submit` (#107, body `{ expectedVersion }`) re-checks the stored terms with `validPlanFields(..., { requireComplete: true })`, so only the single failed course covered by an approved exit exam may stay unassigned. Submitting sets `submittedAt`; the plan is then read-only (update/delete/submit return 409), the Advisor's options return it read-only, and no other plan for that student can be submitted, nor a new draft started by that Advisor, while it awaits the Coordinator's decision (`AWAITING_DECISION`, to be narrowed when the decision story adds decision fields). The rules are: offering season, prerequisites passed/in progress or planned in an earlier term, per-term limit (`STANDARD_TERM_CREDIT_HOURS` minus `PROBATION_CREDIT_HOUR_REDUCTION` for probation, unless `getApprovedCreditLimits` returns an approved limit — wire Sprint 2 extra-hours approvals there), every required course placed, exactly the missing `GRADUATION_ELECTIVES_REQUIRED` electives. A failed course with an approved `ExitExamRequest` may be left out, and the plan records that request. Plan terms are year + season, not `AcademicTerm` refs. `PUT /:planId` (#104) takes `{ terms, expectedVersion }` and re-runs the same rules; only the creator may update, only while `submittedAt` is null (others get 404, a submitted plan 409), with a conditional `findOneAndUpdate` on owner, draft and `__v` so a stale tab or a plan submitted meanwhile is never overwritten. `DELETE /:planId?expectedVersion=N` (#105) follows the same owner/draft/version rules with a conditional `deleteOne`; a private, never-submitted draft is removed outright (it is not history), while submitted plans are kept. One unsubmitted plan per Advisor and student; drafts are returned only to their creator, with `version` for updates. The `#graduationPlan/<userId>` page (`GraduationPlanPage` → `GraduationPlanBuilder` / `SavedGraduationPlan`, `graduationPlansApi.js`, `useGraduationPlan`) opens from the student directory's Planning tab.
- **Submitted plans (#110):** `GET /api/graduation-plans/submitted` (`listSubmittedPlans` in `graduationPlan.service.js`, shared `plansWithDetails` with the pending list) for Advisor (own submitted plans, active Advisor required) and Coordinator (all). The Coordinator filter is `submittedAt` not null, so drafts and rejected plans (which clear `submittedAt`) never appear for them; an Advisor also gets their own `decision: 'rejected'` plans. `status` is `accepted`, `awaiting_decision` or `rejected` (no `submittedAt`). Client: `#submittedPlans` → `SubmittedPlansPage`, `useSubmittedPlans`, `getSubmittedPlansApi`. Filtering and search are #111/#112. Coordinator decisions (#109 exit exams, #113 plans) are made on the same page (`DecisionForm`, `usePendingExitExams`, `decide` in `useSubmittedPlans`); the old Reviews page was removed. The Advisor sees the same two tabs: Plans (own, including rejected) and Exit exams (`GET /api/exit-exam-requests/mine`, `listMyExitExams`, `useMyExitExams`); a rejected request links to `#graduationPlan/<id>?tab=exitExam` (`GraduationPlanPage` takes `initialTab`). Tests: `coordinatorDecisions.test.js`, `exitExamRequest.test.js`.
- **My accepted plan (#114):** `GET /api/graduation-plans/mine` (student role at the route, advising type checked in `getMyAcceptedPlan`) returns the student's plan only when `decision` is `accepted` and `submittedAt` is set, else `{ plan: null }`; it omits the decision note, `decidedBy` and versions. Client: `#myGraduationPlan` → `MyGraduationPlanPage`, `useMyGraduationPlan`, navbar link for advising students. Tests: `myGraduationPlan.test.js`. **Student exit-exam view (#115):** `GET /api/exit-exam-requests/me` (`listExitExamsForStudent`, student role, advising type checked in the service) lists requests where `student` is the caller, newest first, with `status` and `responseNote`; it is the **Exit exam** tab of `MyGraduationPlanPage` (`useExitExamsForMe`). Test in `exitExamRequest.test.js`.
- **Exit-exam requests (#108):** advisor-only `/api/exit-exam-requests` (`exitExam.routes.js` → `exitExam.controller.js` → `exitExam.service.js`, body checked in `middleware/exitExamValidation.js`). It reuses `planningContext` and `requireActiveAdvisor` from `graduationPlan.service.js`. `GET /students/:studentId` returns whether a request is possible, the candidate course and the student's earlier requests; `POST /` takes `{ student, course, reasonType, reason }` (`EXIT_EXAM_REASONS`, explanation 15–1000 characters). A request is allowed only when the student has exactly one remaining failed core/huma course (a failed elective does not count), it must name that course, and a pending or approved request for it blocks another (a partial unique index also guards pending ones). Status is derived from `decision` (null = pending). Any active Advisor may request it. The section sits on the `#graduationPlan/<userId>` page (`ExitExamRequestSection`, `exitExamsApi.js`, `useExitExamRequests`). The Coordinator decision is a later story.
- **Page sections:** split a busy page into a tab bar with `SectionTabs` (search tab with the matching results listed live below the filters, an all-items tab, create/edit form), as in the student directory, Terms, Catalogue and Course offerings. Sections are in-page state; filters live above them so they survive switching.
- **Extra-hours payment choice (#90):** advising-student-only `GET /api/extra-hours/me` lists their own approved requests and snapshotted costs. `PUT /api/extra-hours/:requestId/settlement-choice` takes `{ settlementOption: 'payNow' | 'deferred', expectedVersion }` and changes only `settlementOption` and the request version through an atomic owner/approval/version check. An unconfirmed request is Awaiting Payment Choice. A recorded choice does not charge the wallet, create a payment or deferred charge, or activate hours; #91/#92 handle those steps. The `#extraHours` page uses `extraHoursApi.js`, `useExtraHoursSettlement` and the shared `ConfirmDialog`. Run `node --test tests/extraHoursSettlement.test.js` from `server/` for isolated tests.
- **Extra-hours pay now (#91):** `GET/POST /api/extra-hours/:requestId/payment` shows payment options or starts the first attempt with `{ method, expectedVersion }`; `POST .../payment/check` rechecks a gateway attempt. Wallet debit, append-only ledger, payment record, request activation and tagged draft entries commit together. Courses enter the draft without assigned groups. The Stripe adapter accepts test keys only, creates one hosted Checkout Session per attempt, and uses the signed raw-body webhook at `/api/extra-hours/stripe/webhook` or the student's status check to reconcile it. A verified Stripe payment is preserved if activation is blocked; the student can recheck without paying again. `extraHoursActivation.service.js` has the shared draft preflight and transaction-only activation helpers for #92. See the README for sandbox setup.
- **Extra-hours deferral (#92):** `GET /api/extra-hours/:requestId/installment` returns the server's next due date or the student's saved charge. `POST` to the same route takes `{ expectedVersion, expectedDueDate }` and requires an owned, approved request with the deferred choice. It commits the outstanding charge and the shared draft activation in one transaction. A retry returns the existing confirmation, and no wallet, ledger or gateway write occurs. The due date comes from `UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE` and is snapshotted on the charge. See the README for setup and testing.
- **Extra-hours gateway retry (#93):** `POST /api/extra-hours/:requestId/payment/retry` takes `{ expectedVersion, expectedAttempt }` and creates the next attempt only for the latest failed/cancelled gateway payment on an owned, unsettled Pay now request. Request version locking and Stripe idempotency make a duplicate submission reuse the new pending attempt. `POST .../payment/cancel` takes `{ expectedAttempt }`; it expires the owned checkout through Stripe and reconciles the verified outcome. An open checkout is resumable and cannot be retried until Stripe reports a terminal unpaid state.
- **Extra-hours settlement documents (#94):** `GET /api/extra-hours/:requestId/document` is a read-only, owner-scoped endpoint for advising students. It returns `{ document }` from a successful payment or an outstanding deferred charge, or `{ document: null }` before completion. The screen and downloaded PDF share the same fields from that saved record; do not regenerate the amount, due date or reference from the current request or installment configuration.
- **Extra-hours student history (#97):** `GET /api/extra-hours/me/history` powers the **Payment history** tab on **Extra hours**. It shows each owned payment attempt and deferred charge with its settlement option, saved amount and status. Match reversals by the specific payment or charge ID so an unsuccessful earlier attempt keeps its original status.
- **Extra-hours financial record details (#101):** coordinator/admin-only `GET /api/extra-hours/finance/records/:recordType/:recordId` (`recordType` is `payment` or `deferred`, `FINANCIAL_RECORD_TYPES` in `academicRules.js`) in `extraHoursFinance.service.js`, opened from the `ExtraHoursFinancePage` through `useFinancialRecordDetails` and `ExtraHoursFinancialRecordDetails`. The record is addressed by its own type and id — never by a client-supplied student or staff id — and the read never mutates it. The details show the student, term, request items with their snapshotted prices, the requesting Advisor, the decision, the payment attempt or deferred installment and the reversal audit. The derived status (`refunded`, `cancelled`) comes from `deriveFinancialStatus`, which the list and the details share, and the staff-only access check from `assertFinanceAccess`. Nested populates must hang off the parent populate (`populate({ path: 'request', populate: [...] })`): a chained `populate('request.requestedBy')` is silently ignored, and a path the model does not have (`walletTransaction` on a deferred charge) throws. Only the badge classes defined in `index.css` exist (`badge-mint`, `badge-butter`, `badge-cloud`, `badge-coral`). Run `node --test tests/extraHoursFinanceDetails.test.js` in `server/`.
- **Instant search:** every list filters on each typed letter and has no separate "Show" step. Use `InstantSearch` (labelled box, Escape clears, live result count) with `useInstantSearch(items, getFields)` for lists already loaded in the browser (all students, all offerings, all templates, the template course picker), or pass the query to the server for paged or server-filtered lists (student search tab, catalogue). Matching is `matchesSearch` in `utils/search.js`: case- and accent-insensitive, every word must match, in any order.
- **Server-side search (#44, #66):** `matchEveryWord(text, conditionFor)` in `server/src/utils/search.js` turns a query into one escaped, case-insensitive pattern per word and ANDs the per-word conditions; `conditionFor` returns the `$or` over the searchable fields (look up matching students, courses or staff first, then match their ids). Cap input with `SEARCH_MAX_LENGTH` in the controller. On the client, keep the typed text in the hook and send `useDebouncedValue(search.trim())` to the server (`useSlotChangeRequests`, `useMandatoryRemovalRequests`).
- **Extra-hours request search (#85):** Coordinator-only `GET /api/extra-hours/requests?search=&page=1` powers **Requests → Extra hours requests**. It matches the university student ID in `StudentProfile`, then pages the linked requests across all terms and statuses. Status is derived the same way as the per-student request history.
- **Extra-hours withdrawal (#96):** The requesting Advisor can use **Withdraw request** in the student's advising schedule builder. `POST /api/extra-hours/:requestId/withdraw` records `withdrawnAt` on the same pending request with a conditional update. The Coordinator decision update and withdrawal cannot both win. The withdrawn request remains in history and leaves the pending queue.
- **Journey theme (whole app) and Pending work (#122):** the look first built for `PendingWorkPage` is now the app's theme. `client/src/index.css` holds the `--j-*` palette (light gradient canvas, near-black ink for text and selected/primary fills, rounded gradient panels, pills, Urbanist) and maps the older token names (`--accent`, `--paper`, `--line`, `--radius-*`, `--font-*`) onto it, so pages keep using tokens and never hardcode values. `.card` is the gradient panel (a card inside a card is a flat tile), buttons and inputs are pills, tables have no header band, badges are filled pills (`badge-mint` done, `badge-butter` blue, `badge-coral` red, `badge-cloud` outlined), and the selected state everywhere is the ink fill. `client/src/journey.css` (imported in `main.jsx`) adds the shared `journey-head`, `journey-panel`, `journey-pill` and `journey-chip` classes. `BackLink` as a direct child of `.page-main` is the round chevron button beside the page title; anywhere else it is a labelled pill. On Pending work, summary cards and workflow-status tiles (`PendingWorkFilters`) are client-side filters over the fetched grouping (`utils/pendingWork.js`, counts de-duplicated by `userId`) and survive a change of grouping; `usePendingWork` keeps the last response as `shown` while the next grouping loads. Chip tones come from `statusTone`; unknown statuses stay neutral.
- **Success responses:** `sendSuccess(res, data, status = 200)` from `utils/response.js`.
- **Auth:** `requireAuth` sets `req.user = { id, role, email, fullName }` from the session cookie and rejects deactivated accounts. `requireRole('admin', 'coordinator')` goes after it. `student` covers both student types, so check `StudentProfile.studentType`, and ownership ("only my own data"), in the service. Login and logout use `signSessionToken` (`services/session.service.js`) and `setSessionCookie` / `clearSessionCookie` (`config/session.js`).

```js
// routes/term.routes.js
router.post('/', requireAuth, requireRole('admin'), termController.createTerm);
// controllers/term.controller.js
export async function createTerm(req, res) {
  sendSuccess(res, await termService.createTerm(req.body, req.user), 201);
}
// services/term.service.js
if (exists) throw new ConflictError('A winter 2026/2027 term already exists.');
```

## Folder Structure

```
client/src/
├── api/          # fetch wrappers, one file per resource
├── components/   # reusable UI
├── context/      # React Context providers (e.g. AuthContext)
├── hooks/        # data + utility hooks
├── pages/        # route-level screens
├── utils/        # pure helpers shared by components (formatting, file export); no fetch, no React
└── App.jsx       # routing only

server/src/
├── config/       # db connection, session cookie settings
├── constants/    # academicRules.js, status enums
├── models/       # Mongoose schemas
├── controllers/
├── services/
├── routes/       # mounted in app.js under /api/<resource>
├── middleware/   # auth, validation, central error handler
├── utils/        # AppError classes, sendSuccess
├── seed/         # local only, gitignored (not in the repo)
├── app.js
└── server.js
```

Create these folders as you need them — don't dump logic into `App.jsx` or `app.js`.

## Design System — Meridian

> **Superseded values.** The app now uses the Journey theme (see the "Journey theme" entry above and the token block at the top of `client/src/index.css`). The token *names* and component classes below still apply; the colours, fonts, radii and shadows described here are the earlier Meridian values.

Visual reference for all UI. One source colour (indigo) expanded into a tonal scale, on a cool off-white canvas with deep navy ink and a dark navigation. Green, amber, red and rose are state colours only. Soft medium radii, cool low shadows, mono micro-labels for badges and table headers. Every value below is defined once as a CSS variable in `client/src/index.css` (rule 8) — use the variables, never hardcode. (Meridian replaced the earlier Tessera theme; token names were kept so pages did not have to change.)

```css
:root {
  /* Primary */
  --accent: #4f46e5;        /* primary buttons, links, current item, focus, headline emphasis */
  --accent-strong: #4038c7; /* hover on accent fills, accent text on tints */
  --accent-soft: #eef0fe;   /* hover tint, selected rows, focus ring */
  --accent-line: #c9cdfb;   /* border of selected / accent-tinted surfaces */

  /* Neutrals */
  --ink: #15182d;           /* text, dark surfaces (navigation, login panel) */
  --plum: #252a4a;          /* raised surface on ink (nav hover, dividers on ink) */
  --on-ink / --on-ink-muted /* text on ink and accent fills */
  --cream: #f5f6fa;         /* page canvas */
  --paper: #ffffff;         /* card surfaces */
  --cream-deep: #eceef5;    /* neutral badges, table headers */
  --line: #e2e5ee;  --line-strong: #cbd0de;   /* borders, input borders */
  --muted: #5a6079; --faint: #666c86;         /* secondary text, labels */
  --scrim                   /* backdrop behind dialogs */

  /* State */
  --sage / --sage-strong      /* success, active (tint / marker) */
  --butter / --butter-strong  /* highlight, counts */
  --blush / --blush-strong    /* soft notices */
  --coral: #e5484d;           /* danger, destructive */
  --success-ink / --success-bg / --danger-ink / --danger-bg   /* alert text + fills */

  /* Type */
  --font-display: 'Plus Jakarta Sans', ...;  --font-ui: 'Inter', ...;  --font-mono: 'DM Mono', ...;

  /* Radius */  --radius-badge: 6px; --radius-btn: 10px; --radius-input: 10px; --radius-card: 16px; --radius-feature: 20px; --radius-mockup: 24px;
  /* Shadow */  --shadow-warm (cards), --shadow-deep (dialogs, drawers), --shadow-nav, --shadow-btn
  /* Spacing */ --space-1…--space-8 (4, 8, 12, 16, 24, 32, 48, 64px); --content-max: 1200px; --sidebar-width: 240px; --nav-height (60px top bar, 0 where the nav is a sidebar); --z-nav
}
```

**Legacy names:** `--navy`, `--mint`, `--slate`, `--graphite`, `--canvas`, `--snow`, `--cloud`, `--stone` and `--radius-pill` still work as aliases of the tokens above. `.coral-text` is still the class for the one emphasised headline phrase, but it now renders in `--accent`; `--coral` itself is for danger only.

**Fonts:** Plus Jakarta Sans, Inter and DM Mono load through the Google Fonts `<link>` in `client/index.html` (not an npm package, see rule 11).

**Type**
- Headlines and section titles: `--font-display`, weight 700, letter-spacing `-.025em`, line-height 1.15. Never use it below 24px, nor for body text, buttons, nav links or form labels.
- UI and body: Inter, letter-spacing `-.01em`, line-height 1.55, body 16px, small 14px.
- Form labels (`.form-label`): Inter 13px, weight 600, `--muted`, sentence case.
- Micro-labels (badges, table headers, eyebrows, hints such as `.handwritten`): `--font-mono`, 11–13px, letter-spacing `.04–.06em`. Uppercase is for these only.

**Layout:** content max-width `--content-max` (1200px) with 24px side padding (40px from 1440px); spacing follows the 8px scale (`--space-*`). `body:has(.site-nav)` already reserves the sidebar width (desktop) or the top bar height (below 1200px) — don't add offsets of your own. For sticky elements use `top: calc(var(--nav-height) + …)`; it resolves to 0 beside the sidebar.

**Components**
- **Navigation:** `Navbar.jsx` + `Navbar.css`, on `--ink`. From 1200px it is a fixed left sidebar (`--sidebar-width`): logo and wordmark, then every page link in a column, then the account block (initials, name, role, email) and **Log Out** at the bottom. Below 1200px it is a fixed top bar (`--nav-height`) with a menu button (`aria-expanded` / `aria-controls`) that opens the same links and account block as a panel; Escape, an outside click, following a link or a route change closes it. Hover is `--plum`; the current page (`aria-current="page"`) is an `--accent` fill. The link set is the same on every page; role links live in the `ROLE_LINKS` / `STUDENT_LINKS` tables in `Navbar.jsx`, so add new pages there. Every sub-page starts with the shared `BackLink` component (`← Back to …`, a quiet text link), never a custom back button. Hidden when printing.
- **Primary button:** `--accent` fill, white text, Inter 15px weight 600, `--radius-btn`, hover `--accent-strong`. Ghost button: `--paper`, 1px `--line-strong` border, hover `--accent-soft`. Quick button: `--accent-soft` fill. Destructive: `.btn-danger` / `.btn-danger-solid` in `--coral`.
- **Cards:** `--paper`, `--radius-card`, 1px `--line` border, `--shadow-warm`, 24px padding. Tinted variants `.card-sage`, `.card-blush`, `.card-butter` (no border) for highlighted tiles.
- **Badges:** `--radius-badge`, mono 11px uppercase. Sage = success/active, butter = highlight/count, cream-deep = neutral.
- **Inputs:** `--radius-input`, 1px `--line-strong` border; focus = accent border + 3px `--accent-soft` ring. Visible `:focus-visible` outline (2px accent) is global.
- **Alerts:** `.alert-error` (coral border, `--danger-bg`) and `.alert-success` (sage border, `--success-bg`).
- **List rows:** 1px `--line` border, `--radius-input`, 12px padding, 14px text, tabular numbers for times and amounts.
- **Timetable:** blocks are tinted by session type (lecture sage, tutorial butter, lab blush) with a matching `*-strong` bar on the left.

- **Page shell:** every routed page is `<div className="page"><Navbar /><main className="page-main">`, then `BackLink`, then `PageHeader` (optional badge, h1 with one accent phrase, one-line subtitle, primary action on the right; full width on phones). Title sizes come from `--fs-h1` / `--fs-h2`; sub-section titles (`h3`/`h4`) use the UI font. Don't write per-page heading or padding CSS.
- **Sign-in:** `LoginPage.jsx` + `LoginPage.css`: an ink brand panel beside the form on desktop, stacked above it on phones.
- **Spacing rhythm:** `index.css` sets it once at zero specificity: stacked cards and sections sit 24px apart, a title sits 4px above its description and 16px above the content it introduces. Don't add per-page margins between cards or under headings; inside a grid or flex container use `gap` (`--space-5` between cards).
- **Table surfaces:** a `.data-table-wrap` outside a card is its own paper surface with a full-width header band; inside a padded `.card` the header is a rounded band; in a full-bleed `.admin-table-card` the outer cells align with the card heading. The actions cell stays a table cell (right-aligned), never `display: flex`.
- **Data tables:** use `.data-table` inside `.data-table-wrap`, put `data-label` on each cell and the always-visible Edit / Delete / Open buttons in a `td.row-actions` (`btn-ghost btn-sm`, destructive `btn-danger btn-sm`). The header row is `--cream-deep`; rows highlight on hover. Use `.cell-ref` for long machine references (they wrap) and `.cell-nowrap` for names and amounts. Below 960px rows stack as labelled blocks, so nothing scrolls sideways. Master lists use `.pick-row` (accent tint and bar when selected).
- **Page sections:** `SectionTabs` are underline tabs; the current one has an accent underline.
- **Confirmations:** never `window.confirm`. Use `useConfirm()` + `ConfirmDialog` (state the consequence, destructive confirm is `--coral`). Modals are for short confirmations only; long forms get a page.
- **Filters:** search + the 2 most-used filters in a toolbar, everything else in `FilterDrawer` ("All filters", Clear all, Show N results; side sheet on desktop, bottom sheet on phones), active filters as `FilterChips`. See `StudentSearchFilters`.
- **States:** `LoadingState` (skeleton rows), `EmptyState` (what happened + next step + action button), `.alert-error` / `.alert-success` for results. A failed request must show an error state with Try again, never an empty-results message.
- **Forms:** group fields in `fieldset.form-section` (legend + `.form-grid`), real `.form-label`s, example placeholders and `.form-hint`, one `btn-primary` in `.form-actions`.

**Do**
- Keep accent for the one primary action per area, the current item and one headline phrase; sage only for state; butter for highlight/counts; coral only for danger.
- Use the `--cream` page with `--paper` cards, never the reverse. Tinted tiles may sit on the canvas.

**Don't**
- Don't add a second brand colour and don't hardcode hex values in components.
- Don't use pure black fills or heavy black shadows; borders stay 1px `--line` / `--line-strong`.
- Don't put navigation at the bottom of the screen or render a second nav inside a page.

## UI/UX Guidelines

Distilled from the ACL "UI/UX: Design with AI" workshop (Oct 2026). Follow these when designing or building any interface. Core principle: **good UI/UX is a series of decisions you can defend.** Make the user's next step obvious, and make every exception intentional.

References cited in the workshop: Atlassian Design System, Google Material Design, U.S. Web Design System (USWDS).

---

### 0. Working Method

For every design task, follow: **Spot the problem → Diagnose → Learn the principle → Apply it.**

AI workflow (you are a collaborator; the human owns the design decision):

1. **Understand**: inspect the current flow before changing anything.
2. **Propose**: offer alternatives and explain trade-offs (aim for two or more options).
3. **Decide**: justify the selection.
4. **Implement**: reuse the existing design system.
5. **Verify**: test real states and real scenarios.

Rules:
- Ask for options first; choose, then verify. Do not jump straight to code.
- Reject or modify at least one AI suggestion and say why.
- Do not remove required features to make a design look cleaner.
- Do not write code until the design direction is agreed (when asked for a design brief).

#### Writing a good design brief (for yourself or when prompting)
- Vague: "Make a beautiful, modern travel website." (bad)
- Clear brief includes:
  - **User + goal** (e.g., a traveler quickly finds a suitable tour)
  - **The same requirements** (keep every filter/feature)
  - **Design options** (suggest two layouts, compare trade-offs)
  - **Constraints** (support small screens, reset, etc.)
  - **Verify** (explain choices, then test a real flow)
- Requirements say *what*. UX determines *how*. A requirement copied as-is is not a design brief.

---

### 1. Think Like a User

- Before designing, answer: **Who is the user? What is the goal? What must they know at each step?**
- A user journey is more than a list of screens. Typical booking journey:
  1. **Find**: relevant tours
  2. **Evaluate**: price + details
  3. **Choose**: date + time
  4. **Confirm**: result + next step
- Arrange the same features around the user's decision, not scattered across the page.

**Apply (booking page):**
- Lead with a clear title and key facts (rating, duration, group size).
- Show price early ("From €39 / person").
- Put the choice controls (date, time) and one primary action ("Check availability") together.
- Reassure near the action (e.g., "Free cancellation up to 24 hours before").
- Avoid vague marketing copy ("Unlock the magic…") and an unrelated CTA ("Explore more") competing with the booking task.

---

### 2. Visual Hierarchy

Ask: **What deserves attention first?**

#### Cards
- Use cards for **independent items** people may compare, select, or open (e.g., one card per tour).
- A card is a self-contained subject or summary.
- **Don't** put every detail in its own box (e.g., Name / Role / Status each in a card).
- For related details on a single page, prefer **spacing, section headings, and dividers** over extra containers.
- Don't use cards as decoration.

#### Grouping information
- Put key metadata (organizer, date, time) in a subtitle line near the title.
- Group "what you need to know" facts (location, availability, admission) in one section.
- Give one clear call to action (e.g., "Register for event") with a short explanation.
- Avoid a "Quick actions" block of generic, low-value links ("View more information").

#### Whitespace
- Whitespace is useful **when the page still explains the situation and offers a next step**.
- Empty states must be useful:
  - Bad: "No bookings. Showing 0 of 0 bookings."
  - Good: "No upcoming trips. You have no bookings yet. Find a trip and your itinerary will appear here." + an action button ("Explore experiences").

---

### 3. Design Systems

Goal: **one product, one visual language.** Pages should feel like one app.

#### Where consistency commonly breaks
1. Heading styles: inconsistent size, color, weight, spacing between title and subtitle.
2. Button styles: different colors, shapes, radii, or sizes for the same kind of action.
3. Form fields: inconsistent radii, label spacing, label/input overlap.
Also watch: inconsistent tints on selectable items, avatar styles, search input shapes, card backgrounds.

#### Rules
- **Specify tokens, not vibes.** Use design tokens, not random values.
- Define and reuse: color roles, typography, corner radius, spacing.
- Example token values from Atlassian (illustrative, not universal):
  - Corner radius: 6px controls/inputs, 8px cards/containers, 12px large dialogs/tables.
  - Spacing: 8px base unit; scale 4, 8, 12, 16, 24, 32px.
  - Related elements closer together; unrelated sections farther apart.
- Use consistent fonts for headings and for body/controls.

#### Primary action rule (Atlassian)
- Use **one clear primary action in each area**. If every action is equally prominent, users must work harder to choose.
- Don't: Save / Cancel / Delete all styled equally.
- Do: make the main action ("Save changes") visually primary; secondary actions (Cancel) subdued; destructive actions (Delete) clearly distinguished.

#### Theming (Material Theme Builder)
1. Start with **one source color**.
2. Generate **tonal palettes** (tones such as 10, 25, 40, 60, 80, 95), not six separate brand colors.
3. Map to **named roles** (Primary, Container, etc.).
4. Set typography roles (display/headings vs body/controls).
5. Export roles and map them into the app; apply the theme consistently everywhere.

---

### 4. Usability

Goal: **make the common task feel easy.**

#### Filters and progressive disclosure
- Show the **most-used controls first**; make the rest easy to find. **Hide complexity, not capability.**
- Don't make every filter compete for space (City, Country, Category, Price min/max, Duration, Rating, Language, Group size, Date, Availability, Sort all at once).
- Adapt to context and screen size:
  - Desktop: search + Date + Price + "All filters".
  - Mobile: search + "Filters (n)" opening a drawer.
- Show active filters as removable chips with a "Clear all" and a result count.
- An "All filters" panel should expose every option, with "Clear all" and "Show N results".
- Avoid filler copy and a results header that pushes content down.
- Layout choice depends on users, context, screen size:
  - **Toolbar**: a few frequent controls.
  - **Sidebar**: dense desktop catalogs with many recurring filters.
  - **Drawer**: mobile-first / limited space.

#### Horizontal scrolling (it depends)
- Tables where users compare rows and use row actions: avoid hiding actions off-screen.
- Workflow boards (stages left to right): horizontal scroll follows meaningful stages and is fine.

#### Modal vs full page (it depends)
- Use a **modal** for short, focused tasks such as a confirmation ("Cancel this booking?" with clear Keep / Cancel buttons and consequences stated).
- Use a **full page** for complex or long forms: give room for groups, guidance, errors, and review. A guided multi-step form is one option; a well-organized single page also works.
- Don't put a long form in a small scrolling dialog ("11 more questions below").
- The task determines whether a modal is appropriate.

#### Forms
- **Group fields** into meaningful sections (e.g., Company, Contact).
- Use **real labels** and **useful examples** as hints (e.g., "e.g., Atlas Travel Services", "name@company.com").
- Don't use vague placeholders ("Enter company...") or an unbroken field-after-field list.
- Offer "Save draft" and a clear "Continue"; show progress ("Step 2 of 3").

#### Row actions
- Don't hide important actions until hover.
- Make actions discoverable (visible "Edit" or a visible menu).
- On touchscreen or keyboard, important actions must remain discoverable.

---

### 5. Real-World Behavior

A perfect screenshot is not the finished interface. Design beyond the happy path.

#### States, feedback, recovery
Design every state of a flow, e.g., booking:
- **Default**: ready to act ("Choose a date and time.")
- **Loading**: in progress ("Please do not submit again.")
- **Success**: confirmed, with where to find it ("It is now in My bookings.")
- **Conflict/Error**: say what happened and what to do next ("Time unavailable. Choose another time slot.")
- The interface must explain **what happened** and **what the user can do next**.

#### Time-based data
- Show schedules in the right view for the task:
  - **List** for precise details and checking what happens next.
  - **Timeline/time view** for seeing the sequence and comparing timing.

#### Responsive layout
- **Adapt the layout, not just its width.**
- Desktop (about 1200px): summary beside the form.
- Mobile (about 375px): summary moves above the fields; primary action spans the full width.

#### Accessibility and devices
- Consider errors, devices, and accessibility in every design (keyboard, touch, discoverable actions).

---

### 6. Guiding AI

- Give AI a user, trade-offs, and success criteria, not just "make it beautiful."
- Keep all requirements; ask for options and pros/cons for desktop and mobile.
- All layout options can support the same requirements; choose based on users, context, and screen size.
- Cycle: **Explore** (ask for options) → **Choose** (explain your choice) → **Build** (implement) → **Test** (check real scenarios).

---

### 7. Avoiding AI Slop

Based on Maya Brennan's ["How to de-slopify your designs"](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9) (UX Collective). Slop is UI built from familiar parts combined by formula instead of decision. In this repo Tessera is the style reference, so these rules back it up; they never override it.

- **Name the tells, then fix each one.** Don't ship or add any of these: stock layouts (hero + three feature cards + generic stats), glassmorphism or `backdrop-filter` frosted panels, gradient or glowing buttons, emoji used as icons, neon borders or glows on dark backgrounds, and excess visual density (extra badges, dividers, decorative icons, filler copy).
- **Remove before you add.** Delete elements that carry no information first. Fewer, clearer elements beat more polish.
- **Be specific about color, type, icons and imagery.** In the app, use Tessera tokens only (rule 8). For anything outside it (a slide, a one-off mockup, a README graphic), state an explicit palette as hex values, one distinctive font instead of a default, flat colors instead of gradients, and no shadows unless the reference has them.
- **Icons:** use one open-source set, preferably [Lucide](https://lucide.dev), at one size and stroke. Never emoji. Adding the package needs team sign-off (rule 11).
- **Use real imagery** (real photos, screenshots or data) over generic illustrations or decorative blobs. Use only open-licensed sources such as Unsplash.
- **Follow the reference exactly.** When given a style reference, a Figma file or a screenshot, reproduce it as given; don't "improve" it back toward defaults. When choosing a new style, prefer digital, geometric ones (flat, grid-based, pixel-art) over organic, hand-drawn ones, which AI reproduces badly.
- **Don't copy other people's work.** Reference open-source libraries and general direction; never recreate another designer's or product's work without permission.
- **No vague passes.** If a design is called "AI-looking", "janky" or "not modern", never answer with a general "make it less AI" restyle. Name the specific tells you see, fix each one, and list what you changed.

---

### Quick Checklist

- [ ] User, goal, and journey stated before designing
- [ ] Most important thing is visually first; one clear primary action per area
- [ ] Cards only for independent items; spacing/headings/dividers for related details
- [ ] Empty states explain and offer a next step
- [ ] Headings, buttons, inputs, radii, spacing use shared tokens
- [ ] Frequent controls first; the rest in progressive disclosure (no capability removed)
- [ ] Modal only for short tasks; complex forms get a full page
- [ ] Forms grouped, labeled, with useful examples
- [ ] Row actions visible and keyboard/touch accessible
- [ ] Default, loading, success, and error/conflict states designed
- [ ] Layout adapted (not just resized) for mobile
- [ ] No slop tells (glass panels, glowing gradients, emoji icons, neon-on-dark, filler elements)
- [ ] Options compared, one AI suggestion challenged, and real flows tested

## Commands

| Task | Command |
|---|---|
| Run server | `cd server && npm run dev` (port 4000) |
| Run client | `cd client && npm run dev` (port 5173) |
| Test personal profile (#4) | `cd server && npm run test:profile` (isolated tests; no database writes) |
| Test notifications (#5) | `cd server && npm run test:notifications` (isolated tests; no database writes) |
| Lint client | `cd client && npm run lint` |
| Test server | `cd server && npm test` (Node test runner, isolated database mocks; no shared DB writes) |
| Seed DB | The seed is not in the repo (`server/src/seed/` is gitignored). The data-layer owner runs `cd server && npm run seed`; it asks you to type the database name because it wipes every collection (`-- --force` skips the prompt). It must include the evaluation data in `REQUIREMENTS.md`. |

Run `npm run lint` in `client/` before finishing a task — zero errors.

## Test accounts

The shared database is seeded with dummy accounts. Every password is `Password123!`. One per role (full list in the README):

| Role | Email |
|---|---|
| Administrator | `admin@guc.edu.eg` |
| Coordinator | `mona.saleh@guc.edu.eg` |
| Advisor | `amr.talaat@guc.edu.eg` |
| Normal Student | `malak.ashraf@student.guc.edu.eg` |
| Advising Student | `omar.khaled@student.guc.edu.eg` |
| Reset Password Student | `zeyad.moustafa@student.guc.edu.eg` |

If these accounts are missing, the database needs reseeding — ask the data-layer owner.

## Git

- Work on a feature branch off `development`; open PRs into `development`.
- Name feature branches `feature/<short-name>` using lowercase words separated by hyphens. Name commits `<type>(<scope>): <what changed>` (for example, `feat(schedule): assign a standard group`).
- Never push directly to `main`.
- Only commit files related to your task — no `.env`, no `node_modules`, no unrelated changes.

## Keep This File Updated

If you add a convention, folder, env var, or command the team should know about, update this file in the same PR.
