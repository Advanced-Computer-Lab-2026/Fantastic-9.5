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
├── docs/            # team documentation (see below)
└── README.md
```

## Documentation

- [`docs/AGENTS.md`](docs/AGENTS.md): conventions, architecture rules, shared building blocks and commands.
- [`docs/design.md`](docs/design.md): the design guide (theme, tokens, components and UI rules). Read it before building any UI.
- [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md): user stories by `#ID`, with grading notes.
- [`docs/DATA_MODELS.md`](docs/DATA_MODELS.md): the shared Mongoose models.
- [`docs/MANDATORY_COURSE_REMOVAL_HANDOFF.md`](docs/MANDATORY_COURSE_REMOVAL_HANDOFF.md): integration contract for mandatory-course removals.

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

# Outgoing email (password-reset OTPs and probation warnings), sent over SMTP
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your_smtp_username
SMTP_PASS=your_smtp_password
MAIL_FROM="GUC Advising <no-reply@example.com>"

# Optional Stripe sandbox checkout for extra hours (#91)
STRIPE_TEST_SECRET_KEY=sk_test_your_sandbox_key
STRIPE_TEST_WEBHOOK_SECRET=whsec_your_sandbox_endpoint_secret

# Official next university installment due date for extra hours (#92), in Cairo
UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE=YYYY-MM-DD

# Google Calendar OAuth (#116)
GOOGLE_CALENDAR_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CALENDAR_CLIENT_SECRET=your_google_oauth_client_secret
CALENDAR_OAUTH_REDIRECT_URI=http://localhost:4000/api/calendar/oauth/google/callback
# Student calendar page: GET /api/calendar/status, GET /api/calendar/oauth/google, POST /api/calendar/sync.
# Re-syncing updates the events added by the app. Probation warnings also run automatically every 6 hours (PROBATION_WARNING_CHECK_INTERVAL_MS).
SERVER_URL=http://localhost:4000
```

`SMTP_HOST` and `MAIL_FROM` are required to send email; `SMTP_PORT` defaults to 587 (port 465 uses implicit TLS, override with `SMTP_SECURE=true|false`), and `SMTP_USER`/`SMTP_PASS` are only needed when the server requires a login. Emails go to each account's own login address, so use real addresses for any account you want to test with. Without these settings, requesting a password reset returns a "not set up" error and probation warnings are only delivered in-app. A free SMTP sandbox such as Mailtrap or a Gmail app password works for development.

Ask a teammate for the real `MONGO_URI` value — it's not committed to the repo.

For extra-hours card testing, configure a [Stripe sandbox webhook](https://docs.stripe.com/webhooks) for `checkout.session.completed` and `checkout.session.expired`, sending to `POST /api/extra-hours/stripe/webhook`. For local testing, forward the events with [Stripe CLI](https://docs.stripe.com/stripe-cli), and use its signing secret in `STRIPE_TEST_WEBHOOK_SECRET`. Use the frontend origin in `CLIENT_URL` for the checkout return. Stripe sandbox checkout stays disabled without both secrets; wallet payment still works. Never use a live key.

To test story 91, open **Extra hours** as an advising student with an approved test request, confirm **Pay now**, then pick **My wallet** or **Stripe sandbox**. Use a test wallet with enough balance or Stripe's [test card details](https://docs.stripe.com/testing). Wallet payment should appear in the wallet history. After successful payment, the approved courses should appear in the student's advising draft, ready for an Advisor to assign class groups. When returning from Stripe, **Check payment status** can recover a delayed webhook. The automated checks run from `server/` with `node --test tests/extraHoursPayment.test.js`, without using Stripe or the shared database.

For story 93, start a Stripe sandbox checkout, leave it unpaid and return to **Extra hours**. An open checkout can be resumed. To start a fresh attempt, choose **Cancel sandbox checkout** and confirm. Once Stripe verifies the checkout is closed and unpaid, choose **Retry … in Stripe sandbox**. A closed checkout with a card decline is marked failed; other expired or cancelled checkouts are marked cancelled. Both can be retried. Each retry preserves the previous attempt, and only a successful payment activates the hours. Run `node --test tests/extraHoursGatewayRetry.test.js` from `server/` to test with isolated database and Stripe fixtures.

For story 92, replace `YYYY-MM-DD` with the university's next installment due date and restart the server. Update the date when the next installment changes; previously confirmed charges keep their original due date. Confirmation is unavailable when the date is missing, invalid, or in the past in Cairo. There is no external billing-system integration.

To test, use a separate approved test request. In **Extra hours**, choose **Next university installment**, then **Review installment charge**. Cancelling the review should leave the request unconfirmed. Confirming should show one outstanding installment charge, activate the hours and add the approved courses to the advising draft. Reload and check that the charge remains and the wallet balance and history are unchanged. The isolated automated check is `node --test tests/extraHoursInstallment.test.js` from `server/`.

For story 94, open the same request after a successful wallet or Stripe sandbox payment, or after confirming deferral. Check the **Payment receipt** or **Deferred-payment confirmation** on the page, then open the file from **Download PDF**. The receipt should show the payment method and transaction reference. The confirmation should show the related installment, amount due, and confirmation date. Pending, failed, and cancelled payments do not produce receipts. Run `node --test tests/extraHoursDocument.test.js` from `server/` for the isolated settlement flow across stories 90–94.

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

### Ready-made test scenarios

To test one feature without first clicking through other accounts to set it up, run `cd server && npm run seed:scenarios`. It adds about 47 accounts, all with emails starting `test.` and the password `Password123!`. Each account is left in one specific state: an open swap request, a pending slot change, approved but unpaid extra hours, a failed Stripe attempt, a refund waiting to be issued, a submitted graduation plan, a pending exit exam, a probation warning that is due, and so on. The script ends by printing every account, its state and the stories it tests. `test.advisor@guc.edu.eg` advises every `test.` advising student, and the existing Coordinator and Administrator make the decisions.

Run it after `npm run seed`. It never wipes anything: each run first deletes the earlier `test.` accounts and their records, and releases the seats they held. After a test uses up a scenario (you completed the swap, paid the request, and so on), run it again to reset. To remove only the scenario data, run `npm run seed:scenarios -- --remove`. The probation-warning worker runs every 6 hours, so it may send the `test.adv.probation.due` warning on its own; run the script again to restore that state.

## Personal profile (requirement #4)

After signing in, select your name at the bottom of the navigation (the sidebar on desktop, the menu button on smaller screens) to open **My profile** (`#profile`). Every role can view their own name, GUC email and role; students also see their academic details, assigned advisor when applicable, and derived schedule status. Students also see this profile on their dashboard. Administrators, Coordinators and Advisors land on **Action items** instead: only the things waiting on them (unread notifications, requests to decide, charges to refund or cancel, unpublished offerings, schedules to build), each linking to the list where it is handled.

`GET /api/users/me` requires the session cookie and always uses the authenticated user. It accepts no target user ID. Schedule contents and password hashes are excluded. Term selection matches the student directory: current term, then nearest upcoming term, then latest past term.

Run isolated profile API tests without connecting to the database:

```bash
cd server
npm run test:profile
```

## In-app notifications (requirement #5)

Choose **Notifications** in the navigation after signing in. The inbox displays your updates newest first, with 20 notifications per page, read/unread labels, and a **Mark as read** action. **Refresh** checks for updates; **Back to dashboard** returns to the existing screen.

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

- **#13:** Adding, restoring or removing an advisor sends an email to their GUC address and creates an in-app notification. The membership response reports each delivery separately in `data.notification.emailStatus` and `data.notification.status`.
- **#14:** In the coordinator’s student directory, open an **Advising** student and use **Assign an advisor**. `GET /api/advisors` lists only active advisor accounts with current advising membership. `PATCH /api/students/:userId/advisor` accepts `{ advisorId, expectedAdvisorId }`, using `null` for an unassigned student. The precondition detects stale edits. Reassignment updates the current advisor, closes the old open history record and creates a new record in one MongoDB transaction. Schedules and other student records are not changed. The shared Atlas deployment supports these transactions.
- **#15:** An advising student can choose **My advisor** on their dashboard or **My profile** in the navigation to see their assigned advisor’s full name and GUC email. This reuses `GET /api/users/me`, which always reads the session owner. An unassigned student sees **No advisor assigned yet**. Removing advising membership keeps current student assignments visible until the coordinator reassigns them.

`npm test` in `server/` covers email delivery with a mocked provider, assignment concurrency and rollback, and the student’s own-advisor view. Tests never send real emails or write to the shared database.

## Graduation plans (requirements #103–#107)

Advisors open an advising student in the student directory, choose the **Planning** tab and then **Open graduation plan**. Pick an upcoming Winter, Spring or Summer term for every remaining course and choose the required number of electives; the summary shows each term's credit hours against the student's limit. **Save draft** stores it as the Advisor's private draft, even if it is unfinished: the saved plan lists what is still missing (unassigned courses, electives, prerequisites not planned yet). Wrong placements such as an unoffered season, a prerequisite in the same or a later term, or a term over its credit limit are never saved. Drafts are visible only to the Advisor who created them, not to the Coordinator, the student or other Advisors. When the draft lists nothing left to do, choose **Submit plan** and confirm: the plan becomes read-only while it awaits the Coordinator's decision. A failed course with an approved exit exam is the only course that may stay unassigned. Reopen the page and choose **Edit plan** to change the draft, then **Save changes** (or **Cancel editing**), or choose **Delete draft** and confirm to remove it and start over. Submitted plans cannot be edited or deleted. **Back to student directory** returns.

- `GET /api/graduation-plans/students/:studentId/options`, `POST /api/graduation-plans` with `{ student, terms: [{ academicYear, season, courses }] }` `PUT /api/graduation-plans/:planId` with `{ terms, expectedVersion }` `DELETE /api/graduation-plans/:planId?expectedVersion=N` and `POST /api/graduation-plans/:planId/submit` with `{ expectedVersion }`. Updates re-check every rule; updates and deletes are allowed only for the Advisor who created the plan while it is a draft, and reject a stale `expectedVersion` with 409. All require an active Advisor who is still in the advising system.
- The server checks offering seasons, prerequisite order (passed, in progress or planned in an earlier term), per-term credit-hour limits, that every remaining core/huma course is placed and that exactly the missing electives are planned. All broken rules are returned together in `error.details`. A failed course with an approved exit exam may be left out.
- Limits and counts live in `server/src/constants/academicRules.js` (`STANDARD_TERM_CREDIT_HOURS`, `PROBATION_CREDIT_HOUR_REDUCTION`, `GRADUATION_ELECTIVES_REQUIRED`, `GRADUATION_PLAN_MAX_TERMS`). The current values are placeholders until the course staff confirm them.

`npm test` in `server/` covers these rules with isolated database mocks.

## Extra-hours financial record details (requirement #101)

On the **Extra Hours Finance** page, a Coordinator or Administrator selects a record from the filtered list and opens its complete details below the list. The selected row stays highlighted, the list filters and the CSV export are untouched, and refund or cancellation stay explicit row actions that never open the details.

- `GET /api/extra-hours/finance/records/:recordType/:recordId` returns the details of one record. The type is `payment` or `deferred`; nothing else is accepted and unknown query filters are rejected.
- The details show the record reference, date, amount in piastres and EGP, the stored and derived status, the settlement option, the student, the term, the request behind the record with its requested courses, hours, snapshotted prices and subtotals, the requesting Advisor, the Coordinator decision with its note and decider, the payment attempt or the deferred installment, and the reversal audit with the staff member who performed it.
- The record is addressed by its own type and id, so no student or staff identity is accepted from the client. Reading a record never changes it, and the snapshotted prices are never recalculated.
- A refunded payment shows its reversal and can no longer be refunded; an outstanding deferred charge can still be cancelled.
- The status shown is derived the same way as in the list: a reversal turns a succeeded payment into `refunded`, and a cancelled charge into `cancelled`.

Run `npm test` in `server/` — `tests/extraHoursFinanceDetails.test.js` covers the Coordinator and Administrator access, the payment and deferred-charge details, the request items and staff, the reversal, the missing, malformed and unsupported records, and the refusal of every other role.

For graduation planning, an upcoming term already defined in **Terms** accepts only courses with a published offering in that term (#27). An upcoming season that has no configured term yet uses catalogue season eligibility, so advisors can still plan ahead (#103). Manual placement and suggestions use the same rule. Drafts are rechecked when reopened, saved, or submitted.

## Submitted graduation plans (requirement #110)

Advisors and Coordinators open **Graduation plans** in the navigation to see submitted plans and their status (**Awaiting decision** or **Accepted**). A Coordinator sees every submitted plan; an Advisor sees the plans they submitted plus their own plans the Coordinator rejected (status **Rejected**, with the Coordinator's note and a **Revise plan** button that opens the plan to edit and resubmit). Other private drafts are never listed, and a rejected plan is not listed for the Coordinator until it is resubmitted. An Advisor also gets an **Exit exams** tab listing their own exit-exam requests with status and the Coordinator's note; a rejected one has a **Revise request** button that opens the plan page on its Exit exam tab (`#graduationPlan/<studentId>?tab=exitExam`) to send a new request. Otherwise the Advisor's page is read-only. A Coordinator chooses **Review** on a plan awaiting a decision (#113) and accepts it, or rejects it and returns it to its Advisor as a draft, with a required response note; the **Exit exams** tab lists pending exit-exam requests to approve or reject with a required note (#109). Advisors see the Coordinator's note on the returned plan, the accepted plan and the exit-exam request. There is no separate Reviews page.

- `GET /api/exit-exam-requests/mine` (Advisor) returns `{ requests }` with each request's `status` and `responseNote`.
- `GET /api/graduation-plans/submitted` returns `{ plans }` (newest submission first) for an active Advisor or a Coordinator; each plan has `status`, `student`, `advisor`, `submittedAt`, `decisionNote`, `decidedAt` and `termDetails` with course codes.

## My graduation plan (requirement #114)

An advising student opens **Graduation plan** in the navigation to see their accepted plan: each term with its courses and credit hours, who prepared it, when it was accepted, and the failed course (if any) covered by an approved exit exam. The plan appears only after the Coordinator accepted it. Drafts, plans awaiting a decision and rejected plans are never shown, and neither is the Coordinator's response note, which is addressed to the Advisor. Until then the page says no accepted plan exists yet.

- `GET /api/graduation-plans/mine` (advising students only) returns `{ plan }`, or `{ plan: null }`.

The same page has an **Exit exam** tab (requirement #115) listing the exit-exam requests an Advisor submitted for the student, each with its status (**Awaiting decision**, **Approved** or **Rejected**), the Advisor's reason and, once decided, the Coordinator's response and date. Students cannot create or change requests.

- `GET /api/exit-exam-requests/me` (advising students only) returns `{ requests }`, newest first.

## Exit-exam requests (requirement #108)

On the graduation plan page, the **Exit exam** section lets an Advisor request an exit exam when the student has exactly one remaining failed course (a failed elective does not count). Choose why the course cannot be placed in an upcoming Winter, Spring or Summer term (not offered, no valid placement remains, or other), explain it, and choose **Request exit exam**. The request is pending until the Coordinator decides; earlier requests are listed with their status. A pending or approved request for the same course blocks another.

- `GET /api/exit-exam-requests/students/:studentId` and `POST /api/exit-exam-requests` with `{ student, course, reasonType, reason }`. Both require an active Advisor in the advising system.

## Probation warning emails (requirements #118)

An advising student who remains on probation for two consecutive semesters receives a warning email at their login address (sent over SMTP, see the `SMTP_*` settings) and a `Notification` in their in-app inbox. The two are independent and best effort: if either fails the student’s `emailStatus` is reported as `failed`, and the evaluation carries on.

- **Running the evaluation:** a Coordinator or Administrator manually triggers this evaluation via `POST /api/students/probation-warnings` (no request body) once per term; the evaluated semester comes from the shared `findCurrentTerm()` rule. The response reports the term, warned students with their semester pair and skip reasons. The evaluation keeps going when one student must be skipped. The #121 deadline worker does not run probation evaluations.
- **Two consecutive semesters:** the `ProbationSemester` model stores one register record per (student, term) under a unique index — this is the only probation history, because `academicStanding` is state without history. A warning is prepared only when a record is created for the current term while the immediately previous term already has a not-yet-warned record; `warnedAt` marks the warned semester pair. Reruns and concurrent runs remain no-ops thanks to the existing record and the unique index, and a semester off probation leaves a gap in the register that naturally resets the consecutive count.
- **Candidates:** advising students with `academicStanding: 'probation'` only. Deactivated accounts are filtered out by the user match, inactive enrollments and emails outside the GUC student domain are skipped silently (no record is written for them). The warning text includes the student’s name plus both semesters (academic year and season) and asks them to contact their advisor. No records, schedules, seats or other features are touched.
- Delivery: the email goes through `email.service.js` (nodemailer) and needs the `SMTP_*` / `MAIL_FROM` settings described in the setup section.

Run `npm test` in `server/` — `tests/probationWarning.test.js` mocks every model write plus the unique-index duplicate path, and a failed delivery is reported as `emailStatus: 'failed'` without rolling back the register. The tests do not connect to Atlas.

## Academic history and transcripts (requirements #54–#56)

Advising students can choose **Academic history & transcript** on their dashboard. Advisors and Coordinators open an advising student in the existing student directory and choose the same action. Advisors can search and select any advising student, including students assigned to other advisors. **Back to dashboard** or **Back to students** returns within the app. The history URL retains the selected student when refreshed.

Completed, current and remaining course groups initially show up to five courses each. **Show all N courses** expands that group, and **Show fewer** restores its preview. Each group expands independently; yearly transcripts and PDF downloads retain all results.

- `GET /api/students/:userId/academic-history` returns the student’s advisor, major, stored GPA and current semester, plus derived completed hours, completed courses with grades, current courses, remaining courses and attended academic years. Passed courses earn credit once even after repeated attempts. Current courses are excluded from remaining courses; failed, unattended and never-attended courses in the student’s major catalogue remain listed with credit hours, prerequisites and offering seasons. The whole major catalogue, including its electives, is used; this is not a graduation-plan elective selection.
- `GET /api/students/:userId/transcript?academicYear=2025%2F2026` returns every recorded attempt for the selected attended year, grouped in Winter, Spring, Summer, First makeup and Second makeup order where applicable. Current results show a pending grade; unattended results without grades show **Not recorded**. Unattended academic years return 404. Both academic endpoints send `Cache-Control: no-store` and validate their inputs.
- Both endpoints require an active session. Advising students may read/export only their own transcript, Advisors and Coordinators may read/export any advising student, and Normal Students and Administrators cannot use these academic endpoints. No records, schedules, seats or shared models are changed.
- **Download PDF** checks the session and ownership again, refreshes the displayed transcript with that response and exports exactly that student/year. The file is named `transcript-<studentId>-<startYear>-<endYear>.pdf`. Browser canvas fonts preserve Unicode names and grades, and long course lists paginate with repeated headings. PDF pages are high-resolution images, so their text is not selectable/searchable. No npm package or server environment variable is added.

Run `npm test` in `server/` for isolated tests of access controls, repeat attempts, completed hours, curriculum filtering, yearly sittings, missing data and export authorization revalidation. These tests do not connect to Atlas. Run `npm run lint` and `npm run build` in `client/` to check the frontend.

## Whole-schedule swap request (requirement #35)

Normal students choose **Swap groups** in the navigation. The page shows the current group and the complete weekly schedule as read-only server data, plus every eligible destination group (same term, exactly the same subjects — requirement #34). Select one or more desired groups and choose **Submit swap request** before the term's swap deadline.

- `GET /api/schedules/me/swap-request` returns the current group, the current schedule, the eligible groups and the active request.
- `POST /api/schedules/me/swap-request` with `{ "groupNumbers": [1, 2] }` submits the request. The server revalidates eligibility, rejects empty, duplicate or repeated selections, enforces only one open request per student (one transaction) and blocks submissions after the swap deadline.
- `DELETE /api/schedules/me/swap-request` withdraws the student's own open request (requirement #39). No client-supplied identifier is accepted; the server checks ownership and the deadline, and the status-conditioned update keeps exactly one valid transition among concurrent withdrawals. Completed, withdrawn or expired requests are explicitly refused. Connected groups, schedules and subjects are never modified.
- An active request is shown read-only on the page until it is no longer open, with a **Withdraw request** action that asks for confirmation first.

## Open whole-schedule swap requests (requirement #36)

On the swap page, the **Open swap requests** tab lists every open request from other students that the signed-in normal student can complete. A request appears only when the other student still desires this student's current group and their schedule covers exactly the same subjects in the same term.

- `GET /api/schedules/me/swap-requests` returns the eligible requests fully anonymized: the requester's current group number (freshly derived from their live profile), desired groups and the complete processed weekly schedule. No name, email, user id or student id is ever sent.
- Requests that were withdrawn, completed or submitted in another term are excluded, and the student's own request never appears. Requesters whose schedule was not processed are dropped because no comparison is possible.
- The comparison only uses the course-code sets of the two processed schedules, so order and duplicates never change the match.
- When nothing is eligible the tab shows an empty state with guidance message instead of an error.

Run `npm test` in `server/` — `tests/swapCandidates.test.js` covers eligible listings, anonymity, group/term/status/code-set filtering and access rules with isolated mocks that never touch the database.

## Completing a whole-schedule swap (requirement #37)

On the **Open swap requests** tab, a normal student completes an eligible request with **Complete swap** after confirming. The swap moves the student into the requester's current group and the requester into the student's group inside one atomic transaction.

- `POST /api/schedules/me/swap-requests/:requestId/complete` revalidates every rule server-side immediately before mutating: the deadline, the request still open, the viewer's group among the desired groups, both schedules processed, same term and exactly the same subject set.
- The exchange reuses the #30 seat pattern: both students first release the slots they are leaving, then claim the slots they are taking with `assignedCount < capacity` guards, so even fully booked slots can be exchanged. Both `Schedule` documents swap their entries with version-filtered updates and both `StudentProfile.studyGroup` values are exchanged; registered subjects never change.
- The request is marked `completed` only after the whole exchange succeeded; the status-conditioned update lets exactly one concurrent completion win. Any failure rolls the transaction back — no partial swaps.
- The frontend asks for confirmation, shows a loading state, prevents duplicate submissions, and surfaces success, conflict, deadline and validation messages, refreshing the list afterwards (the completed request disappears).

## My whole-schedule swap request history (requirement #38)

On the swap page, the **Request history** tab lists every whole-schedule swap request the signed-in normal student submitted, with the group they were in when they asked for it, the groups they wanted and the status of the request. The statuses are Open, Completed, Withdrawn and Expired.

- `GET /api/schedules/me/swap-request-history` returns the student's own requests, newest first and across terms. The session user is the only source of identity: no student, request or term identifier is accepted, and unknown query filters are rejected like on the other read endpoints.
- Each entry carries the status and its label (`Open`, `Completed`, `Withdrawn`, `Expired`), the term, the submission date, the date the status changed, the group at submission, the desired group numbers and — for a completed request — the group the student moved into.
- The partner is never identified: `completedWith` and `statusChangedBy` stay on the server, exactly like the anonymous matching view of requirement #36.
- Closed requests are history and are never hard-deleted. An empty history is a successful empty result with guidance, not an error.
- Completing a request (requirement #37) records the partner and the group the requester moved into, so a completed request can show its group details later.
- An open request that was never completed or withdrawn becomes **Expired** once its term's swap deadline passes. `server.js` starts a worker after MongoDB connects that checks every 15 minutes (`SWAP_EXPIRY_CHECK_INTERVAL_MS`), and opening the history also expires the student's own late request at once. Expiry is a system action (`statusChangedBy` stays empty), uses a status-conditioned update so it never touches a completed or withdrawn request, and is safe to run again. An expired latest request shows as `Swap Expired` in the student directory.

Run `npm test` in `server/` — `tests/swapExpiry.test.js` covers expiry and `tests/swapHistory.test.js` covers the ownership filter, the four statuses and their labels, the group details, the anonymity of the partner, the empty history and the access rules with isolated mocks that never touch the database.

## Advising deadline reminders (requirement #121)

Advisors and Coordinators receive reminders in the existing **Notifications** inbox while advising schedules remain open. No new screen, npm package, SMTP setting or manually triggered endpoint is required. `server.js` starts the reminder worker after MongoDB connects and the HTTP server starts listening; it checks immediately and hourly while the backend is running, stops when the HTTP server closes, skips overlapping checks and retries failures at the next check.

The requirement leaves timing and Coordinator assignment unspecified. The implemented defaults are one summary inside the **72-hour** window and another inside the **24-hour** window, for each staff member, term and exact advising deadline. A startup with only 12 hours remaining sends only the 24-hour reminder. No reminder is created at or after the deadline. Lead windows, check interval and preview count live in `server/src/constants/academicRules.js` (`ADVISING_REMINDER_*`). These are operational choices, not additional university rules.

- Advisors receive only their current advisees' existing Draft or Ready schedules, including reopened drafts. Both the Advisor's account and advising membership must be active.
- Active Coordinators receive an overview of all open advising schedules, including students without an assigned Advisor. This follows their existing system-wide oversight: the project has no separate Coordinator assignment relationship. A future explicit assignment feature should narrow this scope in `advisingDeadlineReminder.service.js`.
- Only active, enrolled Advising Students with an existing unprocessed schedule are included. Processed schedules, Normal Students, inactive enrollments and deactivated students are excluded. A student with no schedule has nothing open to remind about.
- Summaries identify the term, exact deadline in `Africa/Cairo`, open-schedule count, and up to five student names/IDs with Draft or Ready status. The existing student directory is the next step. Larger queues show how many additional schedules remain.
- The existing unique `(recipient, dedupeKey)` index and insert-only upsert prevent duplicate notices across restarts or concurrent server instances, preserving read timestamps and message history. The key includes the deadline instant, so a changed deadline can receive a corrected reminder. Processing stops later reminders; reopening can enter a later reminder window. Reassignment affects future checks, but an existing summary is retained as a snapshot and is not resent within the same window.

The backend must stay running to deliver reminders. On restart it catches up within the current window only. A server outage lasting beyond the deadline cannot deliver a reminder in advance. This worker writes notifications only; it never changes schedules, seats, assignments, academic records or payments. Inbox refresh and the existing notification badge behavior remain unchanged.

Run `node --test tests/advisingDeadlineReminder.test.js test/notification.test.js` from `server/`. Tests use an isolated clock and database mocks to cover scope, windows and boundaries, deduplication, reassignment, processing/reopening, failures, worker startup/interval/stop, and delivery through the existing authenticated inbox API. They do not connect to the shared database or send emails.

## Mandatory-course removal (requirements #64 and #69)

Mandatory-course removal requests and Coordinator decisions (#64/#69) are available on an advising student's **Planning** tab. Advisors submit a structured basis and a reason; Coordinators provide a response note and approve or reject. Approval removes the course and its seats from the unprocessed schedule atomically. A Ready schedule returns to a private Draft for review. The #60 bachelor-project workflow remains separate; its owner should read [the dependency and integration handoff](docs/MANDATORY_COURSE_REMOVAL_HANDOFF.md). Restricted-pair requests name the other course and require explicit Coordinator verification because the requirements do not enumerate exact pairs.

## Searching slot-change and removal requests (requirements #44 and #66)

Both request lists have a search box that updates the results as you type (the server is asked once typing pauses). Search is case-insensitive and every typed word must match, in any order, so `khaled omar` and `CSEN 301` work.

- **Slot changes (#44):** Advisors and Coordinators open **Slot changes** and search by student ID, student name or course code. The search combines with the #45 filters and the Advisor's own-students scope, shows as a removable chip, and **Clear all** clears it. `GET /api/slot-change-requests?search=…`.
- **Course removals (#65–#68)** — Coordinators open **Requests → Course removals** to see requests across all terms, newest first. Search by student ID, course code, or the requesting Advisor's name or GUC email. Combine search with the requesting Advisor, derived status, and an inclusive submission date range in Cairo time. Choose **View details** to see the original reason, any restricted-pair course, and the recorded decision. **Back to results** restores the search, filters, and page. Decisions are made on the student's **Planning** tab. The Coordinator-only API provides `GET /api/mandatory-course-removals` with optional `page`, `search`, `advisor` (user ID), `status`, `from`, and `to` (`YYYY-MM-DD`), plus `GET /api/mandatory-course-removals/:requestId` for details.

Run `node --test tests/requestSearch.test.js` from `server/` for isolated tests (mocked models, no database).

## Advising schedule review, processing and reopening (requirements #80–#82)

Advisors and Coordinators open an advising student in the **Student directory → Build schedule** tab. Advisors may act only on their currently assigned students; Coordinators may act on any advising student. The existing shared controls show validation issues, outstanding processing decisions, confirmations, feedback and recovery when another session changes the schedule.

- **Mark Ready for Student Review (#80)** revalidates all required courses and lecture, tutorial and lab groups. Blocking issues prevent sharing. Ready schedules are read-only in the builder and visible through the student's existing **My schedule** view.
- **Process schedule (#81)** revalidates the schedule and blocks on Pending slot-change requests, undecided mandatory-removal or extra-hours requests, an unresolved extra-hours payment choice, or unconfirmed settlement. A valid unprocessed schedule can be finalized directly or after review. Processing enables the existing student download/print controls and closes pre-processing slot-change eligibility.
- **Reopen schedule (#82)** requires a nonblank reason of up to 500 characters. It clears the review/processing action fields, restores Draft editing and hides the schedule from the student until it is validated and shared again. Course selections and reserved seats are preserved. Processing and reopening append activity in the same MongoDB transaction as the schedule change; activity failure rolls back the change. Existing processed schedules without earlier activity can also reopen, with their first known version recorded as 1.

The three staff-only endpoints are `POST /api/students/advising/:userId/schedule-draft/ready-for-review`, `/process` and `/reopen`. Each requires `{ expectedVersion }`; reopening also requires `{ reason }`. Stale or conflicting actions return 409. Validation responses include `processingBlockers`. The student schedule response exposes `canRequestSlotChange` only for a visible Ready schedule before the advising deadline. Submission/decision workflows for slot changes, removals and payments remain separate requirements; these stories only check their existing records and expose eligibility.

Run `cd server` → `node --test tests/advisingLifecycle.test.js tests/scheduleView.test.js` for isolated API, transition, validation, concurrency, rollback and student-visibility coverage. These tests never connect to the shared database. Run `npm run lint` and `npm run build` in `client/` for frontend checks.

## Advising information, bachelor projects, and slot changes (#59, #60, #40, #47, #48)

In the staff student directory, select an advising student and open **Profile** for the allowance, workflow status and bachelor-project eligibility. The assigned advisor or a coordinator can choose Winter or Spring on an editable draft. Courses accompanying a project require an approved, activated extra-hours request for that student, term and course; ordinary draft edits enforce the same limits. Settlement itself belongs to the financial workflow.

An advising student uses **My schedule → Request a slot change** on a complete schedule ready for review before the advising deadline. The assigned advisor or a coordinator opens the student's **Planning** section to compare slots, seats and timetable conflicts and record a decision. Approval moves seats and updates the schedule and request together. Rejection changes only the request.

## Student event notifications (#117)

The server starts a MongoDB change-stream consumer after connecting. It needs a replica set or sharded cluster (such as Atlas), permission to watch the application database, and write access to the notification and checkpoint collections. It starts with new events, persists its resume position in `notificationWorkerCheckpoints`, and deduplicates deliveries per recipient. It does not backfill historical records. If MongoDB reports an expired change-stream position (error 286), the worker logs a delivery gap and automatically resumes from the current database time. Existing inbox records are preserved. Events in the gap require separate investigation because the worker does not replay them.

Notifications follow committed swap, advising-review, slot decision, process/reopen activity, extra-hours, payment, deferred-charge, refund, graduation-plan and exit-exam records. They do not create or approve those records. The graduation-plan decision producer (#113) must persist its documented coordinator decision before it can generate a notification. Open swaps use the same anonymous eligibility rules as the swap page.

Run the focused tests from `server/`: `node --test tests/advisingWork.test.js`.

## Advisor notifications (#119)

Advisors get an in-app notification in their **Notifications** inbox when a Coordinator assigns them an advising student, and when one of their assigned students submits or withdraws a slot-change request. Each message names the student, their ID and, for slot changes, the slot type and course code. Notifications are sent only after the assignment or request is saved and are never duplicated; if one cannot be written, the action itself still succeeds. No new setting or endpoint is needed. Test with `cd server && node --test tests/advisorNotification.test.js`.

## My slot-change requests (#41–#42)

Advising students choose **Scheduling → Slot changes** or **View my requests** in the schedule request form. The page shows their request history across terms, all four statuses, the staff response and the approved replacement group. Missing course/group references remain visible with a fallback label.

**Withdraw request** asks for confirmation and changes only an owned Pending request to Withdrawn. It preserves the request history, schedule and seats. There is no additional deadline restriction on withdrawal. A concurrent staff decision or withdrawal is protected by the atomic Pending condition; a stale action returns a conflict and refreshes the list.

- `GET /api/slot-change-requests/me?page=1`: 20 owned records per page.
- `PATCH /api/slot-change-requests/me/:requestId/withdraw`: no body or query parameters.
- Both require an active advising-student session. Foreign and missing request IDs return the same 404.
- Isolated verification: `cd server && node --test tests/studentSlotRequest.test.js`.
