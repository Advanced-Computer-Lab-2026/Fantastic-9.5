# AGENTS.md — Fantastic-9.5

**GUC University Scheduling System** — a MERN app (React + Vite in `client/`, Express + Mongoose in `server/`, MongoDB Atlas).
10 people work on this repo. Match existing patterns over personal style.

**Before building a feature, read its requirement in [`docs/requirements.md`](docs/requirements.md)** (by `#ID`). The notes under each requirement are grading rules, not suggestions. **Only Sprint 1 is in scope** — don't build features that aren't listed there.

## Domain

**Roles** (no sign-up — accounts are seeded; only active accounts can log in):
- **Normal Student** — gets a standard schedule from a group template; can request whole-schedule swaps with other students.
- **Advising Student** — irregular student (probation, failed/unattended courses, transfer, undeclared major); gets a custom schedule built by an Advisor.
- **Advisor** — builds advising students' schedules, requests extra hours, creates graduation plans.
- **Coordinator** — approves requests (removals, extra hours, exit exams, graduation plans), manages advisors and templates.
- **Administrator** — manages terms, course catalogue, course offerings, user accounts.

Staff emails end in `@guc.edu.eg`, students in `@student.guc.edu.eg`. Student IDs are `XX-XXXXX` (e.g. `64-12345`).

**Sprint 1 entities:** User · Student profile · Academic Term (with deadlines) · Course (catalogue) · Course Offering (a course in one term, with lecture/tutorial/lab groups — day, time, room, capacity) · Schedule Template (normal students) · Schedule · Scheduling Preferences · Wallet (view only) · Notification.

**Coming in Sprint 2 — don't build yet**, but don't design models that block them: swap requests, slot-change requests, mandatory-course removal, extra-hours requests and payments, graduation plans, exit exams, activity history.

**Rules that apply everywhere:**
- **Workflow status is derived**, never set manually. Compute it from completed actions (see #6).
- **Enforce permissions and deadlines on the server.** Hiding a button is not enough — each role may only see/act on what its requirement allows.
- **Seat capacity must be atomic.** Assigning, changing, or swapping slots uses a conditional atomic update (e.g. `findOneAndUpdate` with `assignedCount < capacity` + `$inc`) or a Mongoose transaction. Two users must never get the last seat. Swaps and multi-document changes run in one transaction — no partial updates.
- **Never hard-delete history.** Deactivate users, keep audit/activity records, keep reversal history.
- **Academic rules live in one file** (`server/src/constants/academicRules.js`): credit-hour allowances, probation reduction, extra-hour limits and prices, status enums. Never hardcode these numbers elsewhere.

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
10. **Secrets stay in `server/.env`** (never committed). If you add an env var, add it to `server/.env.example` too.
11. **Don't add new npm packages without checking with the team.**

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
├── config/       # db connection
├── constants/    # academicRules.js, status enums
├── models/       # Mongoose schemas
├── controllers/
├── services/
├── routes/       # mounted in app.js under /api/<resource>
├── middleware/   # auth, validation, central error handler
├── seed/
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
| Seed DB | `cd server && npm run seed` (must include the evaluation data in `docs/requirements.md`) |

Run `npm run lint` in `client/` before finishing a task — zero errors.

## Git

- Work on a feature branch off `development`; open PRs into `development`.
- Never push directly to `main`.
- Only commit files related to your task — no `.env`, no `node_modules`, no unrelated changes.

## Keep This File Updated

If you add a convention, folder, env var, or command the team should know about, update this file in the same PR.
