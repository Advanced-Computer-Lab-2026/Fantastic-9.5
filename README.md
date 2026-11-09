# Fantastic-9.5

MERN stack project (MongoDB, Express, React, Node).

## Project structure

```
Fantastic-9.5/
├── client/          # React + Vite frontend
│   └── src/
├── server/          # Express + MongoDB backend
│   └── src/
│       ├── config/  # DB connection
│       ├── app.js
│       └── server.js
└── README.md
```

## Setup

### 1. Backend

```bash
cd server
npm install
```

Create a `.env` file in `server/` (same level as `package.json`):

```
PORT=4000
MONGO_URI=your_mongodb_connection_string
CLIENT_URL=http://localhost:5173
JWT_SECRET=any_long_random_string
```

Ask a teammate for the real `MONGO_URI` value — it's not committed to the repo.

Start the server:

```bash
npm run dev
```

### 2. Frontend

```bash
cd client
npm install
npm run dev
```

The app will run at `http://localhost:5173`, and the API at `http://localhost:4000`.

## Test accounts

The shared database is seeded with dummy accounts. Every password is `Password123!`.

| Role | Name | Email | Notes |
|---|---|---|---|
| Administrator | Tamer Abdelaziz | `admin@guc.edu.eg` |  |
| Coordinator | Mona Saleh | `mona.saleh@guc.edu.eg` |  |
| Advisor | Amr Talaat | `amr.talaat@guc.edu.eg` |  |
| Advisor | Rana Mansour | `rana.mansour@guc.edu.eg` |  |
| Advisor | Hossam Gad | `hossam.gad@guc.edu.eg` |  |
| Advisor | Dina Fouad | `dina.fouad@guc.edu.eg` |  |
| Advisor | Sherif Nabil | `sherif.nabil@guc.edu.eg` | no current advisees; previous advisor of Mostafa Wael |
| Normal Student | Ali Hamdy | `ali.hamdy@student.guc.edu.eg` | CS semester 1, group 1 |
| Normal Student | Farida Nasser | `farida.nasser@student.guc.edu.eg` | CS semester 1, group 2 |
| Normal Student | Ziad Sherif | `ziad.sherif@student.guc.edu.eg` | DMET semester 1, group 1 |
| Normal Student | Malak Ashraf | `malak.ashraf@student.guc.edu.eg` | CS semester 3, group 1 |
| Normal Student | Seif Ramadan | `seif.ramadan@student.guc.edu.eg` | DMET semester 3, group 2 |
| Normal Student | Jana Wagdy | `jana.wagdy@student.guc.edu.eg` | CS semester 5, group 1 |
| Normal Student | Hassan Magdy | `hassan.magdy@student.guc.edu.eg` | DMET semester 5, group 1 |
| Normal Student | Rawan Emad | `rawan.emad@student.guc.edu.eg` | CS semester 7, group 2 |
| Normal Student | Tarek Samir | `tarek.samir@student.guc.edu.eg` | DMET semester 7, group 1 |
| Normal Student | Nada Yasser | `nada.yasser@student.guc.edu.eg` | CS semester 9, group 1, deactivated (cannot log in) |
| Advising Student | Omar Khaled | `omar.khaled@student.guc.edu.eg` | CS semester 5, probation, advisor Amr Talaat, processed schedule |
| Advising Student | Mariam Hassan | `mariam.hassan@student.guc.edu.eg` | DMET semester 7, advisor Amr Talaat, ready for review |
| Advising Student | Youssef Adel | `youssef.adel@student.guc.edu.eg` | CS semester 3, probation, advisor Rana Mansour, draft schedule |
| Advising Student | Nour Samy | `nour.samy@student.guc.edu.eg` | CS semester 3, advisor Rana Mansour, no schedule |
| Advising Student | Salma Tarek | `salma.tarek@student.guc.edu.eg` | DMET semester 9, probation, advisor Hossam Gad, processed schedule |
| Advising Student | Karim Mostafa | `karim.mostafa@student.guc.edu.eg` | DMET semester 5, advisor Hossam Gad, draft schedule |
| Advising Student | Hana Ibrahim | `hana.ibrahim@student.guc.edu.eg` | CS semester 1, advisor Dina Fouad, ready for review |
| Advising Student | Ahmed Fathy | `ahmed.fathy@student.guc.edu.eg` | CS semester 7, no advisor, no schedule |
| Advising Student | Laila Mahmoud | `laila.mahmoud@student.guc.edu.eg` | DMET semester 3, probation, no advisor, no schedule, inactive enrollment |
| Advising Student | Mostafa Wael | `mostafa.wael@student.guc.edu.eg` | CS semester 9, advisor Dina Fouad, previous advisor Sherif Nabil, processed schedule |

## Personal profile (requirement #4)

After signing in, choose **My profile** in the floating navigation. Every role can view their own name, GUC email and role; students also see their academic details, assigned advisor when applicable, and derived schedule status. Use **Back to dashboard** to return.

`GET /api/users/me` requires the session cookie and always uses the authenticated user. It accepts no target user ID. Schedule contents and password hashes are excluded. Term selection matches the student directory: current term, then nearest upcoming term, then latest past term.

Run isolated profile API tests without connecting to the database:

```bash
cd server
npm run test:profile
```

## In-app notifications (requirement #5)

Choose **Notifications** in the floating navigation after signing in. The inbox displays your updates newest first, with 20 notifications per page, read/unread labels, and a **Mark as read** action. **Refresh** checks for updates; **Back to dashboard** returns to the existing screen.

- `GET /api/notifications?page=1&status=all` returns `{ ok: true, data: { notifications, pagination, unreadCount } }`.
- `PATCH /api/notifications/:notificationId/read` returns `{ ok: true, data: { notification } }`.
- Both endpoints use the session user as recipient. Repeated read actions preserve the original read timestamp. Missing and foreign notifications return the same 404 response.
- Notification generation belongs to the features that produce the updates. This feature does not send emails or create sample notifications in the shared database.

Run isolated API tests:

```bash
cd server
npm run test:notifications
```

Notification read-status filters accept `all` (default), `unread`, or `read`. Filtering happens before pagination; changing the filter starts at page 1. Marking a notification read refreshes the selected view and adjusts an empty final page.

The Notifications navigation link shows the current user's unread count (`GET /api/notifications/unread-count`). It refreshes on navigation/mount, inbox reload, successful read actions and window focus. A zero or unavailable count has no badge; counts above 99 display as `99+` with the exact count available to assistive technology. This is not a real-time push subscription.

**Mark all as read** uses `PATCH /api/notifications/read-all` and returns `{ ok: true, data: { markedCount } }`. It affects all unread notifications in the session user's inbox, regardless of the selected filter or page. A transaction preserves already-read timestamps and leaves other recipients untouched. The inbox and badge refresh after success; an empty inbox disables the action.

## Advisor membership (requirements #11–#12)

Coordinators can choose **Manage advisors** on the dashboard. Enter an existing advisor’s `@guc.edu.eg` email to display their name, account status and advising membership, then choose **Add advisor** or **Remove advisor**. Removed advisors can be added again. Deactivated accounts must be activated by an administrator before they can be added.

- `GET /api/advisors/lookup?email=…` looks up the advisor.
- `POST /api/advisors` adds or restores membership with `{ "email": "advisor@guc.edu.eg" }`.
- `PATCH /api/advisors/remove` removes membership with the same body.
- All endpoints require an active coordinator session and return `{ ok: true, data: { advisor } }`. Repeated or conflicting membership changes return 409 and require a fresh lookup.
- Removal preserves the user account, current student assignments, schedules and historical records. It does not deactivate the account or reassign students. Membership emails and student reassignment are described below.

The advisor tests run under `cd server` → `npm test`; they use isolated database mocks and never connect to the shared database.

## Advisor emails and assignments (requirements #13–#15)

- **#13:** Adding, restoring or removing an advisor creates an in-app notification for that advisor (their notifications page). No real email is sent: the notification also appears as an email in the dev `#mailbox`. Membership responses include `data.notification` (`status`, `event`, `changedAt`); a notification failure never undoes the membership change.
- **#14:** In the coordinator’s student directory, open an **Advising** student and use **Assign an advisor**. `GET /api/advisors` lists only active advisor accounts with current advising membership. `PATCH /api/students/:userId/advisor` accepts `{ advisorId, expectedAdvisorId }`, using `null` for an unassigned student. The precondition detects stale edits. Reassignment updates the current advisor, closes the old open history record and creates a new record in one MongoDB transaction. Schedules and other student records are not changed. The shared Atlas deployment supports these transactions.
- **#15:** An advising student can choose **My advisor** on their dashboard or **My profile** in the navigation to see their assigned advisor’s full name and GUC email. This reuses `GET /api/users/me`, which always reads the session owner. An unassigned student sees **No advisor assigned yet**. Removing advising membership keeps current student assignments visible until the coordinator reassigns them.

`npm test` in `server/` covers email delivery with a mocked provider, assignment concurrency and rollback, and the student’s own-advisor view. Tests never send real emails or write to the shared database.

## Graduation plans (requirements #103–#107)

Advisors open an advising student in the student directory, choose the **Planning** tab and then **Open graduation plan**. Pick an upcoming Winter, Spring or Summer term for every remaining course and choose the required number of electives; the summary shows each term's credit hours against the student's limit. **Save draft** stores it as the Advisor's private draft, even if it is unfinished: the saved plan lists what is still missing (unassigned courses, electives, prerequisites not planned yet). Wrong placements such as an unoffered season, a prerequisite in the same or a later term, or a term over its credit limit are never saved. Drafts are visible only to the Advisor who created them, not to the Coordinator, the student or other Advisors. When the draft lists nothing left to do, choose **Submit plan** and confirm: the plan becomes read-only while it awaits the Coordinator's decision. A failed course with an approved exit exam is the only course that may stay unassigned. Reopen the page and choose **Edit plan** to change the draft, then **Save changes** (or **Cancel editing**), or choose **Delete draft** and confirm to remove it and start over. Submitted plans cannot be edited or deleted. **Back to student directory** returns.

- `GET /api/graduation-plans/students/:studentId/options`, `POST /api/graduation-plans` with `{ student, terms: [{ academicYear, season, courses }] }` `PUT /api/graduation-plans/:planId` with `{ terms, expectedVersion }` `DELETE /api/graduation-plans/:planId?expectedVersion=N` and `POST /api/graduation-plans/:planId/submit` with `{ expectedVersion }`. Updates re-check every rule; updates and deletes are allowed only for the Advisor who created the plan while it is a draft, and reject a stale `expectedVersion` with 409. All require an active Advisor who is still in the advising system.
- The server checks offering seasons, prerequisite order (passed, in progress or planned in an earlier term), per-term credit-hour limits, that every remaining core/huma course is placed and that exactly the missing electives are planned. All broken rules are returned together in `error.details`. A failed course with an approved exit exam may be left out.
- Limits and counts live in `server/src/constants/academicRules.js` (`STANDARD_TERM_CREDIT_HOURS`, `PROBATION_CREDIT_HOUR_REDUCTION`, `GRADUATION_ELECTIVES_REQUIRED`, `GRADUATION_PLAN_MAX_TERMS`). The current values are placeholders until the course staff confirm them.

`npm test` in `server/` covers these rules with isolated database mocks.

## Exit-exam requests (requirement #108)

On the graduation plan page, the **Exit exam** section lets an Advisor request an exit exam when the student has exactly one remaining failed course (a failed elective does not count). Choose why the course cannot be placed in an upcoming Winter, Spring or Summer term (not offered, no valid placement remains, or other), explain it, and choose **Request exit exam**. The request is pending until the Coordinator decides; earlier requests are listed with their status. A pending or approved request for the same course blocks another.

- `GET /api/exit-exam-requests/students/:studentId` and `POST /api/exit-exam-requests` with `{ student, course, reasonType, reason }`. Both require an active Advisor in the advising system.

## Academic history and transcripts (requirements #54–#56)

Advising students can choose **Academic history & transcript** on their dashboard. Advisors and Coordinators open an advising student in the existing student directory and choose the same action. Advisors can search and select any advising student, including students assigned to other advisors. **Back to dashboard** or **Back to students** returns within the app. The history URL retains the selected student when refreshed.

Completed, current and remaining course groups initially show up to five courses each. **Show all N courses** expands that group, and **Show fewer** restores its preview. Each group expands independently; yearly transcripts and PDF downloads retain all results.

- `GET /api/students/:userId/academic-history` returns the student’s advisor, major, stored GPA and current semester, plus derived completed hours, completed courses with grades, current courses, remaining courses and attended academic years. Passed courses earn credit once even after repeated attempts. Current courses are excluded from remaining courses; failed, unattended and never-attended courses in the student’s major catalogue remain listed with credit hours, prerequisites and offering seasons. The whole major catalogue, including its electives, is used; this is not a graduation-plan elective selection.
- `GET /api/students/:userId/transcript?academicYear=2025%2F2026` returns every recorded attempt for the selected attended year, grouped in Winter, Spring, Summer, First makeup and Second makeup order where applicable. Current results show a pending grade; unattended results without grades show **Not recorded**. Unattended academic years return 404. Both academic endpoints send `Cache-Control: no-store` and validate their inputs.
- Both endpoints require an active session. Advising students may read/export only their own transcript, Advisors and Coordinators may read/export any advising student, and Normal Students and Administrators cannot use these academic endpoints. No records, schedules, seats or shared models are changed.
- **Download PDF** checks the session and ownership again, refreshes the displayed transcript with that response and exports exactly that student/year. The file is named `transcript-<studentId>-<startYear>-<endYear>.pdf`. Browser canvas fonts preserve Unicode names and grades, and long course lists paginate with repeated headings. PDF pages are high-resolution images, so their text is not selectable/searchable. No npm package or server environment variable is added.

Run `npm test` in `server/` for isolated tests of access controls, repeat attempts, completed hours, curriculum filtering, yearly sittings, missing data and export authorization revalidation. These tests do not connect to Atlas. Run `npm run lint` and `npm run build` in `client/` to check the frontend.
