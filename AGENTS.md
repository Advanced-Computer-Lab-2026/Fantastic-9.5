# AGENTS.md — Fantastic-9.5

**GUC University Scheduling System** — a MERN app (React + Vite in `client/`, Express + Mongoose in `server/`, MongoDB Atlas).
10 people work on this repo. Match existing patterns over personal style.

**Before building a feature, read its requirement in [`REQUIREMENTS.md`](REQUIREMENTS.md)** (by `#ID`). The notes under each requirement are grading rules, not suggestions. **Only Sprint 1 is in scope** — don't build features that aren't listed there.

## Domain

**Roles** (no sign-up — accounts are seeded; only active accounts can log in):
- **Normal Student** — gets a standard schedule from a group template; can request whole-schedule swaps with other students.
- **Advising Student** — irregular student (probation, failed/unattended courses, transfer, undeclared major); gets a custom schedule built by an Advisor.
- **Advisor** — builds advising students' schedules, requests extra hours, creates graduation plans.
- **Coordinator** — approves requests (removals, extra hours, exit exams, graduation plans), manages advisors and templates.
- **Administrator** — manages terms, course catalogue, course offerings, user accounts.

Staff emails end in `@guc.edu.eg`, students in `@student.guc.edu.eg`. Student IDs are 1–2 digits, a dash, then 1–5 digits (e.g. `64-12345`, `61-305`).

**Sprint 1 models** (`server/src/models/`, one per file; shared sub-schemas in `sharedSchemas.js`): `User`, `StudentProfile`, `AdvisorProfile`, `AdvisorAssignment`, `AcademicTerm`, `Course`, `CourseOffering` (embeds `slots`, each with `sessions`), `ScheduleTemplate`, `Schedule`, `SchedulingPreference`, `CourseRecord`, `Wallet`, `WalletTransaction`, `Notification`, `PasswordResetOtp`, `ReceivedEmail`, plus `GraduationPlan` and `ExitExamRequest` (#103+). Fields for each are in [`DATA_MODELS.md`](DATA_MODELS.md) — read it before touching a model.

**Coming in Sprint 2 — don't build yet**, but don't design models that block them: swap requests, slot-change requests, mandatory-course removal, extra-hours requests and payments, graduation plans, exit exams, activity history.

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
8. **Styling:** follow the [Design System — Tessera](#design-system--tessera) below. Define its tokens once as CSS variables in `index.css` and use them in components — never hardcode colors, radii, shadows or fonts — and make pages work on mobile and desktop.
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
- **Advisor membership and notification (#11–#13):** coordinator-only `GET /api/advisors/lookup?email=…`, `POST /api/advisors` and `PATCH /api/advisors/remove` manage existing advisor accounts through `AdvisorProfile`. Membership changes preserve users, current student assignments and all history. The `#advisors` page uses `advisorsApi.js` and `useAdvisorManagement`. No real email is ever sent: each change creates an in-app `Notification` for the advisor (the dev mailbox lists notifications as emails too), returned as `data.notification`. A notification failure never rolls back membership.
- **Advisor assignment (#14–#15):** coordinator-only `GET /api/advisors` lists eligible active members. `PATCH /api/students/:userId/advisor` takes `{ advisorId, expectedAdvisorId }` (null for no current advisor). `student.service.js` updates `StudentProfile.currentAdvisor`, ends the open `AdvisorAssignment` records and appends the new assignment in one transaction; no schedules or other student records change. `AdvisorAssignmentForm` uses `useAdvisorAssignment`; `useStudentDetails` reloads the selected student and history. Advising students see the latest advisor through the existing own-profile endpoint, shown on their dashboard profile.
- **Academic history and transcripts (#54–#56):** `GET /api/students/:userId/academic-history` and `GET /api/students/:userId/transcript?academicYear=2026%2F2027` allow advising students to read only their own records, and Advisors/Coordinators to read any advising student. The existing directory also accepts Advisors and restricts their results/details to advising students. `academicHistory.service.js` derives unique passed courses, completed hours, current courses, remaining major-catalogue courses and attended years from `CourseRecord`. `AcademicHistoryPage` uses `studentsApi.js`, `useAcademicHistory` and `useTranscript`. The PDF download revalidates access and displays the same fresh transcript before rendering paginated image-based PDF pages in the browser; it adds no npm dependency. Hash routes are `#academicHistory` for students and `#academicHistory/<userId>` for staff.
- **Schedule views (#31–#34, #49):** `resolveScheduleEntries(entries)` in `scheduleView.service.js` turns schedule or template entries into courses with their lecture, tutorial and lab groups, credit-hour total and days off; use `loadOfferings` first to resolve several schedules with one query. `GET /api/schedules/me` (students) and `GET /api/schedules/students/:studentId` (advisor, coordinator, admin) apply the #31 visibility rules on the server. On the client, render any week with `WeekCalendar` and shape data with `client/src/utils/scheduleFormat.js`.
- **Dev mailbox (#2):** `requestPasswordReset` also stores the OTP message as a `ReceivedEmail` through `devMailbox.service.js`. The `#mailbox` / `#mailbox/<email>` page (`MailboxPage` → `MailboxLoginPage` / `MailboxInbox`, `mailboxApi.js`, `useMailboxAccess`, `useMailbox`) needs no app login. `GET /api/dev-mailbox` returns stored `ReceivedEmail`s plus the address owner's `Notification`s as messages. Sign-in shows a random question from `constants/mailboxSecurity.js` and accepts any non-empty answer — nothing is stored or verified: `GET /api/dev-mailbox/access`, `POST /login`, `POST /logout`, then `GET /api/dev-mailbox` reads only the address in the `mailbox_session` httpOnly cookie. Every route is 404 when `NODE_ENV=production`; never enable it there.
- **Course offerings (#22–#27):** admin-only `/api/offerings` (`offering.routes.js` → `offering.controller.js` → `offering.service.js`, input checked in `middleware/offeringValidation.js`) is backed by the `CourseOffering` model. `POST /` creates an offering with its lecture, tutorial and lab slots: one offering per course and term, the term season must be in the course's `offeringSeasons`, eligible groups must come from the course curriculum, each type with contact hours needs a group with `ceil(hours / CONTACT_HOURS_PER_SESSION)` sessions, and a room cannot be double-booked in a term. `assignedCount` is never accepted from clients and `remainingCapacity` is derived. `GET /course-requirements/:courseId` tells the form which groups to scaffold. Slot capacity/session edits and deletes use conditional atomic updates on `assignedCount`. The `#courseOfferings` page uses `courseOfferingsApi.js`, `useCourseOfferings`, `useOfferingTerms` and the `Offering*` components. The old in-memory `/api/course-offerings` prototype was removed.
- **Graduation plans (#103–#107):** advisor-only `/api/graduation-plans` (`graduationPlan.routes.js` → `graduationPlan.controller.js` → `graduationPlan.service.js`, body shape checked in `middleware/graduationPlanValidation.js`). `GET /students/:studentId/options` returns the advising student's remaining courses (core and huma, split from electives), the next `GRADUATION_PLAN_MAX_TERMS` Winter/Spring/Summer terms after the current term with each term's credit-hour limit, and the Advisor's own unsubmitted plan. `POST /` takes `{ student, terms: [{ academicYear, season, courses }] }`; `checkPlan` splits findings into `errors` (wrong now: season, prerequisite planned in the same or a later term, credit limit, finished/unknown course, term outside the window) and `incomplete` (#106: unassigned courses, elective count, prerequisite not planned yet). Saving a draft rejects only `errors`, reported together in `error.details`; `incomplete` comes back as `plan.issues` (also on options), and `POST /:planId/submit` (#107, body `{ expectedVersion }`) re-checks the stored terms with `validPlanFields(..., { requireComplete: true })`, so only the single failed course covered by an approved exit exam may stay unassigned. Submitting sets `submittedAt`; the plan is then read-only (update/delete/submit return 409), the Advisor's options return it read-only, and no other plan for that student can be submitted, nor a new draft started by that Advisor, while it awaits the Coordinator's decision (`AWAITING_DECISION`, to be narrowed when the decision story adds decision fields). The rules are: offering season, prerequisites passed/in progress or planned in an earlier term, per-term limit (`STANDARD_TERM_CREDIT_HOURS` minus `PROBATION_CREDIT_HOUR_REDUCTION` for probation, unless `getApprovedCreditLimits` returns an approved limit — wire Sprint 2 extra-hours approvals there), every required course placed, exactly the missing `GRADUATION_ELECTIVES_REQUIRED` electives. A failed course with an approved `ExitExamRequest` may be left out, and the plan records that request. Plan terms are year + season, not `AcademicTerm` refs. `PUT /:planId` (#104) takes `{ terms, expectedVersion }` and re-runs the same rules; only the creator may update, only while `submittedAt` is null (others get 404, a submitted plan 409), with a conditional `findOneAndUpdate` on owner, draft and `__v` so a stale tab or a plan submitted meanwhile is never overwritten. `DELETE /:planId?expectedVersion=N` (#105) follows the same owner/draft/version rules with a conditional `deleteOne`; a private, never-submitted draft is removed outright (it is not history), while submitted plans are kept. One unsubmitted plan per Advisor and student; drafts are returned only to their creator, with `version` for updates. The `#graduationPlan/<userId>` page (`GraduationPlanPage` → `GraduationPlanBuilder` / `SavedGraduationPlan`, `graduationPlansApi.js`, `useGraduationPlan`) opens from the student directory's Planning tab.
- **Exit-exam requests (#108):** advisor-only `/api/exit-exam-requests` (`exitExam.routes.js` → `exitExam.controller.js` → `exitExam.service.js`, body checked in `middleware/exitExamValidation.js`). It reuses `planningContext` and `requireActiveAdvisor` from `graduationPlan.service.js`. `GET /students/:studentId` returns whether a request is possible, the candidate course and the student's earlier requests; `POST /` takes `{ student, course, reasonType, reason }` (`EXIT_EXAM_REASONS`, explanation 15–1000 characters). A request is allowed only when the student has exactly one remaining failed core/huma course (a failed elective does not count), it must name that course, and a pending or approved request for it blocks another (a partial unique index also guards pending ones). Status is derived from `decision` (null = pending). Any active Advisor may request it. The section sits on the `#graduationPlan/<userId>` page (`ExitExamRequestSection`, `exitExamsApi.js`, `useExitExamRequests`). The Coordinator decision is a later story.
- **Page sections:** split a busy page into a tab bar with `SectionTabs` (search → results table, all items, create/edit form), as in the student directory, Terms, Catalogue and Course offerings. Sections are in-page state; filters live above them so they survive switching.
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

## Design System — Tessera

Visual reference for all UI, taken from the Behance project [Tessera](https://www.behance.net/gallery/256001367/Tessera). Warm cream canvas, flat colour tiles (sage, butter, coral, blush) and one deep aubergine ink for text and filled buttons. Crisp small radii, soft warm shadows, geometric display type with mono micro-labels. Every value below is defined once as a CSS variable in `client/src/index.css` (rule 8) — use the variables, never hardcode.

```css
:root {
  /* Palette */
  --ink: #2b2130;         /* text, filled buttons, dark surfaces */
  --plum: #4a2c3e;        /* hover on ink fills, dark feature backdrops */
  --sage: #bcd9c8;        /* success / active state, primary tint card */
  --butter: #f6d56a;      /* highlight badges, active nav link, hover tint */
  --coral: #e8563f;       /* ONE emphasis word per headline, danger, destructive */
  --blush: #ecd9d4;       /* warm tint card, soft notices */
  --cream: #f7f2ea;       /* page canvas */
  --paper: #fffdf9;       /* card surfaces */
  --cream-deep: #efe8dc;  /* neutral badges */
  --line: #e4dccf;        /* 1px borders, dividers */
  --line-strong: #d3c9ba; /* input borders */
  --muted: #6e6270;       /* secondary text */
  --faint: #756977;       /* labels */
  --success-ink / --success-bg / --danger-ink / --danger-bg   /* alert text + fills */

  /* Type */
  --font-display: 'Outfit', ...;  --font-ui: 'Inter', ...;  --font-mono: 'DM Mono', ...;

  /* Radius */  --radius-badge: 4px; --radius-btn: 8px; --radius-input: 8px; --radius-card: 14px; --radius-feature: 18px; --radius-mockup: 24px;
  /* Shadow */  --shadow-warm, --shadow-deep, --shadow-nav, --shadow-btn
  /* Spacing */ --space-1…--space-8 (4, 8, 12, 16, 24, 32, 48, 64px); --content-max: 1200px; --nav-height: 64px; --z-nav
}
```

**Legacy names:** `--navy`, `--mint`, `--slate`, `--graphite`, `--canvas`, `--snow`, `--cloud`, `--stone` and `--radius-pill` still work as aliases of the tokens above, so older pages keep rendering. Use the Tessera names in new code. `--dawn` and `--font-hand` (Caveat) were removed.

**Fonts:** Outfit, Inter and DM Mono load through the Google Fonts `<link>` in `client/index.html` (not an npm package, see rule 11).

**Type**
- Headlines and section titles: `--font-display`, weight 500, letter-spacing `-.02em`, line-height 1.1. Never use it below 24px, nor for body text, buttons, nav links or form labels.
- UI and body: Inter, letter-spacing `-.01em`, line-height 1.55, body 16px, small 14px.
- Micro-labels (form labels, badges, eyebrows, hints such as `.handwritten`): `--font-mono`, 11–13px, letter-spacing `.04–.06em`. Uppercase is for these only.

**Layout:** content max-width `--content-max` (1200px) with 24px side padding; spacing follows the 8px scale (`--space-*`). Pages already reserve room for the top nav through `body:has(.site-nav)` — don't add top offsets of your own, and don't add bottom padding for navigation.

**Components**
- **Navigation:** `Navbar.jsx` + `Navbar.css`. A fixed top bar, `--nav-height` tall, cream with a 1px `--line` bottom border: logo mark + wordmark + role badge on the left; page links, the user's email and a **Log Out** primary button on the right. Links are plain text; hover is `--cream-deep`; the current page (`aria-current="page"`) is `--butter`. At 1280px and below the links collapse behind a menu button (`aria-expanded` / `aria-controls`) that opens a dropdown panel; Escape, an outside click, following a link or a route change closes it. The link set is the same on every page (current one highlighted); role links live in the `ROLE_LINKS` / `STUDENT_LINKS` tables in `Navbar.jsx`, so add new pages there. Every sub-page starts with the shared `BackLink` component (`← Back to …`), never a custom back button. Hidden when printing.
- **Primary button:** `--ink` fill, cream text, Inter 15px weight 500, padding 12px 22px, `--radius-btn`, hover `--plum`. Ghost button: transparent, 1px ink border, hover `--butter`. Quick button: `--sage` fill.
- **Cards:** `--paper`, `--radius-card`, 1px `--line` border, `--shadow-warm`, 24px padding. Tinted variants `.card-sage`, `.card-blush`, `.card-butter` (no border) for highlighted tiles.
- **Badges:** `--radius-badge`, mono 11px uppercase. Sage = success/active, butter = highlight/count, cream-deep = neutral.
- **Inputs:** `--radius-input`, 1px `--line-strong` border; focus = ink border + 3px `--sage` ring. Visible `:focus-visible` outline (2px ink) is global.
- **Alerts:** `.alert-error` (coral border, `--danger-bg`) and `.alert-success` (sage border, `--success-bg`).
- **List rows:** 1px `--line` border, `--radius-input`, 12px padding, 14px text, tabular numbers for times and amounts.

**Do**
- Keep ink as the carrier of the UI; one coral phrase per headline; sage only for state; butter for highlight/active.
- Use `--cream` page with `--paper` cards, never the reverse. Tinted tiles may sit on cream.

**Don't**
- Don't add accent colours (no green CTA, no blue buttons) and don't hardcode hex values in components.
- Don't use pure black fills or cold black shadows; borders stay 1px `--line` / `--line-strong`.
- Don't put the nav back at the bottom of the screen or render a second nav inside a page.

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

If these accounts are missing, the database needs reseeding — ask the data-layer owner.

## Git

- Work on a feature branch off `development`; open PRs into `development`.
- Name feature branches `feature/<short-name>` using lowercase words separated by hyphens. Name commits `<type>(<scope>): <what changed>` (for example, `feat(schedule): assign a standard group`).
- Never push directly to `main`.
- Only commit files related to your task — no `.env`, no `node_modules`, no unrelated changes.

## Keep This File Updated

If you add a convention, folder, env var, or command the team should know about, update this file in the same PR.
