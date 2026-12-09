# Bachelor project selection and allocation

## Repository analysis

Fantastic-9.5 uses React and Vite with hash routing, an Express API, and Mongoose models on MongoDB. The session cookie identifies an active User. Routes enforce role and services enforce ownership. The existing US 60 flow records Winter or Spring in the optional Schedule.bachelorProject field and validates the allowed companion courses and extra-hours settlement. Academic history derives completed hours from unique passed courses. The project feature uses that same calculation and the existing bachelor curriculum eligibility function. Allocation uses the existing inbox and design tokens.

The existing app lacked a project catalog, ranked choices, seat allocation, review, and publication. New files are grouped under the Bachelor models, routes, controller, workspace, eligibility and allocation services, and React workspaces. Existing changes mount the route, add the navigation entry, and allow inbox notifications to share the publication transaction. Existing US 60 schedule writes and companion-course checks remain on their existing paths.

## Role decision and student journey

Extending the advisor role globally would give every advisor project-management access. A dedicated supervisor role would require account changes and could prevent a staff member from continuing their current Advisor or Coordinator duties. The season stores a list of supervisor User IDs. A coordinator grants this capability only to active existing staff, and the service checks both the grant and project owner. Coordinator allocation authority comes from the existing coordinator role. The original sign-in and session flow serve all participants.

```mermaid
flowchart LR
  Coordinator[Coordinator opens season and names supervisors] --> Supervisor[Supervisor saves drafts and publishes catalog]
  Supervisor --> Student[Student checks eligibility and submits ranked choices]
  Student --> Proposal[Deadline closes and coordinator generates proposal]
  Proposal --> Review[Coordinator reviews capacity and adjusts with reasons]
  Review --> Publish[Publish atomically with inbox notifications]
  Publish --> Results[Student sees own result]
  Publish --> Roster[Supervisor sees own roster]
```

The catalog uses responsive cards, explicit eligibility statuses, and expandable details. A desktop ranking panel stacks on narrow screens. Drag-and-drop has labelled move buttons. Supervisor forms use disclosure sections and a preview. The review screen exposes demand, current assignments, and adjustment history before the explicit publication confirmation.

## Data, policy and security

| Model | Relationship and constraint |
| --- | --- |
| BachelorSeason | One per Winter or Spring AcademicTerm. Stores deadline, supervisor grants, priority order, phase, revision and publication metadata. |
| BachelorProject | Belongs to one season and supervisor. Draft, published or archived. Capacity and criteria are validated. Published projects with submitted demand are locked. |
| BachelorPreference | Unique season and student. The ordered working copy and the latest submitted order are stored separately, so a later draft is not silently allocated. |
| BachelorAssignment | Unique season and student, including unassigned outcomes. Stores project, preference rank, private explanation and append-only adjustment entries. |

These are additive collections with new indexes. Existing schedules and academic records require no migration or backfill. Create seasons explicitly. Run MongoDB as a replica set and ensure indexes are built before opening a season. All season changes acquire the same revision guard in a transaction. Generation runs after the deadline and advances the season from open to review. A second generation attempt cannot replace the proposal. Review changes include the revision and a reason. Publication rechecks eligibility, membership and capacity and writes the published phase and deduplicated notifications in the same transaction. Each student sees only their own choices and published outcome. Supervisors see aggregate first-choice demand and only their own published roster. Coordinators see all participants and the audit trail.

Eligibility checks active account and enrollment, the existing bachelor curriculum rules, project major, unique passed-course credits, required courses, and optional GPA. For an advising student the selected academic term must contain the matching US 60 project-season registration. For a normal student, the gradeable curriculum convention is interpreted as allowing semester 8 or later subject to academic eligibility. Check that interpretation with the program before deployment. Optional recommended courses inform students without affecting allocation.

The allocator goes through preference ranks in order. At each round, remaining seats go first to the eligible applicants for that round. Within the same round the default policy sorts completed credit hours descending, then German GPA ascending, then stable student ID. A missing GPA follows a recorded GPA; it never gets a zero score. The alternate selectable policy puts GPA first within a round. Example under the default policy: Student A has 145 hours and 1.7, Student B has 135 and 1.3, and both choose the same single-seat project first. A wins the seat because hours are compared before GPA. B continues to the second choice. Explanations identify rounds and the policy without disclosing another applicant's grades.

Rank rounds favor higher ranked choices across the cohort. A student-priority assignment would give a higher-priority student first access to every available choice in their order, which may occupy another student's higher-ranked choice. Deferred acceptance holds tentative matches and lets higher-priority students displace lower-priority provisional matches. The implemented rule is easy to explain and reproduce. It makes truthful ranking less strategically robust than student-proposing deferred acceptance.

## API

All routes use the existing session cookie and response envelope. IDs are MongoDB ObjectIds.

| Operation | Request | Scope |
| --- | --- | --- |
| List visible seasons | GET /api/bachelor-projects | Signed in |
| Create season | POST /api/bachelor-projects with term, deadline ISO timestamp, supervisors, priority | Coordinator |
| Open workspace | GET /api/bachelor-projects/:season | Student, coordinator or granted supervisor |
| Create or update project | POST /api/bachelor-projects/:season/projects or PUT .../projects/:project | Granted supervisor, project owner on edit |
| Save draft or submit | PUT /api/bachelor-projects/:season/preferences with choices, submit | Student, own ranking only |
| Generate proposal | POST /api/bachelor-projects/:season/proposal with revision | Coordinator |
| Adjust or swap | PATCH /api/bachelor-projects/:season/proposal with revision, reason, one or two moves containing student and project or null | Coordinator |
| Publish | POST /api/bachelor-projects/:season/publication with revision and confirm true | Coordinator |

To undo an unpublished adjustment, reapply the previous assignment with a new audit reason. Eligibility and available capacity still apply. Published results cannot be edited from the workspace.

## Fictional demo

Run only against a local replica set with a dedicated **bachelor_demo** database. Set MONGO_URI to that local database and BACHELOR_DEMO_PASSWORD to a unique password of at least 12 characters in your shell environment. Run **node scripts/seedBachelorDemo.js** from server. The script rejects shared remote databases and preserves existing demo submissions.

1. Start the backend using the same database and an isolated JWT secret, then start the client. Open **Bachelor projects**.
2. Sign in as bachelor.studenta@student.guc.edu.eg and submit **AI-Powered Medical Image Analysis**, then **Smart Campus IoT Platform**. Repeat as bachelor.studentb@student.guc.edu.eg. Sign in as bachelor.studentc@student.guc.edu.eg and rank only the first project to demonstrate an unassigned result.
3. Close the demo deadline with **node scripts/seedBachelorDemo.js --close**. Sign in as bachelor.coordinator@guc.edu.eg, open the season, generate the proposal, and review the oversubscribed project. A should get choice 1 and B choice 2. C should be unassigned. Publish and confirm.
4. Open each student's result and inbox. Sign in as bachelor.supervisorone@guc.edu.eg to verify the research project roster. SupervisorTwo sees the IoT project roster.

## Enhancements and limits

The implemented enhancements are eligibility checklists, research-area search, a ranked workspace, anonymous demand counts, capacity and satisfaction metrics, explanations, and adjustment history. Advisory recommendations, cross-policy simulation, shortlists, reminders, exports and templates were deferred. There is no independent institutional exception process.

The automated route demonstration uses mocked persistence. Production readiness still requires exercising the demo against a real local MongoDB replica set, load-testing whole-season transactions at expected cohort size, and confirming the normal-student eligibility interpretation. Allocation references published projects and does not rewrite a synchronized timetable or grant companion courses.

## Implementation and verification by phase

| Phase | Implementation and verification |
| --- | --- |
| 0–1 | Audited US 60, both role and ownership checks, existing credit calculation, inbox, and navigation. Selected a scoped staff grant and the documented rank-round rule. |
| 2 | Added season, project, preference and assignment schemas with unique keys. The authenticated route test checks access and concurrently submitted proposal requests using mocked transactions. |
| 3 | Added the supervisor editor, preview, lifecycle actions and published roster. The browser smoke check exercised the published roster with mocked API data. |
| 4–5 | Added catalog search and eligibility details, followed by draft, submit and reorder flows. The engine tests exercise the eligibility checks, and the HTTP flow verifies duplicates and deadline refusal. |
| 6–7 | Added deterministic allocation, demand and satisfaction metrics, review, capacity-constrained overrides and audit history. The HTTP flow exercises a rejected over-capacity override and valid audited corrections. |
| 8–9 | Added publication, private results, transactional inbox writes and status transparency. Tests verify unpublished result privacy, individually scoped results and single publication. |
| 10 | Ran repository regression tests, lint, production build and the mobile browser smoke check. Load and transaction behavior on a MongoDB replica set still need live verification. |
| 11 | Added a guarded fictional seed script and the manual walkthrough above. The scripted HTTP scenario verifies both ranked submissions, oversubscription, first and second choices, unassigned outcome, coordinator review/publication and the supervisor roster with mocked persistence. |
