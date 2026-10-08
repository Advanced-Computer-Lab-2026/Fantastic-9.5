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

**Sprint 1 models** (`server/src/models/`, one per file; shared sub-schemas in `sharedSchemas.js`): `User`, `StudentProfile`, `AdvisorProfile`, `AdvisorAssignment`, `AcademicTerm`, `Course`, `CourseOffering` (embeds `slots`, each with `sessions`), `ScheduleTemplate`, `Schedule`, `SchedulingPreference`, `CourseRecord`, `Wallet`, `WalletTransaction`, `Notification`, `PasswordResetOtp`. Fields for each are in [`DATA_MODELS.md`](DATA_MODELS.md) — read it before touching a model.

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
8. **Styling:** follow the [Design System — Template 5](#design-system--template-5-notebook) below. Define its tokens once as CSS variables in `index.css` and use them in components — never hardcode colors, radii, shadows or fonts — and make pages work on mobile and desktop.
9. **Naming:** files `camelCase.js` on the server (`user.service.js`, `user.controller.js`, `user.routes.js`), models `PascalCase.js` (`User.js`), React components `PascalCase.jsx`, hooks `useX.js`.
10. **Secrets stay in `server/.env`** (never committed). If you add an env var, add it to the `.env` list in the README.
11. **Don't add new npm packages without checking with the team.**
12. **Models are shared: add, never delete.** Every feature depends on them. You may add a field, but it must be optional or have a default. Never remove, rename or retype an existing field, tighten its validation, or remove an enum value, and don't edit `sharedSchemas.js` without telling the data-layer owner. Ask first if a change needs more than a new field.

## Shared building blocks

Already built. Use them instead of writing your own.

- **Stubs:** every Sprint 1 route, controller and service already exists as a stub whose TODO header names its requirements and models, and every route file is mounted in `app.js`. Fill the stubs in; don't create parallel files or new mount points for the same feature.
- **Errors:** in services, throw `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError` or `ConflictError` (or `new AppError(message, status)`) from `utils/errors.js`. `middleware/errorHandler.js` formats them, and also turns Mongoose validation, bad-id and duplicate-key errors and JWT errors into clean 400/401/409 responses. The body is `{ ok: false, error: { message, details? } }`, where `details` lists field-level messages. Messages are shown to users, so make them actionable. No try/catch in controllers; Express 5 forwards async errors.
- **Profile and workflow:** `GET /api/users/me` returns only the authenticated user's profile. `scheduleWorkflow.service.js` shares term selection and derived status with the student directory. Frontend `#home` / `#profile` navigation uses `useAppPage`; profile data goes through `usersApi.js` and `useProfile`.
- **Notifications (#5):** `GET /api/notifications?page=1&status=all` (status: all/unread/read) lists the session user's inbox (20 per page). `PATCH /api/notifications/:notificationId/read` marks only an owned notification and preserves its first read timestamp. `PATCH /api/notifications/read-all` marks all owned unread records in one transaction. `GET /api/notifications/unread-count` powers `NotificationNavLink` through `useUnreadNotificationCount`, refreshed by the `notifications-changed` event and window focus. Frontend API calls go through `notificationsApi.js` and `useNotifications`; `useAppPage` handles hash navigation.
- **Advisor membership and email (#11–#13):** coordinator-only `GET /api/advisors/lookup?email=…`, `POST /api/advisors` and `PATCH /api/advisors/remove` manage existing advisor accounts through `AdvisorProfile`. Membership changes preserve users, current student assignments and all history. The `#advisors` page uses `advisorsApi.js` and `useAdvisorManagement`. `email.service.js` sends through the Resend HTTP API using `RESEND_API_KEY` and `EMAIL_FROM` in `server/.env`. Failed email attempts do not roll back membership; the result offers manual retry through `POST /api/advisors/notify`, guarded by the current event and timestamp.
- **Advisor assignment (#14–#15):** coordinator-only `GET /api/advisors` lists eligible active members. `PATCH /api/students/:userId/advisor` takes `{ advisorId, expectedAdvisorId }` (null for no current advisor). `student.service.js` updates `StudentProfile.currentAdvisor`, ends the open `AdvisorAssignment` records and appends the new assignment in one transaction; no schedules or other student records change. `AdvisorAssignmentForm` uses `useAdvisorAssignment`; `useStudentDetails` reloads the selected student and history. Advising students see the latest advisor through the existing own-profile endpoint and **My advisor** dashboard link.
- **Academic history and transcripts (#54–#56):** `GET /api/students/:userId/academic-history` and `GET /api/students/:userId/transcript?academicYear=2026%2F2027` allow advising students to read only their own records, and Advisors/Coordinators to read any advising student. The existing directory also accepts Advisors and restricts their results/details to advising students. `academicHistory.service.js` derives unique passed courses, completed hours, current courses, remaining major-catalogue courses and attended years from `CourseRecord`. `AcademicHistoryPage` uses `studentsApi.js`, `useAcademicHistory` and `useTranscript`. The PDF download revalidates access and displays the same fresh transcript before rendering paginated image-based PDF pages in the browser; it adds no npm dependency. Hash routes are `#academicHistory` for students and `#academicHistory/<userId>` for staff.
- **Schedule views (#31–#34, #49):** `resolveScheduleEntries(entries)` in `scheduleView.service.js` turns schedule or template entries into courses with their lecture, tutorial and lab groups, credit-hour total and days off; use `loadOfferings` first to resolve several schedules with one query. `GET /api/schedules/me` (students) and `GET /api/schedules/students/:studentId` (advisor, coordinator, admin) apply the #31 visibility rules on the server. On the client, render any week with `WeekCalendar` and shape data with `client/src/utils/scheduleFormat.js`.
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

## Design System — Template 5 (Notebook)

Visual reference for all UI. A warm paper canvas, one dark navy accent, and handwritten margin notes. It merges two reference systems: Tracky (navy / coral / mint, chunky display type) and Merlin (paper canvas, dawn gradient, pill shapes, floating nav). Define every value below once as a CSS variable in `client/src/index.css` (rule 8) and use the variables in components — never hardcode.

```css
:root {
  /* Color */
  --navy: #151b31;      /* primary text, filled buttons, dark feature cards */
  --coral: #ff5858;     /* ONE emphasis word/phrase per headline, links in banners */
  --mint: #86e0c1;      /* status only: success, active timer, "done" badges */
  --butter: #fedf89;    /* announcement banner, highlight badges */
  --slate: #6d6f75;     /* secondary text */
  --graphite: #808080;  /* labels, muted logos */
  --canvas: #f5f5f4;    /* page background */
  --snow: #ffffff;      /* card surfaces */
  --blush: #fdf8f7;     /* warm accent card */
  --cloud: #eeeeee;     /* 1px borders, neutral badges */
  --stone: #e8e7e5;     /* dividers on white cards */
  --dawn: linear-gradient(180deg, rgb(150,223,255) 0%, rgb(237,237,237) 58.17%, rgb(221,221,221) 100%);

  /* Type */
  --font-display: 'Bagel Fat One', ui-sans-serif, system-ui, sans-serif;
  --font-ui: 'Inter', ui-sans-serif, system-ui, sans-serif;
  --font-hand: 'Caveat', cursive;

  /* Radius */
  --radius-input: 12.5px;
  --radius-badge: 8px;
  --radius-card: 20px;
  --radius-feature: 24px;
  --radius-mockup: 30px;
  --radius-pill: 100px;

  /* Shadow */
  --shadow-warm: rgba(138,133,125,.2) 0 1px 4px 0;   /* every card */
  --shadow-deep: rgba(0,0,0,.25) 0 40px 60px 0;      /* product mockup only */
  --shadow-nav: rgb(238,238,238) 0 3px 8px 0;        /* floating nav capsule */
  --shadow-btn: rgba(0,0,0,.1) 0 1px 3px, rgba(0,0,0,.06) 0 1px 2px;
}
```

**Fonts:** load Bagel Fat One, Inter and Caveat with a Google Fonts `<link>` in `client/index.html` (not an npm package, see rule 11).

**Type**
- Headlines and section titles: `--font-display`, weight 400, letter-spacing `.03em`, line-height 1.1–1.16, sizes 68 / 46 / 36px. Never use it for body text, buttons, nav, or form labels.
- UI and body: Inter, letter-spacing `-.01em`, line-height 1.55, body 16px, small 14px, badges 12px.
- Uppercase labels: Inter 10px, weight 500, letter-spacing `.042em`, color `--graphite`. Uppercase is for these labels only.
- Handwritten notes: `--font-hand`, weight 600, 26–28px, navy, slightly rotated (−7° to −2°). Use sparingly for annotations ("start → stop → continue"); a wavy coral underline marks the call to action.

**Layout:** content max-width 1200px with 24px side padding, 80px between sections. The dawn gradient sits only at the very top of the page (absolute, ~560px tall, faded out with a mask), never as a section divider.

**Components**
- **Primary button:** navy fill, white text, Inter 15px weight 500, padding 12px 24px, fully pill-shaped (`--radius-pill`), `--shadow-btn`. On dark cards use the inverse (white fill, navy text). Ghost button: transparent, 1px navy border, pill.
- **Announcement banner:** full-width `--butter`, 14px centered, a coral link, × close at the right.
- **Floating nav capsule:** fixed bottom-center, 24px from the bottom, white, pill, `--shadow-nav`. Contains logo mark, links, login, and an outlined Sign up pill. Use it instead of a top bar.
- **Hero:** centered display headline with exactly one coral phrase and an inline timer widget (white pill with a mint circular play button). Above it, a social-proof pill with a small mint dot. Below it, one primary button and a handwritten note.
- **Cards:** white, `--radius-card`, 1px `--cloud` border, `--shadow-warm`, 20px padding. Warm variant uses `--blush`.
- **Dark feature card:** navy, `--radius-feature`, 48px padding, display heading, white text at 75% opacity, inverse button, with a tilted (−5°) white card overlapping the right edge.
- **Product mockup:** `--radius-mockup`, soft pastel gradient backdrop, white app window inside, `--shadow-deep`. This is the only place the deep shadow appears.
- **Badges:** `--radius-badge`, 12px weight 500, navy text. Mint = success/active, butter = highlight, cloud = neutral.
- **List rows:** 1px `--cloud` border, `--radius-input`, 12px padding, 14px text, tabular numbers for times and amounts.

**Do**
- Keep color rare: navy carries the UI, coral appears once per visual zone, mint only for state.
- Use pill radius on all buttons and the nav capsule; never below 12.5px on inputs or 20px on cards.
- Use `--canvas` page with `--snow` cards, never the reverse.

**Don't**
- Don't add accent colors (no green CTA, no blue buttons) — Merlin's signal green is intentionally dropped here.
- Don't use pure black fills or cold black drop shadows on cards.
- Don't use heavy borders (1px `--cloud` or `--stone` only).
- Don't apply the display font below 24px.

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
