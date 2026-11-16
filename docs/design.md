# Fantastic-9.5 UI design guide

Use the workflow overview from the [Customer Journey CRM Dashboard by Jack R. and RonDesignLab](https://dribbble.com/shots/24659454-Customer-Journey-CRM-Dashboard) as inspiration for GUC scheduling and advising. Bring the current status, blocking step, and next action into one view. The specifications below adapt that workflow concept to the existing Meridian design system.

## First screen — Coordinator Pending work

Start with `#pendingWork` and requirement [#122](docs/REQUIREMENTS.md). A coordinator should be able to tell which term they are looking at, how many students have requests awaiting action, and what is blocking a particular student.

| Position | Element | Design |
| --- | --- | --- |
| Top | Page header | Use the existing navigation and back link. Set the title to **Pending work** and show the term underneath, for example **Winter 2026/2027**, using the term returned by the API. |
| Below the header | Summary cards | Show **Active students** and **Students with pending requests**. Use a large count, a short label, and a quiet border. Make the entire card a button. Selecting **Active students** shows all rows. Selecting **Students with pending requests** shows students with at least one pending request. Default to **Active students**. |
| Above the queue | Workflow filters | Put **All statuses**, **Draft**, **Ready for Student Review**, and **Processed** first. Include every other status currently present in the response. Give each option its count for the selected summary card. Use a single labeled **Workflow status** select when the strip would need more than two rows. |
| Queue toolbar | Grouping and result count | Keep **Student type**, **Request type**, and **Advisor** under a visible **Group by** label. Show the number of unique students matching the filters. |
| Main area | Grouped work queue | Give each group a heading and an enclosing card. Use one table per group with **Student**, **Advisor**, **Workflow status**, **Blocking step**, and **Pending requests**. Show the student's name above their ID. Use **No advisor assigned** and **No pending requests** where appropriate. |

Treat the workflow strip as a set of filters. Normal and advising students follow different paths, so use independent buttons without arrows or a step-completion indicator. Show the selected state with a tinted fill, a border, and `aria-pressed`. Grouping and status filters should compose, and changing the grouping should preserve the selected filters.

### Counts and actions

- Use `totals.students` and `totals.withPendingRequests` for the summary cards. The second total counts **students** with requests awaiting staff action. A student's blocking step can also belong to the student or advisor.
- Deduplicate by `userId` for the workflow counts and overall result count. Request type can put the same student in multiple groups. Within a group, show each student once and keep their request information visible. Recalculate each group header from the rows shown after filtering.
- Display `workflowStatus`, `blockingStep`, and `pendingRequests` from the response. Use the exact workflow labels, including **Ready for Student Review** and **Ready to Process**. For a status without a defined visual treatment, keep the original label and use a neutral chip.
- Keep the queue read-only in the first pass. As a follow-up, **View student** can open the existing Student directory details once the route supports selecting the record and returning to the filtered queue. Keep exit-exam and graduation-plan decisions in **Reviews**.

### Visual system

Use the shared tokens in [`client/src/index.css`](client/src/index.css) and follow [the project UI conventions](docs/AGENTS.md). Use the existing display font for page and section headings, the UI font for counts and table text, and the existing badge typography for status labels.

| Element | Meridian treatment |
| --- | --- |
| Page and cards | `--cream` canvas, `--paper` cards, `--line` border, and `--radius-card`. Use `--space-5` between sections, `--space-4` for card padding, and `--space-3` for table cell spacing. |
| Active filters | `--accent-soft` background, `--accent-line` border, and `--accent-strong` text. Use the shared visible keyboard focus ring. |
| Neutral statuses | `--cream-deep` background with `--ink` text for **Not Started**, **Draft**, and **Reopened**. |
| Review and processing | Use the accent tint for **Ready for Student Review** and **Ready to Process**. The status label and blocking step identify whose action is needed. |
| Pending decisions | Use `--butter` with `--ink` for **Pending Approval** and **Change Request Pending**. |
| Completed statuses | Use `--success-bg` with `--success-ink` for **Schedule Assigned**, **Processed**, and **Swap Completed**. |

Use color to support the status text. Keep table backgrounds and secondary controls neutral so pending decisions stand out. Let long names and blocker text wrap.

### Responsive layout and feedback

- Keep the existing sidebar and mobile navigation breakpoints. Show summary cards side by side when their labels fit and stack them on narrow screens. Put the workflow filter and grouping control above the queue at every width.
- Use the existing responsive table styles. Keep the mobile `data-label` attributes and show each student's status, blocking step, and pending requests without horizontal page scrolling.
- Use the shared loading component during the initial fetch and grouping changes. Show counts after the current request succeeds so a loading state reads differently from zero results.
- Show **No current term** when `term` is null, **No active students** when the term exists and the roster is empty, and **No students match these filters** with a **Clear filters** button when filtering removes every row. In the last case, preserve the grouping.
- Keep the existing error feedback and **Try again** action. Use real buttons for selection and a labeled native select on narrow layouts. Announce the updated result count politely when filters change.

## Implementation sequence

1. Update [`PendingWorkPage.jsx`](client/src/pages/PendingWorkPage.jsx) and scope the page layout to its own stylesheet. Reuse `Navbar`, `PageHeader`, `BackLink`, `LoadingState`, `EmptyState`, and the shared table styles.
2. Build the summary controls and workflow filters on top of [`usePendingWork.js`](client/src/hooks/usePendingWork.js). That hook already fetches the selected grouping. Derive counts and filtered rows from its current response.
3. Verify the result with the checklist below. Once the layout is approved, reuse the heading, queue, and status treatments on **Reviews**, preserving the response-note and decision flow. On the student dashboard, use the same visual hierarchy for their own schedule status and a **My schedule** link.

## Acceptance checks

- [ ] A coordinator can still group by student type, request type, and advisor and reach the dashboard through the in-app back link.
- [ ] A student with both an extra-hours request and a graduation plan can appear under both request groups and counts once in the overall totals. Two pending requests also count as one student in the summary.
- [ ] Selecting **Ready for Student Review** shows the matching students and their blocking steps. **All statuses** restores all statuses within the currently selected summary card.
- [ ] Selecting a summary card updates the queue and workflow counts. Changing **Group by** retains the summary and workflow selections.
- [ ] Loading, request failure and retry, no term, empty roster, and no matching results each show the appropriate feedback.
- [ ] At 390px and 1440px widths, labels stay readable, keyboard focus remains visible, and the page has no horizontal overflow.
