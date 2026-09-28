# Requirements — University Scheduling System

Source: `277429_University_Scheduling_System_Requirements.xlsx` (course-provided). Converted to markdown so agents can read it. If the spreadsheet changes, regenerate this file.

Format: **#ID** · roles · *depends on* — action. Notes are rules you MUST follow.

## Sprint 1 (current scope)

Only Sprint 1 requirements are listed. Sprint 2 will be added when it starts — don't build ahead.

- **#1** · Normal Student / Advising Student / Advisor / Coordinator / Administrator · *deps: —* — log in using my GUC email and password
  - There is no sign-up. Credentials already exist in the database. Advisor, Coordinator and Administrator emails end in @guc.edu.eg. Student emails end in @student.guc.edu.eg. Only active accounts may log in.
- **#2** · Normal Student / Advising Student / Advisor / Coordinator / Administrator · *deps: 1* — reset my password using a one-time password sent to my GUC email
- **#3** · Normal Student / Advising Student / Advisor / Coordinator / Administrator · *deps: 1* — log out from the system
- **#4** · Normal Student / Advising Student / Advisor / Coordinator / Administrator · *deps: 1* — view my profile information applicable to my role
  - Every user sees their full name, GUC email and role. Student profiles also show student ID, student type, major, current semester, academic standing, assigned Advisor when applicable and schedule status. Each user may view only their own profile.
- **#5** · Normal Student / Advising Student / Advisor / Coordinator / Administrator · *deps: 1* — view my in-app notifications and mark them as read
- **#6** · Coordinator / Administrator · *deps: 1* — view a list of all GUC students and their current scheduling workflow status
  - The list includes Normal Students and Advising Students and shows full name, GUC email, student ID, student type, major, current semester, assigned Advisor when applicable, workflow status, blocking step and last update time. The status is calculated from completed workflow actions; Advisors do not manually overwrite it. Normal-student statuses include Schedule Assigned, Swap Request Open, Swap Completed, Swap Withdrawn and Swap Expired. Advising-student statuses include Not Started, Draft, Ready for Student Review, Change Request Pending, Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Processed and Reopened.
- **#7** · Coordinator / Administrator · *deps: 6* — search for a GUC student using the student ID, full name or GUC email
- **#8** · Coordinator / Administrator · *deps: 6* — filter GUC students by student type, assigned Advisor, major, current semester, academic standing, workflow status, blocking step and account status
- **#9** · Coordinator / Administrator · *deps: 6,7* — view and select a GUC student from the displayed search or filter results to open the student's details
- **#10** · Administrator · *deps: 9* — activate or deactivate a user account
  - Deactivation prevents login without deleting the user's academic, scheduling or audit history.
- **#11** · Coordinator · *deps: 1* — add an advisor using the advisor's GUC email
  - When a valid email is entered, the advisor's full name is displayed.
- **#12** · Coordinator · *deps: 1* — remove an advisor from the advising system using the advisor's GUC email
  - Removing an advisor does not delete the advisor's previous actions from the schedule activity history.
- **#13** · Advisor · *deps: 11, 12* — receive an email when I am added to or removed from the advising system
- **#14** · Coordinator · *deps: 11* — assign or reassign an advisor to an advising student
  - Reassignment preserves the student's schedule, requests, plans and advisor history.
- **#15** · Advising Student · *deps: 14* — view the name and GUC email of my assigned advisor
- **#16** · Administrator · *deps: 1* — create an academic term and define its registration and advising-season dates
  - The dates include the term start and end, teaching start and end, advising deadline and normal-student whole-schedule-swap deadline. Affected actions are blocked after their applicable deadline.
- **#17** · Administrator · *deps: 16* — update an academic term and its registration and advising-season dates
  - The dates include the term start and end, teaching start and end, advising deadline and normal-student whole-schedule-swap deadline. Affected actions are blocked after their applicable deadline.
- **#18** · Administrator · *deps: 1* — create a course in the course catalogue
  - Each course includes its code, name, credit hours, course type (core, elective, huma), faculty/major, recommended semester, offering season and prerequisites. Electives are managed through the same course catalogue. Refer to the MET and DMET Curriculum sheet.
- **#19** · Administrator · *deps: 1* — view the course catalogue and the details of each course
  - Each course includes its code, name, credit hours, course type (core, elective, huma),faculty/major, recommended semester, offering season and prerequisites. Electives are managed through the same course catalogue. Refer to the MET and DMET Curriculum sheet.
- **#20** · Administrator · *deps: 19* — update a course in the course catalogue
  - Each course includes its code, name, credit hours, course type (core, elective, huma), faculty/major, recommended semester, offering season and prerequisites. Electives are managed through the same course catalogue. Refer to the MET and DMET Curriculum sheet.
- **#21** · Administrator · *deps: 19* — delete a course from the course catalogue
- **#22** · Administrator · *deps: 16, 18* — create a course offering and its lecture, tutorial and lab slots
  - A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Refer to the MET and DMET Curriculum sheet.
- **#23** · Administrator · *deps: 1* — view course offerings for an academic term and select an offering to view all of its details and slots
  - A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Refer to the MET and DMET Curriculum sheet.
- **#25** · Administrator · *deps: 23* — update a course offering or one of its lecture, tutorial or lab slots
  - A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. Updating a slot must not create a timetable conflict or reduce capacity below its assigned-student count. Refer to the MET and DMET Curriculum sheet.
- **#26** · Administrator · *deps: 23* — delete a course offering or one of its lecture, tutorial or lab slots
  - A course offering is a catalogue course delivered in one academic term. It includes the academic year and term, assigned instructor(s), eligible major/semester groups, publication status, and all lecture, tutorial and lab groups. Every group records its type, group number, day, start and end times, room, maximum capacity, assigned-student count and system-calculated remaining capacity. A course without a published offering in the selected term cannot be scheduled. An offering or slot with assigned students cannot be deleted until those assignments are moved or removed. Refer to the MET and DMET Curriculum sheet.
- **#27** · Administrator · *deps: 16,26* — publish or unpublish course offerings for a term
  - Only published offerings appear during schedule creation, graduation planning or slot-change requests. Unpublishing is blocked when it would invalidate an active or processed schedule.
- **#28** · Coordinator · *deps: 26* — create a standard schedule template for normal students by major, semester and study group
- **#29** · Coordinator · *deps: 27* — update a standard schedule template for normal students by major, semester and study group
- **#30** · Coordinator · *deps: 27* — assign or reassign normal students to a standard schedule group
  - A student's processed schedule is created from the assigned group's published template.
- **#31** · Normal Student / Advising Student / Advisor / Coordinator / Administrator · *deps: 1* — view a student's current weekly schedule including course code, course name, lecture, tutorial and lab times and locations
  - A Normal Student may view only their own processed standard schedule. An Advising Student may view their own completed draft after an Advisor or Coordinator marks it Ready for Student Review, and may continue to view the final processed schedule. A completed draft has every required course and lecture, tutorial and lab slot assigned, has no blocking validation issue, and is not yet final. Incomplete drafts remain hidden from the student. Advisors and Coordinators may view an advising student's draft, review-ready or processed schedule, and Administrators have read-only access. The schedule is displayed as a weekly calendar and shows days off.
- **#32** · Normal Student / Advising Student · *deps: 30* — view my registered courses, the credit hours of each course and my total registered credit hours
- **#33** · Normal Student / Advising Student · *deps: 30* — select a registered course and view its assigned lecture, tutorial and lab details
- **#34** · Normal Student · *deps: 30, 31* — view eligible destination group numbers and their complete weekly schedules for a whole-schedule swap
  - Show only standard schedule groups for the same term whose registered course-code set exactly matches the student's subjects, with no additional or missing subject. Display each group number and its complete lecture, tutorial and lab schedule.
- **#49** · Normal Student / Advising Student · *deps: 30* — download or print my processed schedule
- **#50** · Advisor · *deps: 1* — view a list of advising students
  - Advisors can view all advising students, including students assigned to other Advisors. Show each student's assigned Advisor, workflow status, blocking step and last update time. Student IDs use the XX-XXXX format, for example 64-12345.
- **#51** · Advisor · *deps: 49* — search for an advising student using the student ID, full name or GUC email
  - Search covers all advising students. Student IDs use the XX-XXXX format, for example 64-12345.
- **#52** · Advisor · *deps: 49* — filter advising students by Advisor, major, advising reason, schedule status and pending-request type
  - Filters may be combined and cleared. An Advisor can choose themselves in the Advisor filter to display 'My assigned students', but may also view students assigned to other Advisors.
- **#53** · Advisor · *deps: 49, 50, 51* — view and select an advising student from the displayed search or filter results to open the student's advising details
  - Any Advisor may open a student from the displayed results to view the academic and advising information permitted by the remaining requirements.
- **#54** · Advising Student / Advisor / Coordinator · *deps: 1* — view a student's academic history organized into completed courses with grades, current courses and remaining courses
  - Show the student's Advisor, major, GPA, completed hours and current semester. Every remaining course shows its credit hours, prerequisites and offering season. An Advising Student may view only their own academic history. Advisors and Coordinators may view any advising student.
- **#55** · Advising Student / Advisor / Coordinator · *deps: 53* — select an attended academic year and view the corresponding transcript
  - The transcript includes Winter, Spring, Summer, first-makeup and second-makeup results where applicable. An Advising Student may view only their own transcript.
- **#56** · Advising Student / Advisor / Coordinator · *deps: 54* — download the displayed transcript as a PDF
  - An Advising Student may download only their own transcript.
- **#57** · Advising Student · *deps: 31* — submit or update my scheduling preferences before the advising deadline
  - Preferences may include preferred or avoided days, preferred or avoided time ranges, preferred groups, desired days off and an optional note. The student may rank preferences by priority. Preferences are not guaranteed and cannot override mandatory courses, prerequisites, published offerings, capacity, timetable-clash rules, credit-hour limits or approved extra-hour rules.
- **#58** · Advisor / Coordinator · *deps: 52, 56* — view an advising student's submitted scheduling preferences while creating or updating the draft schedule
  - Show the latest submitted preferences, their priority order and last update time. The Advisor or Coordinator may satisfy them when feasible but must preserve all academic and scheduling rules. A student who submitted no preferences may still receive a schedule.
- **#61** · Advisor / Coordinator · *deps: 53* — view an advising student's failed and unattended courses as mandatory-course candidates
  - Failed and unattended courses are mandatory unless an approved removal applies.
- **#89** · Advising Student · *deps: 1* — view my wallet balance and wallet transaction history
  - The history shows refund credits and payment debits with the amount, date, related request or payment, and resulting balance.
- **#128** · Administrator · *deps: 18* — import multiple course records into the course catalogue from a CSV file
  - The CSV includes course code, name, credit hours, course type (core, elective, huma), faculty/major, recommended semester, offering season and prerequisites. Before importing, the system validates the required columns and values and shows row-level errors. New course codes are created and existing course codes are updated without creating duplicates. If any row is invalid, no rows are imported until the file is corrected.

## Non-functional (graded in Sprint 3)

- **UX (60):** clear information architecture, no random buttons or excess whitespace (20); feedback & responsiveness; **reversible navigation — never rely on the browser back button, every page needs an in-app way back (1 mark lost per page)**; learnability; visibility; efficiency; **design for errors (10)**; satisfaction.
- **UI (20):** consistent, symmetric menus/buttons/tables; professional look.
- **Smooth flow (20):** every requirement from earlier sprints must still work — 1 mark lost per broken requirement.

## Evaluation database (must be seeded before every evaluation)

- 10 advising students (student ID, full name, GPA, faculty MET, major CS or DMET, academic standing Probation/Good, study group/semester, enrollment status active/inactive)
- All CS and DMET courses (see curriculum below) + 10 electives
- 5 advisors, 1 coordinator, 1 administrator

## MET & DMET Curriculum

2 hours = 1 session (lecture, tutorial or lab). E.g. MATH 103 has 4 lecture + 4 tutorial hours = 2 lectures + 2 tutorials. Semester 8 is the bachelor project for non-advising students.


### 1st Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| CSEN 102 | Introduction to Computer Science | 2 | 2 | 2 | 6 | — |
| MATH 103 | Maths | 4 | 4 | 0 | 8 | — |
| CHEMp 102 | Chemistry | 0 | 0 | 2 | 2 | — |
| CHEMt 102 | Chemistry | 2 | 2 | 0 | 4 | — |
| PHYS 101 | Physics | 3 | 2 | 0 | 5 | — |
| EDPT 201 | Production Technology | 1 | 2 | 0 | 3 | — |

### 2nd Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| MATH 203 | Mathematics I | 4 | 4 | 0 | 8 | MATH 103 |
| PHYS 202 | Physics II | 3 | 2 | 0 | 5 | PHYS 101 |
| CSEN 202 | Introduction to Computer Programming | 2 | 2 | 2 | 6 | CSEN 102 |
| ENGD 301 | Engineering Drawing & Design | 1 | 2 | 0 | 3 | — |
| ELCT 201 | Digital Logic Design | 2 | 2 | 0 | 4 | — |

### 3rd Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| MATH 301 | Mathematics III | 4 | 4 | 0 | 8 | MATH 103, MATH 203 |
| PHYSp 301 | Physics III (p) | 0 | 0 | 2 | 2 | — |
| PHYSt 301 | Physics III (t) | 3 | 2 | 0 | 5 | PHYS 101, PHYS 202 |
| ELCT 301 | Electric Circuits I | 2 | 2 | 2 | 6 | — |
| CSEN 301 | Data Structures and Algorithms | 2 | 2 | 2 | 6 | CSEN 102, CSEN 202 |

### 4th Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| MATH 401 | Mathematics IV Probability and Statistics | 2 | 2 | 0 | 4 | MATH 103, MATH 203, MATH 301 |
| CSEN 403 | Concepts of Programming Languages | 2 | 2 | 0 | 4 | CSEN 202 |
| CSIS 402 | Computer Organization and System Programming | 2 | 2 | 0 | 4 | ELCT 201 |
| CSEN 401 | Computer Programming Lab | 2 | 0 | 2 | 4 | CSEN 202, CSEN 301 |
| ELCT 401 | Electric Circuits II | 2 | 2 | 2 | 6 | ELCT 301 |
| COMM 401 | Signal and System Theory | 2 | 2 | 2 | 6 | MATH 103 |

### 5th Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| MATH 501 | Mathematics V (Discrete Math) | 2 | 2 | 0 | 4 | — |
| DMET 501 | Introduction to Media Engineering | 2 | 2 | 0 | 4 | CSEN 202 |
| CSEN 501 | Data Base I | 2 | 2 | 2 | 6 | — |
| CSEN 503 | Introduction to Communication Networks | 2 | 2 | 0 | 4 | CSEN 301 |
| CSEN 605 | Digital System Design | 2 | 2 | 0 | 4 | — |
| **For CSEN Major:** | | | | | | |
| CSEN 502 | Theory of Computation | 4 | 2 | 0 | 6 | CSEN 202 |
| **For DMET Major:** | | | | | | |
| DMET 502 | Computer Graphics | 2 | 2 | 2 | 6 | CSEN 202, CSEN 301 |

### 6th Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| CSEN 601 | Computer System Architecture | 2 | 2 | 2 | 6 | ELCT 201, CSIS 402 |
| CSEN 602 | Operating Systems | 2 | 2 | 0 | 4 | CSEN 301 |
| MNGT 601 | Introduction to Management | 2 | 0 | 0 | 2 | — |
| DMET 602 | Network and Media lab | 2 | 0 | 2 | 4 | CSEN 503 |
| **For CSEN Major:** | | | | | | |
| CSEN 603 | Software Engineering | 2 | 0 | 2 | 4 | — |
| CSEN 604 | Data Bases II | 2 | 0 | 2 | 4 | CSEN 501 |
| **For DMET Major:** | | | | | | |
| DMET 601 | Web Technologies and Usability | 2 | 0 | 2 | 4 | CSEN 202 |
| DMET 603 | Digital Signal Processing | 2 | 2 | 0 | 4 | COMM 401 |

### 7th Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| CSEN 701 | Embedded System Architecture | 3 | 2 | 0 | 5 | — |
| **For CSEN Major:** | | | | | | |
| DMET 502 | Computer Graphics | 2 | 2 | 2 | 6 | CSEN 202, CSEN 301 |
| CSEN 703 | Analysis and Design of Algorithms | 2 | 2 | 0 | 4 | — |
| CSEN 702 | Microprocessors | 3 | 2 | 0 | 5 | CSEN 601 |
| CSEN 704 | Advanced Computer Lab | 0 | 0 | 4 | 4 | — |
| **For DMET Major** | | | | | | |
| DMET 702 | Visualization and Animation | 3 | 2 | 2 | 7 | CSEN 202, CSEN 301, DMET 502 |
| DMET 703 | Video and Audio Technology | 2 | 2 | 0 | 4 | DMET603 |
| DMET 704 | Multimedia & Networking | 2 | 2 | 0 | 4 | CSEN 503 |
| DMET 706 | Advanced Media Lab | 0 | 0 | 4 | 4 | — |

### 9th Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| DMET 901 | Computer Vision | 2 | 2 | 0 | 4 | DMET 502 |
| **For CSEN Major:** | | | | | | |
| CSEN 901 | Artificial Intelligence | 2 | 2 | 0 | 4 | CSEN 301 |
| CSEN 903 | Advanced Computer Lab | 0 | 0 | 4 | 4 | — |
| CSEN/ DMET xxxx | Elective I | 2 | 2 | 0 | 4 | — |
| CSEN/ DMET xxxx | Elective II | 2 | 2 | 0 | 4 | — |
| **For DMET Major** | | | | | | |
| DMET 902 | Advanced Video Processing | 2 | 2 | 0 | 4 | DMET 603, DMET 703 |
| DMET 904 | Advanced Media Lab | 0 | 0 | 4 | 4 | — |
| CSEN/ DMET xxxx | Elective I | 2 | 2 | 0 | 4 | — |
| CSEN/ DMET xxxx | Elective II | 2 | 2 | 0 | 4 | — |

### 10th Semester

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| HUMA 1001 | Project Management | 2 | 2 | 0 | 4 | — |
| CSEN/ DMET xxxx | Seminar | 2 | 0 | 0 | 2 | — |
| **For CSEN Major:** | | | | | | |
| CSEN 1001 | Computer and Network Security | 2 | 2 | 0 | 4 | — |
| CSEN 1002 | Advanced Computer Lab | 0 | 0 | 4 | 4 | — |
| CSEN 1003 | Compiler | 2 | 2 | 0 | 4 | CSEN 502 |
| DMET/ CSEN xxxx | Elective I | 2 | 2 | 0 | 4 | — |
| DMET/ CSEN xxxx | Elective II | 2 | 2 | 0 | 4 | — |
| **For DMET Major** | | | | | | |
| DMET 1001 | Image Processing | 2 | 2 | 0 | 4 | DMET 603 |
| DMET 1002 | Advanced Media Lab | 0 | 0 | 4 | 4 | — |
| DMET 1003 | Audio and Acoustics | 2 | 2 | 0 | 4 | DMET 603, COMM 401 |
| DMET/ CSEN xxxx | Elective I | 2 | 2 | 0 | 4 | — |
| DMET/ CSEN xxxx | Elective II | 2 | 2 | 0 | 4 | — |

### English courses (usually assigned from semesters 1-4)

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| AS 102 | English for Academic Pruposes | | | | 2 | — |
| SM 101 | Scientific Methods | | | | 2 | — |
| CPS 402 | Communication and Presentation Skills | | | | 2 | — |
| RPW 401 | Research Paper Writing | | | | 2 | — |

### German courses (usually assigned from semesters 1-4)

| Code | Title | Lec | Tut | Lab | Total | Prerequisites |
|---|---|---|---|---|---|---|
| DE 101 | German 1 | | | | 4 | — |
| DE 202 | German 2 | | | | 4 | — |
| DE 303 | German 3 | | | | 4 | — |
| DE 404 | German 4 | | | | 4 | — |
