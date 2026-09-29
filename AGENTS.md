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
8. **Styling:** approach not decided yet. Until it is, keep colors and spacing defined in one place (CSS variables in `index.css`) rather than hardcoded in components, and make pages work on mobile and desktop.
9. **Naming:** files `camelCase.js` on the server (`user.service.js`, `user.controller.js`, `user.routes.js`), models `PascalCase.js` (`User.js`), React components `PascalCase.jsx`, hooks `useX.js`.
10. **Secrets stay in `server/.env`** (never committed). If you add an env var, add it to the `.env` list in the README.
11. **Don't add new npm packages without checking with the team.**
12. **Models are shared: add, never delete.** Every feature depends on them. You may add a field, but it must be optional or have a default. Never remove, rename or retype an existing field, tighten its validation, or remove an enum value, and don't edit `sharedSchemas.js` without telling the data-layer owner. Ask first if a change needs more than a new field.

## Shared building blocks

Already built. Use them instead of writing your own.

- **Stubs:** every Sprint 1 route, controller and service already exists as a stub whose TODO header names its requirements and models, and every route file is mounted in `app.js`. Fill the stubs in; don't create parallel files or new mount points for the same feature.
- **Errors:** in services, throw `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError` or `ConflictError` (or `new AppError(message, status)`) from `utils/errors.js`. `middleware/errorHandler.js` formats them, and also turns Mongoose validation, bad-id and duplicate-key errors and JWT errors into clean 400/401/409 responses. The body is `{ ok: false, error: { message, details? } }`, where `details` lists field-level messages. Messages are shown to users, so make them actionable. No try/catch in controllers; Express 5 forwards async errors.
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

## Commands

| Task | Command |
|---|---|
| Run server | `cd server && npm run dev` (port 4000) |
| Run client | `cd client && npm run dev` (port 5173) |
| Lint client | `cd client && npm run lint` |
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
- Never push directly to `main`.
- Only commit files related to your task — no `.env`, no `node_modules`, no unrelated changes.

## Keep This File Updated

If you add a convention, folder, env var, or command the team should know about, update this file in the same PR.
