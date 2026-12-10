# GUC University Scheduling System (Fantastic-9.5)

A web app for the German University in Cairo (GUC) that handles the whole scheduling cycle in one place: standard group schedules for normal students, custom advising schedules for irregular students, extra credit hours and their payment, graduation plans, exit exams, swaps, slot changes and the notifications around all of them.

Built with the MERN stack by team **Fantastic-9.5** for the Advanced Computer Lab course (Winter 2026).

---

## Table of contents

- [Motivation](#motivation)
- [Build Status](#build-status)
- [Code Style](#code-style)
- [Screenshots](#screenshots)
- [Tech/Framework used](#techframework-used)
- [Features](#features)
- [Code Examples](#code-examples)
- [Installation](#installation)
- [API References](#api-references)
- [Tests](#tests)
- [How to Use](#how-to-use)
- [Contribute](#contribute)
- [Credits](#credits)
- [License](#license)

---

## Motivation

Every term, scheduling at GUC goes through many hands. Administrators set up terms, the course catalogue and offerings. Coordinators build standard group templates and approve exceptions. Advisors build one-off schedules for students who are on probation, have failed or unattended courses, transferred, or have no declared major. Students want to see their schedule, swap groups, ask for slot changes and pay for extra hours.

This is usually spread over spreadsheets, emails and paper forms, so requests get lost, seats get double-booked and nobody can see what is blocking a student. We built this system so that every step has an owner, every request has a status and history, the server enforces the academic rules (prerequisites, credit-hour limits, seat capacity, deadlines), and each person gets notified when something needs them.

---

## Build Status

- The `main` branch builds and runs. The server test suite passes (**962 of 962 tests** on `main`, 28 Nov 2026), and `npm run lint` in `client/` reports no errors.
- The project is still in development (Sprint 2 of 3). It is **not deployed**; it runs locally against a MongoDB Atlas database.
- There is no CI pipeline yet. Tests and lint are run by hand before merging.

### Known issues and limitations

There is no such thing as a perfect project. These are the issues we know about:

- **No client-side tests.** Only the server has automated tests. The React app is checked with ESLint and manual testing only.
- **No end-to-end tests or saved Postman collection.** Server tests use isolated mocks of the database, so they do not prove the app works against a real MongoDB instance. The Postman checks in [Tests](#tests) were run by hand and are not automated.
- **Manual review only for the UI.** Each member tested their own Sprint 2 stories by hand on the website (tracked in GitHub issues #62–#70, all closed on 27 Nov 2026). There is no automated UI testing, so a later change can break a page without any test failing.
- **Leftover stubs.** A few Sprint 1 files (`user`/`student` controllers, services and routes) still start with `TODO` headers from the original scaffold, although the features behind them work.
- **Placeholder academic rules.** Credit-hour limits, the probation reduction, the required number of electives and the graduation-plan window in `server/src/constants/academicRules.js` are placeholders until the course staff confirm the real values.
- **Background workers need the server running.** Advising deadline reminders (hourly), swap-request expiry (every 15 minutes) and probation warnings (every 6 hours) only run while the backend is up. If the server is down past a deadline, that reminder is never sent.
- **Change streams need a replica set.** Student event notifications (#117) use MongoDB change streams, so they work on Atlas but not on a standalone local `mongod`. Events missed during a long outage are not replayed.
- **Payment gateway is sandbox only.** Stripe works in test mode only and needs a webhook (or Stripe CLI) to confirm payments. The "next university installment" option is not connected to any real billing system; its due date is a single `.env` value.
- **Google Calendar is the only calendar provider**, and it needs a Google OAuth client set up by hand.
- **Transcript and receipt PDFs are images.** They are drawn on a browser canvas, so their text cannot be selected or searched.
- **Email needs SMTP settings.** Without them, password reset returns a "not set up" error and probation warnings are only sent in-app.
- **Seeding wipes the database.** `npm run seed` deletes every collection in `MONGO_URI` before inserting the demo data.
- **Non-functional requirements** (performance, security hardening, accessibility audit) are graded in Sprint 3 and have not been fully worked on yet.

---

## Code Style

We follow the rules in [`docs/AGENTS.md`](docs/AGENTS.md) and the UI guide in [`docs/design.md`](docs/design.md).

**Naming conventions**

| What | Convention | Example |
|---|---|---|
| Server files | `camelCase` with a layer suffix | `user.service.js`, `user.controller.js`, `user.routes.js` |
| Mongoose models | `PascalCase` | `User.js`, `ExtraHoursRequest.js` |
| React components and pages | `PascalCase.jsx` | `WeekCalendar.jsx`, `CataloguePage.jsx` |
| React hooks | `useX.js` | `useInstantSearch.js` |
| Client API wrappers | `<resource>Api.js` | `notificationsApi.js` |
| Variables and functions | `camelCase` | `findCurrentTerm`, `sendSuccess` |
| Constants | `UPPER_SNAKE_CASE` | `STANDARD_TERM_CREDIT_HOURS` |
| Branches | `feature/<short-name>` | `feature/swap-history` |
| Commits | `<type>(<scope>): <what changed>` | `feat(schedule): assign a standard group` |

**Architecture rules**

- Server layering is `routes/ → controllers/ → services/ → models/`. Routes hold paths and middleware only. Controllers read the request, call a service and send the response. Services hold all business logic and database access and never touch `req` or `res`.
- On the client, components never call `fetch` directly. Calls live in `src/api/<resource>Api.js` and are used through hooks in `src/hooks/`.
- Every API response is `{ ok: true, data }` or `{ ok: false, error: { message, details? } }` with a proper HTTP status. Services throw typed errors (`BadRequestError`, `NotFoundError`, `ConflictError`, ...) and one central error handler formats them. There is no try/catch in controllers.
- Authentication uses a JWT in an `httpOnly` cookie, never `localStorage`. The user always comes from `req.user`, never from the request body.
- Every page handles loading, empty and error states. Colours, radii and fonts come from CSS variables in `client/src/index.css`; nothing is hardcoded.
- ES modules everywhere (`"type": "module"`), 2-space indentation, single quotes in most server code. The client is checked with ESLint (`npm run lint`, zero errors required).

---

## Screenshots

Taken from the app running locally with the seeded data.

**Login page**

![Login page](docs/screenshots/login.png)

**Student directory (Administrator / Coordinator)** – search, filters, workflow status and blocking step for every student

![Student directory](docs/screenshots/student-directory.png)

**My schedule (Normal Student)** – weekly calendar with print / PDF and CSV download

![Student weekly schedule](docs/screenshots/student-schedule.png)

**Create an academic term (Administrator)** – step-by-step form for year, season, dates and deadlines

![Create term](docs/screenshots/create-term.png)

**Course offerings (Administrator)** – search, publish/unpublish, edit, delete and the groups with remaining seats

![Course offerings](docs/screenshots/course-offerings.png)

More screenshots of the API being tested in Postman are in the [Tests](#tests) section.

---

## Tech/Framework used

**MERN stack**

- **MongoDB Atlas** – database (a replica set, needed for transactions and change streams)
- **Express 5** – REST API on Node.js
- **React 19** – frontend
- **Node.js** – server runtime (ES modules)

**Other libraries and services**

| Tool | Used for |
|---|---|
| [Mongoose 9](https://mongoosejs.com/) | MongoDB models, validation, transactions |
| [Vite 8](https://vite.dev/) | React dev server and build |
| [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) + [cookie-parser](https://github.com/expressjs/cookie-parser) | JWT session in an `httpOnly` cookie |
| [bcryptjs](https://github.com/dcodeIO/bcrypt.js) | password hashing |
| [Nodemailer](https://nodemailer.com/) | password-reset OTP and probation warning emails over SMTP |
| [Multer](https://github.com/expressjs/multer) | CSV upload for the course catalogue import |
| [cors](https://github.com/expressjs/cors), [dotenv](https://github.com/motdotla/dotenv) | CORS and environment settings |
| [Stripe Checkout](https://docs.stripe.com/payments/checkout) (sandbox, REST API) | third-party payment for extra hours |
| [Google Calendar API](https://developers.google.com/calendar) (OAuth 2.0) | syncing a processed schedule to the student's calendar |
| Node.js built-in test runner (`node --test`) + `node:assert` | server tests |
| [ESLint](https://eslint.org/) | client linting |
| [nodemon](https://nodemon.io/) | auto-restart in development |
| [Source Sans 3](https://fonts.google.com/specimen/Source+Sans+3) (Google Fonts) | UI font |
| Git + GitHub | version control, issues, pull requests |

---

## Features

Five roles use the system: **Normal Student**, **Advising Student**, **Advisor**, **Coordinator** and **Administrator**. There is no sign-up; accounts are created by the seed. Requirement numbers (`#N`) refer to [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md). More detail on each feature is in [`docs/FEATURE_GUIDE.md`](docs/FEATURE_GUIDE.md).

**Accounts and profile (all roles)**
- Log in with a GUC email and password, log out, and reset a forgotten password with a one-time code sent by email (#1–#3).
- View your own profile; students also see their academic details, advisor and schedule status (#4).
- In-app notifications with read/unread filters, mark one or all as read, and an unread badge (#5).

**Administrator**
- Activate or deactivate user accounts (#10).
- Create and update academic terms with registration and advising dates (#16–#17).
- Manage the course catalogue: create, view, update, delete, and bulk import from CSV (#18–#21, #128).
- Create, view, update, delete, publish and unpublish course offerings with lecture, tutorial and lab slots, and duplicate offerings from a previous term (#22–#27).

**Coordinator**
- Student directory with search, filters and student details (#6–#9).
- Add or remove advisors and assign or reassign an advisor to an advising student; the advisor is notified (#11–#14).
- Create and update standard schedule templates, and assign normal students to groups (#28–#30).
- Review and decide mandatory-course removal requests, extra-hours requests, exit-exam requests and graduation plans, each with search, filters and details (#65–#69, #84–#87, #109–#113).
- Extra-hours financial records: list, search, filter, view details, refund or cancel, and export to CSV (#98–#102, #127).
- Pending-work dashboard grouped by student type, request type and advisor (#122).
- Schedule activity history with filters, search and export (#123–#126).
- Trigger probation warning emails (#118).

**Advisor**
- Advising-student directory with search and filters (#50–#53).
- View academic history, transcripts and scheduling preferences (#54–#58).
- Build advising schedules: draft, mandatory courses, bachelor project, eligible courses, credit-hour summary, slot assignment, validation, mark Ready for Review, process and reopen (#59–#63, #70–#82).
- Request mandatory-course removals and extra credit hours, and withdraw an extra-hours request (#64, #83, #96).
- Review slot-change requests: compare alternatives and approve or reject (#43–#48).
- Create, update, delete, save and submit graduation plans, and request exit exams (#103–#108).
- Notifications on new advisees and slot-change requests, and advising deadline reminders (#119, #121).

**Normal Student**
- View weekly schedule, registered courses and course details; download or print it (#31–#33, #49).
- Whole-schedule group swaps: see eligible groups, submit, view open requests, complete a swap, view history and withdraw (#34–#39).

**Advising Student**
- View schedule, academic history and transcript (with PDF download), and submit scheduling preferences (#31–#33, #54–#57).
- Request a slot change, view my requests and withdraw a pending one (#40–#42).
- Wallet balance and history (#89).
- Extra hours: view the approved request, choose pay now or next installment, pay by wallet or Stripe sandbox, retry a failed payment, download a receipt or confirmation, and view payment history (#88, #90–#95, #97).
- View my accepted graduation plan and exit-exam status (#114–#115).
- Probation warning email after two consecutive probation semesters (#118).

**Schedule Copilot (Sprint 3 extra feature, AI)**

Advisors build advising schedules by hand, one course and group at a time. Schedule Copilot builds the whole schedule for them: it searches every valid combination of the student's mandatory, kept and eligible courses and their lecture, tutorial and lab groups, and returns up to three complete options that respect seats, clashes, prerequisites and the credit-hour allowance, ranked by the student's own preferences. The rule of the feature is **code decides, AI explains**: a deterministic engine makes and checks every option, and a free LLM (Groq, Gemini or OpenRouter, with automatic fallback) only reads free text and explains the trade-offs. Every AI output is validated on the server, and the feature keeps working when no AI is available.
- *Advising Student:* the preferences page is one view with two parts, each with one job. **My preferences** is the ranked list Copilot and the advisor use; besides *Add preference*, **Describe in words** lets the student write their needs (for example "I work on Tuesday mornings, Thursdays off please") and get suggested list items, each with the words it came from, to review and add. That text is only used for suggestions and is not saved. **Anything else for your advisor?** is the optional saved note for what the list can't express.
- *Advisor and Coordinator:* in the schedule builder's **Copilot** panel, review the ranked preferences and the extra constraints Copilot reads from the student's note on its own when the panel opens (a reading is reused until the note changes, and wishes already ranked are not added twice), switch any of them off, and generate options. Each option shows credit hours, days on campus, day span, weekly gaps, which preferences it meets or misses, its courses and groups, a timetable preview and an AI summary. **Apply** replaces the draft's courses and groups in one transaction that releases and claims seats atomically, after re-checking the draft. When no valid schedule exists, Copilot says exactly why (for example the mandatory courses exceed the allowance) and what to do next.
- *Coordinator:* **Copilot activity** lists every run this term with its outcome and share of preferences met, and shows for each run its constraints, options, AI summary and what changed in the schedule after an option was applied.

**Both student types**
- Connect Google Calendar with OAuth and sync the processed schedule (#116).
- Notifications about swaps, schedule review and processing, slot changes, extra hours, payments, refunds, graduation plans and exit exams (#117).

---

## Code Examples

All snippets are taken from the codebase.

**1. Role-based access middleware** (`server/src/middleware/auth.js`)

```js
// Reads the session cookie and sets req.user = { id, role, email, fullName }.
// Never trust a user id or role from the request body; use req.user instead.
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw new UnauthorizedError();

  const { sub } = verifySessionToken(token);
  const user = await findActiveUser(sub);
  req.user = { id: String(user._id), role: user.role, email: user.email, fullName: user.fullName };
  next();
}

// Use after requireAuth: requireRole('admin', 'coordinator').
export function requireRole(...roles) {
  const unknown = roles.filter((role) => !ROLES.includes(role));
  if (unknown.length) throw new Error(`requireRole: unknown role(s): ${unknown.join(', ')}`);

  return (req, res, next) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) throw new ForbiddenError();
    next();
  };
}
```

**2. Central error handler** (`server/src/middleware/errorHandler.js`, shortened)

```js
function toHttpError(err) {
  if (err instanceof AppError) {
    return { status: err.statusCode, message: err.message, details: err.details };
  }
  // A value could not be cast to its schema type, e.g. a malformed ObjectId in the URL
  if (err.name === 'CastError') {
    return { status: 400, message: `Invalid value for "${err.path}".` };
  }
  // Unique index violation
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? err.keyValue ?? {})[0] ?? 'value';
    return { status: 409, message: `A record with this ${field} already exists.` };
  }
  if (err.name === 'TokenExpiredError') {
    return { status: 401, message: 'Your session has expired. Please log in again.' };
  }
  return { status: 500, message: 'Something went wrong on our side. Please try again.' };
}

// Express only treats a function with four parameters as an error handler.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const { status, message, details } = toHttpError(err);
  if (status >= 500) console.error(err);
  res.status(status).json({ ok: false, error: { message, ...(details && { details }) } });
}
```

**3. Server-side search where every typed word must match** (`server/src/utils/search.js`)

```js
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One case-insensitive pattern per word of the query.
export function searchPatterns(text = '') {
  return text.trim().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS).map((word) => new RegExp(escapeRegex(word), 'i'));
}

// `conditionFor(pattern)` returns the Mongo condition for one word (usually an `$or` over fields);
// every word must match, so the conditions are combined with `$and`. No query → null.
export async function matchEveryWord(text, conditionFor) {
  const patterns = searchPatterns(text);
  if (!patterns.length) return null;
  return { $and: await Promise.all(patterns.map(conditionFor)) };
}
```

**4. Route → controller → service layering** (`term` feature)

```js
// routes/term.routes.js
router.post('/', requireAuth, requireRole('admin'), termController.createTerm);

// controllers/term.controller.js
export async function createTerm(req, res) {
  sendSuccess(res, await termService.createTerm(req.body, req.user), 201);
}

// utils/response.js
export function sendSuccess(res, data, status = 200) {
  res.status(status).json({ ok: true, data });
}
```

**5. Deriving a financial record's status** (`server/src/services/extraHoursFinance.service.js`)

```js
export function deriveFinancialStatus(recordType, record, reversal) {
  if (recordType === 'payment') return reversal ? 'refunded' : record.status;
  return reversal || record.status === 'cancelled' ? 'cancelled' : record.status;
}
```

**6. Instant search hook on the client** (`client/src/hooks/useInstantSearch.js`)

```js
// Filters an already-loaded list on every keystroke. `getFields(item)` returns the text(s) to
// search and must be a stable function (define it outside the component).
export function useInstantSearch(items, getFields) {
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => (query.trim() ? items.filter((item) => matchesSearch(query, getFields(item))) : items),
    [items, query, getFields],
  );
  return { query, setQuery, results, searching: query.trim() !== '' };
}
```

**7. Promise-based confirm dialog instead of `window.confirm`** (`client/src/hooks/useConfirm.js`)

```js
//   const { confirm, dialogProps } = useConfirm();
//   if (!(await confirm({ title, message, confirmLabel, destructive }))) return;
export function useConfirm() {
  const [options, setOptions] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((next) => new Promise((resolve) => {
    resolver.current = resolve;
    setOptions(next);
  }), []);

  const onResult = useCallback((result) => {
    resolver.current?.(result);
    resolver.current = null;
    setOptions(null);
  }, []);

  return { confirm, dialogProps: { options, onResult } };
}
```

---

## Installation

### What you need

- [Node.js](https://nodejs.org/) 22.12+ or 20.19+ (includes npm; Vite 8 needs one of these)
- [Git](https://git-scm.com/)
- A [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (or any MongoDB replica set). Ask a teammate for the shared `MONGO_URI`.
- Optional, only for those features: an SMTP account (email), a Stripe test account (card payments) and a Google Cloud OAuth client (calendar sync).

### 1. Clone

```bash
git clone https://github.com/Advanced-Computer-Lab-2026/Fantastic-9.5.git
cd Fantastic-9.5
```

### 2. Backend

```bash
cd server
npm install
```

Create `server/.env` (next to `package.json`). It is never committed.

```
PORT=4000
MONGO_URI=your_mongodb_connection_string
CLIENT_URL=http://localhost:5173
JWT_SECRET=any_long_random_string
SERVER_URL=http://localhost:4000

# Outgoing email (password-reset OTPs and probation warnings), sent over SMTP
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your_smtp_username
SMTP_PASS=your_smtp_password
MAIL_FROM="GUC Advising <no-reply@example.com>"

# Optional Stripe sandbox checkout for extra hours (#91)
STRIPE_TEST_SECRET_KEY=sk_test_your_sandbox_key
STRIPE_TEST_WEBHOOK_SECRET=whsec_your_sandbox_endpoint_secret

# Next university installment due date for extra hours (#92), in Cairo
UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE=YYYY-MM-DD

# Google Calendar OAuth (#116)
GOOGLE_CALENDAR_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CALENDAR_CLIENT_SECRET=your_google_oauth_client_secret
CALENDAR_OAUTH_REDIRECT_URI=http://localhost:4000/api/calendar/oauth/google/callback

# Schedule Copilot AI (free tiers; set at least one key). Providers are tried in this order.
LLM_PROVIDER_ORDER=groq,gemini,openrouter
GROQ_API_KEY=your_free_groq_key
GROQ_MODEL=openai/gpt-oss-20b
GEMINI_API_KEY=your_free_gemini_key
GEMINI_MODEL=gemini-2.5-flash
OPENROUTER_API_KEY=your_free_openrouter_key
OPENROUTER_MODEL=openrouter/free
LLM_TIMEOUT_MS=15000

# Office hours demo accounts (#98), only for npm run seed:office-hours; 12+ characters
OFFICE_HOURS_DEMO_PASSWORD=choose_a_demo_password
```

Notes:

- `SMTP_PORT` defaults to 587; port 465 uses implicit TLS (override with `SMTP_SECURE=true|false`). A Mailtrap sandbox or a Gmail app password works for development.
- Schedule Copilot needs no paid service. Create free keys at [console.groq.com](https://console.groq.com/keys), [aistudio.google.com](https://aistudio.google.com/apikey) or [openrouter.ai](https://openrouter.ai/keys) (no card needed), then run `npm run check:llm` in `server/` to test each configured provider. Without any key, Copilot still generates and applies options; only the note reading, the student assistant and the AI summaries are unavailable.
- For Stripe, send `checkout.session.completed` and `checkout.session.expired` events to `POST /api/extra-hours/stripe/webhook`, locally with [Stripe CLI](https://docs.stripe.com/stripe-cli). Never use a live key. Without both Stripe secrets, wallet payment still works.

### 3. Seed the database (one command)

```bash
npm run seed
```

This **wipes** the database in `MONGO_URI` and asks you to type its name to confirm (`npm run seed -- --force` skips the prompt). It creates every account, the curriculum, terms, offerings, schedules and about 50 ready-made `test.*` accounts, each left in one specific state for a demo. Every password is `Password123!`. [CREDENTIALS.md](CREDENTIALS.md) lists every login. Run it again to reset after a demo.

**Schedule Copilot demo data (optional, add-only).** `npm run seed:copilot-demo` shows what it would create; `npm run seed:copilot-demo -- --yes` creates three advising students assigned to Amr Talaat: **Layla Mansour** (`copilotdemo.layla@student.guc.edu.eg`, ranked preferences and a note; Copilot builds three options), **Nour Adel** (`copilotdemo.nour@student.guc.edu.eg`, on probation; Copilot explains why no schedule fits) and **Karim Fawzy** (`copilotdemo.karim@student.guc.edu.eg`, no preferences yet, to try "Describe in words" from an empty list). `-- --remove` deletes them and gives back their seats. Nothing else is touched.

### 4. Start the server

```bash
npm run dev        # http://localhost:4000
```

### 5. Frontend (new terminal)

```bash
cd client
npm install
npm run dev        # http://localhost:5173
```

### Test accounts

| Role | Email |
|---|---|
| Administrator | `admin@guc.edu.eg` |
| Coordinator | `mona.saleh@guc.edu.eg` |
| Advisor | `amr.talaat@guc.edu.eg` |
| Normal Student | `malak.ashraf@student.guc.edu.eg` |
| Advising Student | `omar.khaled@student.guc.edu.eg` |

Password for all: `Password123!`. The full list with each account's state is in [CREDENTIALS.md](CREDENTIALS.md).

---

## API References

Base URL: `http://localhost:4000/api`. All routes except login, password reset and the Stripe webhook need the session cookie set by login. Responses are `{ ok: true, data }` or `{ ok: false, error: { message, details? } }`.

### Auth

| Method | Route | Who | Description |
|---|---|---|---|
| POST | `/auth/login` | public | Log in with `{ email, password }`; sets the `httpOnly` session cookie |
| POST | `/auth/logout` | signed in | Clear the session cookie |
| POST | `/auth/forgot-password` | public | Email a one-time password to `{ email }` |
| POST | `/auth/reset-password` | public | Reset the password with the OTP |
| GET | `/auth/me` | signed in | Current session user |

### Users and students

| Method | Route | Who | Description |
|---|---|---|---|
| GET | `/users/me` | signed in | Own profile for any role |
| GET | `/students` | admin, coordinator, advisor | Student directory with search and filters |
| PATCH | `/students/:userId/advisor` | coordinator | Assign or reassign an advisor `{ advisorId, expectedAdvisorId }` |
| GET | `/students/:userId/academic-history` | advising student (own), advisor, coordinator | Completed, current and remaining courses |
| GET | `/students/:userId/transcript?academicYear=2025%2F2026` | same as above | Transcript for one attended year |
| POST | `/students/probation-warnings` | coordinator, admin | Run the probation warning evaluation |

### Catalogue, terms and offerings

| Method | Route | Who | Description |
|---|---|---|---|
| GET / POST | `/terms`, PUT `/terms/:termId` | admin | List, create and update academic terms |
| GET / POST | `/courses` | admin | List or create catalogue courses |
| PUT / DELETE | `/courses/:courseId` | admin | Update or delete a course |
| POST | `/courses/import` | admin | Bulk import courses from a CSV file (`file` field) |
| POST | `/offerings` | admin | Create a course offering with its slots |

### Schedules and swaps

| Method | Route | Who | Description |
|---|---|---|---|
| GET | `/schedules/me` | student | Own weekly schedule |
| GET | `/schedules/students/:studentId` | advisor, coordinator, admin | A student's schedule |
| GET / POST / DELETE | `/schedules/me/swap-request` | normal student | View, submit `{ groupNumbers }` or withdraw own swap request |
| GET | `/schedules/me/swap-requests` | normal student | Open swap requests I can complete (anonymous) |
| POST | `/schedules/me/swap-requests/:requestId/complete` | normal student | Complete a swap atomically |
| GET | `/schedules/me/swap-request-history` | normal student | Own swap request history |
| POST | `/students/advising/:userId/schedule-draft/process` | advisor, coordinator | Process an advising schedule `{ expectedVersion }` |

### Requests

| Method | Route | Who | Description |
|---|---|---|---|
| GET | `/slot-change-requests?search=…` | advisor, coordinator | Search and filter slot-change requests |
| GET | `/slot-change-requests/me` | advising student | Own slot-change requests |
| PATCH | `/slot-change-requests/me/:requestId/withdraw` | advising student | Withdraw a pending request |
| GET | `/mandatory-course-removals` | coordinator | Removal requests with search, advisor, status and date filters |

### Extra hours and wallet

| Method | Route | Who | Description |
|---|---|---|---|
| GET | `/wallet/me` | student | Wallet balance and transactions |
| GET | `/extra-hours/me` | advising student | Own approved requests and costs |
| PUT | `/extra-hours/:requestId/settlement-choice` | advising student | Choose `payNow` or `deferred` |
| POST | `/extra-hours/:requestId/payment` | advising student | Pay by wallet or start a Stripe checkout `{ method, expectedVersion }` |
| GET | `/extra-hours/:requestId/document` | advising student | Receipt or deferred-payment confirmation |
| GET | `/extra-hours/finance/records/:recordType/:recordId` | coordinator, admin | One financial record's details |
| POST | `/extra-hours/stripe/webhook` | Stripe | Signed webhook for checkout events |

### Graduation plans and exit exams

| Method | Route | Who | Description |
|---|---|---|---|
| GET | `/graduation-plans/students/:studentId/options` | advisor | Remaining courses, terms and the advisor's draft |
| POST | `/graduation-plans` | advisor | Save a draft plan `{ student, terms }` |
| PUT / DELETE | `/graduation-plans/:planId` | advisor (creator) | Update or delete a draft |
| POST | `/graduation-plans/:planId/submit` | advisor (creator) | Submit a complete plan |
| GET | `/graduation-plans/submitted` | advisor, coordinator | Submitted plans and their status |
| GET | `/graduation-plans/mine` | advising student | My accepted plan |
| POST | `/exit-exam-requests` | advisor | Request an exit exam |

### Notifications, calendar and dashboards

| Method | Route | Who | Description |
|---|---|---|---|
| GET | `/notifications?page=1&status=all` | signed in | Own inbox, 20 per page |
| GET | `/notifications/unread-count` | signed in | Unread badge count |
| PATCH | `/notifications/:notificationId/read` | signed in | Mark one as read |
| PATCH | `/notifications/read-all` | signed in | Mark all as read |
| GET | `/calendar/oauth/:provider` | student | Start Google Calendar OAuth |
| POST | `/calendar/sync` | student | Sync the processed schedule to the calendar |
| GET | `/pending-work` | coordinator | Pending-work dashboard |
| GET | `/schedule-activity`, `/schedule-activity/export` | coordinator, admin | Schedule activity history and CSV export |

### Schedule Copilot

| Method | Route | Who | Description |
|---|---|---|---|
| POST | `/preferences/me/interpret` | advising student | AI-suggested preferences from `{ text }`; saves nothing |
| GET | `/copilot/students/:studentId/context` | advisor, coordinator | Constraints, note, draft version and the latest run |
| POST | `/copilot/students/:studentId/note-constraints` | advisor, coordinator | AI reads the student's note into constraints (called by the panel when it opens; cached until the note changes) |
| POST | `/copilot/students/:studentId/runs` | advisor, coordinator | Generate up to three validated options `{ expectedVersion, keepExistingCourses, constraints }` |
| GET | `/copilot/runs/:runId` | advisor, coordinator | One run |
| POST | `/copilot/runs/:runId/apply` | advisor, coordinator | Apply `{ optionId, expectedVersion }` to the draft in one transaction |
| GET | `/copilot-activity?search=&outcome=&page=` | coordinator | Runs this term with summary |
| GET | `/copilot-activity/:runId` | coordinator | Run details and changes since applying |

---

## Tests

The server is tested with the **Node.js built-in test runner** (`node:test`) and `node:assert`. The tests replace Mongoose models, email and Stripe with isolated mocks, so they never write to the shared database or send real emails or payments. There are 62 test files in `server/tests/` and `server/test/`.

Run them all from `server/`:

```bash
cd server
node --test tests/*.test.js test/*.test.js
```

Result on `main` (28 Nov 2026):

```
# tests 962
# pass 962
# fail 0
```

Run one file, for example: `node --test tests/swapRequest.test.js`. Client checks: `cd client && npm run lint && npm run build`.

### API tests in Postman

We also tested the API by hand in Postman against the seeded database. The session cookie from the login request is reused by the next requests.

**1. `POST /api/auth/login` as the Administrator → 200, sets the session cookie**

![Login as admin](docs/screenshots/postman/01-login-admin.png)

**2. `GET /api/notifications/unread-count` → 200 with the unread count**

![Unread count](docs/screenshots/postman/02-unread-count.png)

**3. `GET /api/students` as the Administrator → 200 with the student directory**

![List students](docs/screenshots/postman/03-list-students.png)

**4. `GET /api/graduation-plans/submitted` as the Administrator → 403, only Advisors and Coordinators may see plans**

![Submitted plans forbidden](docs/screenshots/postman/04-submitted-plans-forbidden.png)

**5. `POST /api/auth/login` as an Advisor → 200 with the advisor profile**

![Login as advisor](docs/screenshots/postman/05-login-advisor.png)

**6. `GET /api/graduation-plans/submitted` as the Advisor → 200 with their submitted plans**

![Submitted plans as advisor](docs/screenshots/postman/06-submitted-plans-advisor.png)

### Examples of what is tested

| # | Test file | Test case |
|---|---|---|
| 1 | `tests/loginEmailDomain.test.js` | Login refuses a non-GUC email with a specific message before any database read |
| 2 | `test/profile.test.js` | Students cannot use the directory endpoint to read another student |
| 3 | `tests/swapRequest.test.js` | Rejects empty, non-integer, duplicate and ineligible group selections in a swap request |
| 4 | `tests/extraHoursPayment.test.js` | Low wallet balance and a failed schedule write leave all records unchanged |
| 5 | `tests/graduationPlanSubmit.test.js` | The creator submits a complete draft and it becomes read-only; a stale version returns 409 |
| 6 | `tests/courseImport.test.js` | A CSV with circular prerequisite dependencies is rejected |
| 7 | `tests/wallet.test.js` | Wallet history pages stay stable when a newer transaction arrives |
| 8 | `tests/requestSearch.test.js` | The search helper splits a query into case-insensitive words with regex characters escaped |

Example (`server/tests/loginEmailDomain.test.js`, shortened):

```js
test('Requirement 1 and 2: only GUC email addresses are accepted (isolated mocks)', async (t) => {
  await t.test('login refuses a non-GUC email with a specific message before any database read', async (t) => {
    // the User model is mocked; the test fails if it is ever queried
    // expects a 400 with a message asking for a GUC email
  });
  await t.test('password reset refuses a non-GUC email with the same message', async (t) => { /* ... */ });
  await t.test('staff and student GUC emails still reach the account lookup', async (t) => { /* ... */ });
});
```

---

## How to Use

1. Seed the database and start the server and client (see [Installation](#installation)).
2. Open `http://localhost:5173` and log in with one of the [test accounts](#test-accounts).
3. Use the side navigation. Students land on their profile and schedule; staff land on **Action items**, which lists only what is waiting on them.
4. For a specific demo state (an open swap, an unpaid extra-hours request, a pending exit exam, ...), log in with the matching `test.*` account from [CREDENTIALS.md](CREDENTIALS.md). Run `npm run seed` again to reset.

Step-by-step instructions and test commands for each feature are in [`docs/FEATURE_GUIDE.md`](docs/FEATURE_GUIDE.md).

---

## Contribute

The project still has open work and known issues (see [Build Status](#build-status)), and contributions are welcome.

1. Check the [open issues](https://github.com/Advanced-Computer-Lab-2026/Fantastic-9.5/issues), or open a new one describing the bug or idea.
2. Read [`docs/AGENTS.md`](docs/AGENTS.md) (architecture and naming rules), [`docs/design.md`](docs/design.md) (UI rules) and the requirement in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).
3. Create a branch from `development` named `feature/<short-name>`.
4. Keep the layering rules, add or update tests in `server/tests/`, and run the server tests and `npm run lint` in `client/` before pushing.
5. Use commit messages like `fix(wallet): keep page order stable`.
6. Open a pull request into `development` (never into `main`), describe what changed and how you tested it, and ask a teammate to review.

Useful areas to help with: client tests, a shared Postman collection, a CI workflow, deployment, and the known issues listed under [Build Status](#build-status).

---

## Credits

**Official documentation we relied on**

- [React documentation](https://react.dev/)
- [Vite guide](https://vite.dev/guide/)
- [Express 5 documentation](https://expressjs.com/)
- [Mongoose documentation](https://mongoosejs.com/docs/) (models, populate, transactions)
- [MongoDB manual](https://www.mongodb.com/docs/manual/) (transactions, change streams, indexes)
- [Node.js test runner](https://nodejs.org/api/test.html)
- [Stripe Checkout](https://docs.stripe.com/payments/checkout), [webhooks](https://docs.stripe.com/webhooks), [Stripe CLI](https://docs.stripe.com/stripe-cli) and [test cards](https://docs.stripe.com/testing)
- [Google Calendar API](https://developers.google.com/calendar/api/guides/overview) and [Google OAuth 2.0 for web servers](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Nodemailer](https://nodemailer.com/)
- [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) and [MDN: HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies)
- [MDN Web Docs](https://developer.mozilla.org/) (Canvas API used for the PDF exports, Fetch API)
- The ACL course README template and course materials

**Team** – Fantastic-9.5 (Advanced Computer Lab, Winter 2026). See the [contributors page](https://github.com/Advanced-Computer-Lab-2026/Fantastic-9.5/graphs/contributors).

---

## License

This project is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0).

The project uses [Stripe](https://stripe.com/) for extra-hours payments, so, following the course guidance for projects that use Stripe, it is released under Apache 2.0. The [Stripe CLI](https://github.com/stripe/stripe-cli) used to forward webhooks during local testing is itself licensed under Apache 2.0.

Third-party packages keep their own licenses:

| Package | License |
|---|---|
| React, React DOM, Vite, Express, Mongoose, jsonwebtoken, cookie-parser, cors, Multer, ESLint, nodemon | MIT |
| Nodemailer | MIT-0 |
| bcryptjs | BSD-3-Clause |
| dotenv | BSD-2-Clause |
| Source Sans 3 font | SIL Open Font License 1.1 |

Use of the Stripe and Google Calendar APIs is also subject to their own terms of service.

## Bachelor project selection and allocation

See [the allocation guide](docs/BACHELOR_PROJECT_ALLOCATION.md) for roles, eligibility, API routes, and the isolated demo.

## Office hours booking

See [the office hours guide](docs/OFFICE_HOURS.md) for publishing, blocking and booking office hours and its demo.

## Campus free rooms

Open **Campus → Free rooms** with any signed-in role. The finder uses the teaching
term's published offerings for the selected Cairo date. Room availability reflects
scheduled classes, and building access, labs and ad hoc events can affect physical
availability.

1. Under **Find free rooms**, search by room name or building, choose a weekday,
   start and end period, and optionally a building or teaching date. Every listed room
   is free for every selected period and shows how long its free streak lasts. Toggle
   **Include busy** to view scheduled rooms and their next openings, or click **Now** to
   snap back to the current Cairo date and active/upcoming period.
2. Select any room (or open `#freeRooms/<room>` directly) to view its weekly
   availability matrix (`P1`–`P8` with exact times and after-hours markers for `P6`–`P8`)
   with the selected weekday and periods highlighted. Use **Back to free rooms** to return
   with your finder filters intact and try a period marked **Busy** for that room.
3. Under **Check room schedule**, the weekly timetable appears directly under the room
   selector (`C3.201` by default); use the searchable dropdown to switch rooms or click
   **Print schedule**. Inspect Saturday through Thursday, periods 1–8. Periods 6–8 are
   after hours.

The authenticated endpoint is `GET /api/free-rooms?date=YYYY-MM-DD`. The Cairo date
identifies the teaching period and returns term metadata alongside room occupancy.
Rooms and occupancy come from this application's offerings. The two workflows follow the
[GUC Free Rooms reference](https://guc-free-rooms.vercel.app/).
