# Test accounts and prepared cases

Everything below is created by one command, run from `server/` against the database in `server/.env`:

```bash
npm run seed
```

It **wipes every collection** in that database first (it asks you to type the database name; `npm run seed -- --force` skips the question). Run it again at any time to reset every case, for example after a demo used up a pending request.

**Every password is `Password123!`.**

## Base accounts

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
| Normal Student | Zeyad Moustafa | `zeyad.moustafa@student.guc.edu.eg` | CS semester 7, group 2 |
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

## Scenario accounts

Each `test.` account is left in one specific state, built through the app's own services. Advising students alternate between `test.advisor@guc.edu.eg` and the base advisors (shown in brackets), so filters and reports have several advisors. Their records are spread over the last 60 days.

### Staff

| Email | State | Demonstrates |
|---|---|---|
| `test.advisor@guc.edu.eg` | Advisor of half the test.* advising students (the rest belong to the base advisors) | Advisor views: student list (#50-#53), drafts, requests, plans, exit exams |
| `test.advisor.removed@guc.edu.eg` | Advisor removed from the advising system | Coordinator adds them back (#11, #13) |
| `test.advisor.new@guc.edu.eg` | Advisor account never added to advising | Coordinator adds a new advisor (#11, #13) |
| `test.advisor.extra@guc.edu.eg` | Active advisor with no students | Coordinator removes an advisor (#12) / reassigns students to them (#14) |

### Swaps

| Email | State | Demonstrates |
|---|---|---|
| `test.swap.requester@student.guc.edu.eg` | CS sem 3 group 1, OPEN swap request for group 2 | View own request (#38), withdraw it (#39) |
| `test.swap.partner@student.guc.edu.eg` | CS sem 3 group 2, sees test.swap.requester's open request | Eligible open requests (#36), complete a swap (#37) |
| `test.swap.new@student.guc.edu.eg` | CS sem 5 group 1, processed schedule, no requests | Eligible groups (#34), submit a request (#35), calendar sync (#116), print (#49) |
| `test.swap.history@student.guc.edu.eg` | DMET sem 3, completed + withdrawn + expired requests | Request history and statuses (#38), swap notifications (#117) |
| `test.swap.history.partner@student.guc.edu.eg` | Completed test.swap.history's request (moved groups) | Completed-swap view (#38), notifications (#117) |

### Accounts

| Email | State | Demonstrates |
|---|---|---|
| `test.normal.unassigned@student.guc.edu.eg` | Normal student with no study group or schedule | Coordinator assigns a standard group (#30); "no schedule" states (#31, #34) |
| `test.normal.deactivated@student.guc.edu.eg` | Deactivated account (cannot log in) | Admin activates it (#10); login blocked (#1); account-status filter (#8) |

### Schedules

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.new@student.guc.edu.eg` | CS sem 5, no draft, no preferences (advisor: Test Advisor) | Submit preferences (#57), create draft (#62), pick mandatory/eligible courses and slots (#63, #70-#78) |
| `test.adv.draft@student.guc.edu.eg` | Half-built draft, one course missing its tutorial, has preferences (advisor: Amr Talaat) | Continue a saved draft (#74), validation issues (#79), credit-hour summary (#73), view preferences (#58) |
| `test.adv.ready@student.guc.edu.eg` | Complete draft, Ready for Student Review (advisor: Test Advisor) | Student requests a slot change (#40); advisor processes the schedule (#81) |
| `test.adv.processed@student.guc.edu.eg` | Processed schedule (advisor: Dina Fouad) | Reopen with a reason (#82), activity history (#123-#126), print (#49), calendar sync (#116) |
| `test.adv.complete@student.guc.edu.eg` | Complete, valid draft (not yet marked ready) (advisor: Test Advisor) | Mark Ready for Student Review (#80) |
| `test.adv.bachelor@student.guc.edu.eg` | CS sem 7, semesters 1-6 all passed, empty draft (advisor: Hossam Gad) | Bachelor-project eligibility (#59) and adding it in Winter/Spring (#60) |

### Slot Changes

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.slots@student.guc.edu.eg` | 2 pending + approved + rejected + withdrawn requests (advisor: Test Advisor) | Student list/withdraw (#41, #42); staff list/search/filter/compare/decide (#43-#48) |

### Mandatory Removal

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.mandatory@student.guc.edu.eg` | 2 failed + 1 unattended course; removal requests approved, rejected and 1 pending (advisor: Rana Mansour) | Mandatory candidates (#61, #63); request removal (#64); coordinator list/search/filter/decide (#65-#69) |
| `test.adv.mandatory.fresh@student.guc.edu.eg` | Failed (incl. makeup) + unattended courses, no requests yet (advisor: Test Advisor) | Advisor submits a removal request (#64); reason eligibility (makeup1 vs makeup2) |

### Extra Hours

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.extra.new@student.guc.edu.eg` | CS sem 9 (graduating), draft schedule, no request (advisor: Sherif Nabil) | Advisor requests extra hours with pricing (#83) |
| `test.adv.extra.pending@student.guc.edu.eg` | Request awaiting the Coordinator (advisor: Test Advisor) | Coordinator list/search/filter/decide (#84-#87); advisor withdraws (#96) |
| `test.adv.extra.pending2@student.guc.edu.eg` | Second request awaiting the Coordinator (advisor: Amr Talaat) | Approve one, reject this one, withdraw the third (#87, #96) |
| `test.adv.extra.pending3@student.guc.edu.eg` | Third request awaiting the Coordinator (advisor: Test Advisor) | Advisor withdraws a pending request (#96) |
| `test.adv.extra.approved@student.guc.edu.eg` | Approved, no payment choice yet, wallet 10,000 EGP (advisor: Dina Fouad) | View approved request (#88), choose pay now / installment (#90), pay by wallet or Stripe (#91), defer (#92) |
| `test.adv.extra.lowwallet@student.guc.edu.eg` | Approved, wallet only 100 EGP (advisor: Test Advisor) | Wallet too low error, pay with Stripe sandbox instead (#91) |
| `test.adv.extra.failed@student.guc.edu.eg` | Pay now chosen, Stripe attempt 1 failed (advisor: Hossam Gad) | Retry a failed gateway payment (#93) |
| `test.adv.extra.paid@student.guc.edu.eg` | Paid by wallet, hours active in the draft (advisor: Test Advisor) | Receipt (#94), status history (#95), payment history (#97), wallet history (#89), finance records (#98-#101, #127) |
| `test.adv.extra.deferred@student.guc.edu.eg` | Deferred to the next installment (advisor: Rana Mansour) | Deferred confirmation (#94), history (#97), finance records (#98-#101) |
| `test.adv.extra.refund@student.guc.edu.eg` | Paid, then the request was cancelled: refund pending (advisor: Test Advisor) | Coordinator refunds the paid charge to the wallet (#102) |
| `test.adv.extra.cancel-deferred@student.guc.edu.eg` | Deferred, then cancelled: deferred charge still outstanding (advisor: Sherif Nabil) | Coordinator cancels the unpaid deferred charge (#102) |
| `test.adv.extra.refunded@student.guc.edu.eg` | Paid, cancelled and refunded to the wallet (advisor: Test Advisor) | Refunded status (#95, #97), wallet credit (#89), finance records (#98-#101) |
| `test.adv.extra.rejected@student.guc.edu.eg` | Request rejected with a note (advisor: Amr Talaat) | Decision history (#95); advisor can submit a new request (#83) |
| `test.adv.extra.probation@student.guc.edu.eg` | On probation (advisor: Test Advisor) | Extra hours blocked for probation (#83); reduced credit-hour allowance (#59, #73) |

### Exit Exams

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.exit.eligible@student.guc.edu.eg` | Exactly one remaining failed course, no request (advisor: Dina Fouad) | Advisor requests an exit exam (#108) |
| `test.adv.exit.pending@student.guc.edu.eg` | Exit-exam request awaiting the Coordinator (advisor: Test Advisor) | Coordinator approves/rejects (#109); student sees Pending (#115) |
| `test.adv.exit.pending2@student.guc.edu.eg` | Second exit-exam request awaiting the Coordinator (advisor: Hossam Gad) | Approve one and reject the other (#109) |
| `test.adv.exit.approved@student.guc.edu.eg` | Exit exam approved (advisor: Test Advisor) | Student sees the response (#115); graduation plan may leave the failed course out (#103) |
| `test.adv.exit.rejected@student.guc.edu.eg` | Exit exam rejected (advisor: Rana Mansour) | Student sees the rejection note (#115) |
| `test.adv.exit.ineligible@student.guc.edu.eg` | Two remaining failed courses (advisor: Test Advisor) | Exit exam refused with an explanation (#108) |

### Graduation Plans

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.plan.new@student.guc.edu.eg` | No plan yet (advisor: Sherif Nabil) | Create a plan, Suggest plan, save as draft (#103, #106) |
| `test.adv.plan.draft@student.guc.edu.eg` | Unfinished private draft by test.advisor (advisor: Test Advisor) | Update (#104), delete (#105), finish and submit (#107) |
| `test.adv.plan.submitted@student.guc.edu.eg` | Submitted plan awaiting the Coordinator (advisor: Amr Talaat) | Coordinator list/filter/search/decide (#110-#113) |
| `test.adv.plan.submitted2@student.guc.edu.eg` | Second submitted plan awaiting the Coordinator (advisor: Test Advisor) | Accept one and reject the other (#113) |
| `test.adv.plan.accepted@student.guc.edu.eg` | Accepted plan (advisor: Dina Fouad) | Student views the accepted plan (#114); advisor sees it is final |
| `test.adv.plan.rejected@student.guc.edu.eg` | Rejected plan, back to draft with the decision note (advisor: Test Advisor) | Advisor revises and resubmits (#104, #107); decision history (#113) |
| `test.adv.plan.exitexam@student.guc.edu.eg` | Approved exit exam for its one failed course, no plan (advisor: Hossam Gad) | Plan can omit the failed course (#103) |

### Schedules

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.clash@student.guc.edu.eg` | Draft repeats failed MATH 501, whose lecture clashes with the lecture of CSEN 701 (advisor: Test Advisor) | Validation shows the time conflict (#79); advisor picks another group or slot (#75-#78) |

### Probation

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.probation.due@student.guc.edu.eg` | On probation last semester too, not warned yet (advisor: Rana Mansour) | Coordinator/Admin runs the probation evaluation, student gets the warning (#118) |
| `test.adv.probation.warned@student.guc.edu.eg` | Warning already handled this semester (advisor: Test Advisor) | Evaluation skips them (no duplicate warning, #118) |

### Assignment

| Email | State | Demonstrates |
|---|---|---|
| `test.adv.unassigned@student.guc.edu.eg` | Advising student with no advisor | Coordinator assigns an advisor (#14, #119); student sees "no advisor" (#15) |
| `test.adv.inactive@student.guc.edu.eg` | Enrollment inactive (account still active) (advisor: Sherif Nabil) | Directory filters (#8); excluded from probation evaluation (#118) |

## Other prepared cases

- **Terms:** Spring 2025/2026 (previous, with published offerings, templates and processed schedules for every student above semester 1), Winter 2026/2027 (current), Spring 2026/2027 (upcoming, empty, for creating or duplicating offerings).
- **Prerequisites:** the curriculum has courses with prerequisites; transcripts decide which electives each student may take.
- **Full slots:** DMET 501 tutorial group 2 (3/3 seats); CSEN 911 lecture group 1 (2/2 seats). The capacity is lowered to the seats already taken, so the next student cannot be placed there.
- **Clashing slots:** test.adv.clash@student.guc.edu.eg (MATH 501 lecture vs the lecture of CSEN 701). Each standard template is clash-free; the clash comes from repeating a course from an earlier semester.
- **Base Sprint 2 records:** slot changes for Mariam Hassan and Hana Ibrahim, removal requests for Mariam, Karim and Salma, extra-hours requests for Mostafa (paid by wallet), Karim (deferred), Mariam (approved, unpaid), Nour (pending), Youssef (rejected), Hana (failed then paid Stripe attempt, refunded) and Salma (withdrawn).

## Integrations for the demo

Set these in `server/.env` (see the README setup section). The seed never sends email.

- **Email (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM):** password-reset codes and probation warnings go to the account's login address, so demo them with an account whose GUC inbox you can open.
- **Stripe sandbox (STRIPE_TEST_SECRET_KEY, STRIPE_TEST_WEBHOOK_SECRET, CLIENT_URL):** keep `stripe listen --forward-to localhost:4000/api/extra-hours/stripe/webhook` running during the demo. Use Stripe's test card `4242 4242 4242 4242`, or `4000 0000 0000 0002` for a decline.
- **Google Calendar (GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, CALENDAR_OAUTH_REDIRECT_URI):** connect with `test.swap.new@student.guc.edu.eg` or another account without a connection. Ali Hamdy's seeded connection uses placeholder tokens, so syncing it fails on purpose. While the Google consent screen is in testing mode, add the Google account you demo with as a test user.
- **Installment date (UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE):** needed to defer extra hours. When it is missing, the seed uses the first of the month two months ahead for its own data only.
