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

## Standard schedule templates and assignments — user stories 28, 29 and 30

Log in as a Coordinator and choose **Create schedule template** from the student directory. Select an academic term, major, semester and positive study group number, then choose published eligible courses and their required groups. Review the weekly meetings and create the template. Templates are saved as drafts; creation does not assign students or reserve seats.

The Coordinator-only API uses `GET /api/schedule-templates/options` for terms and academic metadata, the same endpoint with `term`, `major` and `semester` query parameters for eligible offerings, and `POST /api/schedule-templates` for creation. The POST body contains `term`, `major`, `semester`, `groupNumber` and `entries` (offering and required slot IDs). Duplicate study groups, missing or invalid slots, ineligible/unpublished offerings and timetable overlaps are rejected on the server.

Run `npm test` in `server/` for the story's HTTP and service checks using isolated database mocks. Run `npm run lint` and `npm run build` in `client/` for frontend checks.

For **#30**, open a normal student from the Coordinator student directory and choose **Assign / reassign study group**. Select a term, preview a published group for the student's major and current semester, then assign it. Reloading groups shows the saved assignment; returning to the directory updates the student's group and scheduling workflow. Reassignment replaces only that term's schedule, keeps shared seats and releases seats no longer used. Full or invalid templates cannot be assigned. Assignment requires an active student account and enrollment.

The Coordinator-only API is `GET /api/schedules/students/:studentId/group-options` (optional `term`) and `PUT /api/schedules/students/:studentId/group`. PUT accepts `term`, `template`, `expectedTemplateVersion` and `expectedScheduleVersion` (null for an initial assignment). The copied schedule is immediately processed with the Coordinator recorded as its updater. All seat changes, schedule writes and study-group changes run in one MongoDB transaction; use Atlas or a replica set locally. Stale previews and concurrent assignments return a conflict and require reloading. Assignment also advances the template version to protect against concurrent template edits; it does not change template course selections.

For **#29**, choose **Schedule templates** from the student directory. Filter by term, major, semester or study group number, open a template, edit its details and course groups, and choose whether it is published for student assignment. Save changes and return to the list to confirm the saved result. **Reload saved template (discard edits)** restores the latest saved version. Unavailable courses remain visible until explicitly removed. Existing student schedules keep their copied course/slot selections; a group with assigned schedules cannot be moved to a different term/major/semester/group or unpublished.

The Coordinator-only update API adds `GET /api/schedule-templates` (optional `term`, `major`, `semester`, `groupNumber` filters), `GET /api/schedule-templates/:templateId` (saved template, editor options and assignment status), and `PUT /api/schedule-templates/:templateId`. PUT uses the creation fields plus optional boolean `isPublished` and required integer `expectedVersion` from the template's `__v`. An atomic version check rejects stale saves with HTTP 409, so the Coordinator must reload before editing again.

## Scheduling preferences — user story 57

Log in as an **Advising Student** and choose **Scheduling preferences** on the dashboard. Select a term, add preferred/avoided days or time ranges, desired days off, or a preferred published course group. Move requests up/down to rank them (priority 1 is highest), remove unwanted requests, and optionally add a note of up to 1000 characters. Time ranges use 24-hour `HH:MM`; an end of `24:00` is supported. A time range can apply to one teaching day or all teaching days. Save, then reload or reopen the page to verify the saved order and note. **Reload saved preferences (discard edits)** restores the latest submission.

Preferences remain viewable after the term's advising deadline, but the UI disables editing and the server rejects submissions at or after that deadline. Preferences are requests, do not reserve seats or alter a schedule, and cannot override academic or scheduling rules. Published groups for the student's major are offered even when they are currently full; requesting one does not guarantee a place. An unavailable saved course/group remains visible so it can be changed or removed before resubmitting. Students can submit a note without ranked requests, or clear their requests before the deadline.

`GET /api/preferences/me` accepts an optional `term` query and returns only the signed-in advising student's preferences, term/deadline metadata and available groups. `PUT /api/preferences/me` accepts `term`, ordered `items`, optional `note`, and `expectedVersion` (null for a first submission, otherwise the saved `__v`). Both routes reject normal students and staff; student ownership comes only from the session. Concurrent/stale submissions require reloading. Login now includes the same student profile as the session endpoint, so the preferences action appears immediately after login.

Run `npm test` in `server/` for isolated preference, ownership, validation, deadline and login checks alongside the template/assignment regressions. Run `npm run lint` and `npm run build` in `client/` for frontend checks.

## My wallet — user story 89

Log in as an **Advising Student** and choose **My wallet** on the dashboard. The page shows the stored balance in EGP and the newest refund credits and payment debits first. Each entry includes its amount, date, resulting balance, and related request/payment type and reference when recorded. Dates use your local time. Choose **Load older transactions** to continue through the full history, or **Refresh wallet** to reload the latest balance and history. Failed loads can be retried, and a failed older-history load keeps the entries already displayed. Use **Back to dashboard** to return.

This feature is read-only: viewing a wallet does not create it, modify its balance, or change transactions. A missing wallet shows **Wallet not set up yet**; an existing empty wallet displays its actual balance and **No wallet transactions yet**. Normal students and staff cannot access this endpoint, while an advising student with inactive enrollment may still view their own wallet if their account remains active.

`GET /api/wallet/me` returns only the signed-in advising student's wallet and transaction history. An optional opaque `cursor` returned as `nextCursor` loads the next 20 older entries. Sorting uses date and transaction ID to handle equal timestamps without skipping entries. Balance and history are read in one MongoDB snapshot transaction; use Atlas or a replica set locally. Amounts remain integer piastres in the API, with currency and minor-unit metadata supplied from `academicRules.js`. Related Sprint 2 records are displayed as references; those feature pages are not implemented here.

Run `npm test` in `server/` for isolated wallet ownership, read-only, missing/empty-wallet and pagination checks alongside the earlier story regressions. Run `npm run lint` and `npm run build` in `client/` for frontend checks.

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

- `GET /api/notifications?page=1` returns `{ ok: true, data: { notifications, pagination } }`.
- `PATCH /api/notifications/:notificationId/read` returns `{ ok: true, data: { notification } }`.
- Both endpoints use the session user as recipient. Repeated read actions preserve the original read timestamp. Missing and foreign notifications return the same 404 response.
- Notification generation belongs to the features that produce the updates. This feature does not send emails or create sample notifications in the shared database.

Run isolated API tests:

```bash
cd server
npm run test:notifications
```
