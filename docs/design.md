# Design guide

The one reference for how the GUC University Scheduling System looks and behaves. Read it before building or changing any UI.

- **Tokens** are defined once in [`client/src/index.css`](../client/src/index.css). Use them; never hardcode a colour, font, radius or shadow in a component.
- **Shared page pieces** (`journey-head`, `journey-panel`, `journey-pill`, `journey-chip`) live in [`client/src/journey.css`](../client/src/journey.css), imported in `main.jsx`.
- **Shared components** live in `client/src/components/`. Reuse them before writing page-specific CSS, and fix a shared component rather than adding a one-off override.

The rules in [UI rules](#ui-rules) come from the 20 November 2026 UI guidelines. Some pages do not meet them yet; follow the rules for new work and when you touch a page.

## Theme

A warm peach and brown identity on a light cream canvas. Surfaces are flat with 1px borders, one brown accent marks primary actions and the current item, and green, amber and red are reserved for states.

### Palette

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#fbf4ed` | Page canvas |
| `--surface` | `#fffdfa` | Cards, panels, tables, inputs |
| `--surface-hover` | `#f3e6d9` | Hover fill, disabled controls, back button |
| `--border` | `#e8d9ca` | Card, table and input borders |
| `--control-border` | `#96745f` | Ghost button and outlined chip borders |
| `--text` | `#382318` | Body text and headings |
| `--text-muted` | `#654b3a` | Labels, hints, secondary text |
| `--brand-500` | `#a44517` | Primary buttons, links, focus ring, current tab |
| `--brand-600` | `#8d3b14` | Hover on brand fills, accent text on tints |
| `--brand-800` | `#5a2e14` | Pressed primary button |
| `--peach-50` … `--peach-300` | `#fff1e6` `#ffe4ce` `#f8c69d` `#e9b08a` | Selected tints and the navigation |
| `--success-bg` / `--success-fg` | `#ddebd8` / `#2f5d2a` | Done, active, success |
| `--info-bg` / `--info-fg` | `#f8e3c8` / `#8a4b12` | In progress, awaiting review |
| `--warning-soft` / `--warning-ink` / `--warning-mark` | `#fff2d4` / `#704b0c` / `#a46e13` | Pending decisions |
| `--danger-bg` / `--danger-fg` | `#f6d6d0` / `#8e2b1e` | Errors, destructive actions, failed |
| `--scrim` | 45% of `--text` | Backdrop behind dialogs and drawers |

Navigation tokens: `--nav-bg` (peach-100), `--nav-current` (peach-200), `--nav-hover`, `--nav-line`, `--nav-mark` (brand-600), `--nav-ink`, `--nav-muted`.

**Role names used by existing components.** These map onto the palette above and are what most component CSS uses: `--accent`, `--accent-strong`, `--accent-soft`, `--accent-line`, `--ink`, `--on-ink`, `--muted`, `--paper`, `--cream`, `--cream-deep`, `--line`, `--line-strong`, `--row-hover`, `--sage`/`--sage-strong`, `--butter`/`--butter-strong`, `--blush`/`--blush-strong`, `--coral`, `--success-ink`, `--danger-ink`. Either set is fine. The older aliases at the end of the `:root` block (`--navy`, `--mint`, `--slate`, `--graphite`, `--canvas`, `--snow`, `--cloud`, `--stone`) exist only so old rules keep working; don't use them in new code. The `--j-*` tokens hold panel, control-size and gap values shared by `journey.css`.

**Palette rules**

- Keep the warm peach and brown identity. Don't add a second brand colour or a page-specific palette; if a new state colour is needed, add a semantic token pair (background and foreground) to `index.css`.
- Pair each tint with its own foreground token so text stays readable.
- Use the `--bg` canvas with `--surface` cards, never the reverse.
- Never communicate meaning by colour alone. Every status, category and change carries a text label (see rules 19 to 21).

### Typography

One family: **Source Sans 3**, weights 400 to 800, loaded by the Google Fonts `<link>` in `client/index.html` (not an npm package). `--font-display`, `--font-ui` and `--font-mono` all resolve to it.

| Role | Current setting | Target range |
| --- | --- | --- |
| Page title (`h1`) | `--fs-h1`: `clamp(28px, 3.2vw, 33px)`, weight 800, `-0.025em` | 30 to 32px |
| Record title (`.record-title`, under a `.record-eyebrow` type label) | 24px, weight 800 | 22 to 26px |
| Section heading (`h2`) | `--fs-h2`: 20px, weight 700 | 20 to 24px |
| Sub-section title (`h3`, `h4`) | 18px, weight 700 | 16 to 18px |
| Minor heading (`h5`, form `legend`) | 15 to 16px, weight 700 | 15 to 16px |
| Body and values | 16px, weight 400, line-height 1.45 | 16px |
| Table text | 14px, weight 400, `--ink`; the row identifier (name, code, reference) 600 via `<strong>` or `.link-button` | 14px |
| Buttons, inputs | 14px, weight 500 | 14px |
| Field labels (`dt`, data-label stacks) | 13px, weight 600, `--muted` (`--label-size`, `--label-weight`, `--label-color`) | 13px |
| Form labels (`.form-label`) | 14px, weight 600, `--ink` (`--form-label-color`) | 14px |
| Table column titles (`th`) | 12px, weight 600, `--muted`, uppercase, `0.05em` tracking (`--th-*`) over a 1px `--line-strong` rule | 12px |
| Hints and secondary text | 13 to 14px, weight 400 to 500, `--muted` | 13 to 14px |
| Badges and chips | 12.5 to 13px, weight 500 to 600 | 13px |

Values are what people scan for, so they carry the emphasis: labels and column titles are small and muted, values are larger and `--ink`. Headings stay `--ink` and bold for navigation; never shrink or fade a heading to label size. A details page names its record with `.record-eyebrow` (what kind of record) over `.record-title` (its name or reference), so the record is not mistaken for a section. Tune sizes once in the shared tokens, never per page. Use sentence case; only table column titles are uppercased (by CSS, so write them in sentence case). Use `font-variant-numeric: tabular-nums` for times, amounts and counts (already on `.data-table`), and put `.cell-num` on the `th` and `td`s of numeric columns (hours, amounts, counts) so they right-align.

### Spacing, shape and elevation

- **Spacing scale:** `--space-1` … `--space-8` = 4, 8, 12, 16, 24, 32, 48, 64px. Use 4 to 12px inside a field or record, 12 to 16px between fields, 16 to 24px card padding (`--j-panel-pad` is 24px, 16px below 720px) and 16 to 24px between sections (`--j-gap` is 16px).
- **Vertical rhythm** is set once in `index.css` with zero-specificity `:where()` rules: stacked cards sit one panel gap apart, a heading sits 4px above its description and 16px above its content. Don't add per-page margins between cards or under headings; inside grids and flex rows use `gap`.
- **Radius:** `--radius-badge` 4px (badges, chips, timetable blocks), `--j-radius-tile` 6px (`--radius-btn`, `--radius-input`: buttons, inputs, tiles, list rows), `--j-radius-card` 10px (`--radius-card`: dialogs, nested cards), `--j-radius-panel` 12px (cards, panels, table surfaces), `--j-radius-pill` 999px (back pill, skeleton rows).
- **Elevation:** surfaces are flat. Only overlays (dialogs, drawers, the open mobile menu) use `--shadow-deep`; `--shadow-warm`, `--shadow-nav` and `--shadow-btn` are `none`.
- **Control heights:** `--j-control` 44px (back button, nav brand), `--j-control-sm` 42px (buttons, inputs, tabs, pills), `.btn-sm` 36px, `.btn-quick` 32px.
- **Layout:** content is capped at `--content-max` (1360px). Page padding is 20px, 32px from 1200px and 16px/12px below 720px. Breakpoints in use: 640px (stacked headers and forms), 720px (tighter padding), 960px (tables become labelled stacks), 1200px (sidebar navigation).

## Components

### Page shell and header

Every routed page is `<div className="page"><Navbar /><main className="page-main">`, then `BackLink`, then `PageHeader`. `body:has(.site-nav)` already reserves room for the navigation; don't add offsets. Sticky elements use `top: calc(var(--nav-height) + …)`, which resolves to 0 beside the sidebar.

`PageHeader` renders the `h1`, an optional subtitle and the page's actions on the right (full width on phones below 640px). Give pages a specific title. Leave out the role badge and generic description subtitles (rule 1); use the subtitle only for a useful instruction or context such as the term.

### Navigation

`Navbar.jsx` + `Navbar.css`. From 1200px it is a fixed peach sidebar (`--sidebar-width`, 232px): brand mark, then links grouped by task under small headings (`ROLE_GROUPS` and `STUDENT_GROUPS` in `Navbar.jsx`, so add new pages there), then the account block and **Log out**. Below 1200px it is a fixed 60px top bar with a menu button (`aria-expanded`, `aria-controls`) that opens the same groups; Escape, an outside click, a link or a route change closes it. The current page has `aria-current="page"`, a `--nav-current` fill and a brown start border. Each role sees only its own pages, and the link set is the same on every page. Hidden when printing. Never render a second navigation inside a page or put navigation at the bottom of the screen.

### Back control

Always use the shared `BackLink`; never build a custom back button. As a direct child of `.page-main` it is a round 44px chevron button beside the page title (its label stays for screen readers); anywhere else, such as inside a panel or detail view, it is a pill with the chevron and **Back to …** label. Pass `href` for a route or `onClick` for an in-page step. See rules 9 and 10 for where Back must go.

### Buttons

| Class | Look | Use |
| --- | --- | --- |
| `.btn-primary` | `--brand-500` fill, white text, weight 600; hover `--brand-600`, pressed `--brand-800` | The one main action in an area |
| `.btn-ghost` | Transparent, 1px `--line-strong` border; hover `--cream-deep` | Secondary actions |
| `.btn-quick` | 32px, `--paper` fill, 13px | Small inline actions |
| `.btn-danger` / `.btn-danger-solid` | Red outline / red fill | Destructive actions; solid only for the confirming step |
| `.btn-sm` | 36px, 13px | Row actions in tables |

Disabled buttons switch to `--surface-hover` with muted text. Keep a text label on primary, destructive and unfamiliar actions.

### Forms

- `.form-group` stacks a `.form-label` (14px, weight 600, `--ink`; form labels are instructions, so they stay dark) over a `.form-input` with a 6px gap.
- Static details use `dl`/`dt`/`dd`: `index.css` gives every `dt` the muted label style and every `dd` a 16px regular `--ink` value (`--value-size`, `--value-weight`; zero specificity, so a page can still enlarge a headline value such as a status). For other markup add `.detail-value` to the value. Labels are scaffolding people read once, so they stay quieter than their values; the eye should land on the data.
- `.form-input`: 42px, 1px `--border`, `--radius-input`, `--paper` fill. Hover darkens the border, focus is a brand border plus a 3px `--accent-soft` ring, `aria-invalid="true"` is a red border, disabled is `--cream-deep`. Selects draw their own chevron.
- Group fields with `fieldset.form-section` (legend + `.form-grid`, two columns, one below 640px), add `.form-hint` for examples and finish with `.form-actions` holding one `btn-primary` (full width on phones).
- Use real labels and example placeholders, never vague ones ("Enter…").
- Field errors go under their field: render `<FieldError id>` (components/FieldError.jsx) and spread `invalidProps(id, message)` (utils/fieldErrors.js) on the input, validate on submit with `noValidate` on the form, focus the first invalid field, and disable the submit button while saving so a form cannot be sent twice.
- Choosing an advisor from a list already loaded on the page uses `AdvisorCombobox` (rule 17); searching every advisor on the server uses `AdvisorSearchBox`. The offering instructor picker reuses the editable combobox for staff suggestions, then lists selected instructors with individual Remove buttons. An instructor without an account can be added by name.

### Cards and panels

- `.card` and `.journey-panel`: `--surface`, 1px `--line`, `--j-radius-panel`, `--j-panel-pad`. A card inside a card is a flat tile (`--j-radius-tile`, 24px padding).
- `.card-sage`, `.card-butter`, `.card-blush`: tinted tiles for highlighted summaries.
- Use cards for independent items people compare, select or open. For related details on one page use section headings, label/value groups and spacing, not a box per value.

### Badges and status chips

| Class | Tone | Use |
| --- | --- | --- |
| `badge-mint`, `journey-chip-done` | `--success-bg` / `--success-fg` | Done, active, processed, passed |
| `badge-butter`, `journey-chip-accent` | `--info-bg` / `--info-fg` | In progress, ready for review |
| `journey-chip-pending` | `--warning-soft` / `--warning-ink` | Pending a decision |
| `badge-coral` | `--danger-bg` / `--danger-ink` | Failed, rejected, cancelled |
| `badge-cloud`, `journey-chip-neutral` | Outlined, no fill | Neutral or unknown states |

Course types are categories, not statuses: use `CourseTypeBadge` (Core `--type-core-*` peach/brown, Elective `--type-elective-*` sage, HUMA `--type-huma-*` amber), the same chip everywhere a course type appears. Chips never wrap onto two lines.

Only these badge classes exist. Workflow statuses take their tone from `statusTone` in `client/src/utils/pendingWork.js` (Ready for Student Review, Ready to Process and Reopened are accent; Pending Approval and Change Request Pending are pending; Schedule Assigned, Processed and Swap Completed are done; anything else keeps its label on a neutral chip). Always show the exact status label.

Course results (Passed, Failed, Unattended, In progress) use `CourseResultBadge`, beside the course code with the grade after it. **In progress** is an icon-plus-text chip, never a spinner.

### Alerts and states

- `.alert-error` and `.alert-success`: tinted tiles with a 3px coloured start edge.
- `LoadingState` shows skeleton rows; `EmptyState` says what happened, what to do next and offers an action.
- A failed request shows an error with **Try again**, never an empty-results message or a zero count.

### Data tables

- `.data-table` inside `.data-table-wrap` (its own panel surface; inside a `.card` the card is the surface). There is no header band: bold 14px `--ink` column titles over a 2px `--line-strong` rule, rows divided by 1px `--line`. In the stacked phone layout each cell's label is bold too.
- **Only clickable rows react to hover.** A row that opens its record is `tr.clickable-row` with an `onClick`: pointer cursor and a `--peach-100` tint on hover and keyboard focus. Keep a real link (`<a class="link-button" href="#<list>/<id>">`) or button on the record's name, with `stopPropagation`, so keyboard users can open it, and `stopPropagation` on any other control in the row. A click that ends a text selection does not open the record (see `StudentResultsTable`). Rows that do nothing get no hover tint. A clickable row has no separate **Open** / **View details** button.
- Put `data-label` on every cell except the row's title cell. Below 960px each row becomes a labelled stack, so nothing scrolls sideways.
- Row actions stay visible in a right-aligned `td.row-actions` (`btn-ghost btn-sm`, destructive `btn-danger btn-sm`); the cell stays a table cell, never `display: flex`. An empty actions cell is hidden in the stacked phone layout.
- Table actions such as **Export to CSV** sit in a right-aligned toolbar directly above the table, not in the page header or the filters.
- `.cell-ref` wraps long machine references; `.cell-nowrap` keeps names and amounts on one line. `.link-button` is a text button for a record's name.
- Selectable master lists use `.pick-row` (`aria-pressed="true"` gives the accent tint and border).

### Record details (rule 12)

A record opened from a list gets its own address, `#<list>/<id>` (for example `#students/<userId>`, `#extraHoursFinance/payment/<id>`), through `useDetailRoute(base)` in `hooks/useDetailRoute.js`. The list and its details are the same page component, so search, filters, page and tab survive; App routes the list and its details with `isRoute(page, base)` from `utils/navigation.js`. `open(...parts)` pushes the address; `close()` goes Back to the list when you came from it (restoring scroll) and otherwise replaces the address, so Back never loops. When the details need the record itself, `useRecordById(id, loadedRow, fetchRecord)` uses the row already in the list or fetches it for a direct link. The page shows one top `BackLink` (**Back to results**) while details are open; detail components don't render their own. Keep side-by-side views (course offerings) on wide screens and show only the details at narrow widths.

### Toolbars, tabs and filters

- `.journey-pill`: a toolbar choice; `aria-pressed="true"` shows the `--accent-soft` fill, brand border and bold text. `.journey-pill-outline` adds a border.
- `SectionTabs`: underline tabs; the current tab (`aria-current="page"`) has a brand underline. Tabs scroll sideways on phones instead of wrapping.
- Filters: `DirectoryFilters` combines search and two frequently used filters in the toolbar, the full set in `FilterDrawer` (**All filters**, **Clear all**, **Show N results**; side sheet on desktop, bottom sheet on phones), and active filters as removable `FilterChips`. The student and extra-hours request directories use it.

### Dialogs

Never use `window.confirm`. Use `useConfirm()` + `ConfirmDialog`: state the consequence, make the confirming button destructive when it is. Dialogs are for short, focused tasks; long forms get a page. A short form in a dialog uses the shared `Modal` (components/Modal.jsx): it is a `<dialog>`, so focus is trapped, Escape and a backdrop click close it, and the close button has an accessible name. Never build a custom backdrop.

### Timetable

`WeekCalendar` blocks are tinted by session type with a matching start bar: lecture `--sage`, tutorial `--butter`, lab `--blush`. Days off use `--blush`. The timetable prints. The slot-change preview uses this same calendar with current/proposed labels and a separate exact time and room summary. Its calendar scrolls independently on narrow screens and can receive keyboard focus.

### Sign-in

`LoginPage.jsx` + `LoginPage.css`: a peach brand panel (`--nav-bg`) beside the form on desktop, stacked above it below 720px. Keep the login introduction.

### Print

`.no-print` and the navigation are hidden when printing. Transcripts and calendars must stay readable in print, including statuses in grayscale.

### Icons

There is no icon package. Icons are inline SVG line icons (24px viewBox, `currentColor` stroke, round caps) such as the `BackLink` chevron. Keep one family and consistent sizes, give icon-only controls an accessible name and tooltip, and never use emoji as icons. Adding an icon package such as Lucide needs team sign-off.

Icon-only controls use `IconButton` (`icon` = `refresh`, `edit`, `check`; `label` is the tooltip and accessible name; `busy` spins a refresh icon while loading; `size="sm"` for rows). Destructive actions keep a text button. The notifications bell is `NotificationBell` in the navigation: fixed top-right from 1200px, in the top bar below it.

## UI rules

Recurring rules for the whole site. Apply them to shared components first, then check every page and role. Numeric sizes, the five-item notification preview, category colours and the schedule-overlay treatment are project choices, not universal standards.

**Direction:** compact, readable and well distributed. Reduce wasted space while keeping related information grouped and controls easy to use.

### Layout and hierarchy

1. **One clear page identity.** Use a prominent, specific title. Remove the repeated logged-in role badge and generic description subtitle. Keep role information where it is useful: navigation, required profile fields and audit records. Keep useful instructions, errors, empty states and the login introduction.
2. **Use the space deliberately.** Group identity, status and actions into a compact header. Keep a record's title and its status close rather than at opposite ends of a wide row. Use responsive columns for related profile fields and let dense tables use the available width. Don't stretch short content or add filler.
3. **Give information a structure.** Replace document-like paragraphs with short sections, label/value groups and concise summaries. Personal identity, academic information, schedule status and advising details are separate groups. Show advising groups only where the requirements allow them.
4. **Fit the task, not a fixed template.** Use a compact list to choose a record, a structured page to read its details and a calendar for timing. Reuse the shared headers, table toolbars, fields, badges and action groups so the same task feels the same everywhere.

*Check:* Is the page's purpose obvious from its title? Are related values close? Does the layout survive long names, empty records and narrow screens?

### Type and spacing

5. **Shared type scale.** Use Source Sans 3 and the scale in [Typography](#typography). Tune it once in the tokens.
6. **Values lead; labels support them.** A small, muted, semibold 13px label, then a larger 16px `--ink` value with a small gap, so the eye lands on the data. Table column titles are 12px uppercase muted headings, and row text is regular weight with only the row's identifier bold. Form labels stay dark because people read them as instructions. Keep muted text at readable contrast (`--muted` on `--surface`). Keep units, currency, term and date context with the value. Use semantic markup (`dl`/`dt`/`dd`) for static details. Right-align numeric columns with `.cell-num`.
7. **Small spacing scale.** 4, 8, 12, 16, 24 and 32px. Smaller gaps inside a field or record, larger between sections. Reduce oversized title-to-status gaps and tall headers before shrinking text or controls.
8. **Records stay readable at every size.** Let important names wrap. Put supporting metadata under the main value and keep status chips near the record's identity. At narrow widths stack meaningful groups instead of shrinking the desktop layout. When truncating, keep essential content available without a hover-only tooltip.

*Check:* Can you tell each label from its value instantly? Do repeated records align? Are statuses readable in print?

### Navigation and actions

9. **Back means the previous page.** Return to the actual previous in-app page and restore its search, filters, selected tab, pagination and scroll position. In a multi-step flow, return to the previous step with entered data intact. Keep one shared Back position at the top, with a contextual label when it explains the destination.
10. **Handle exceptional journeys.** For a direct link with no usable in-app history, go to a safe parent page and name it accurately. Never loop through sign-in or OAuth callbacks, or return to a submitted action that would resubmit data. Handle completed forms and unsaved edits consistently. Browser Back must keep working too.
11. **Actions on the right, within their scope.** Page actions right-aligned in the page header, table actions in the toolbar above the table (for example payment-history CSV export at the table's top right), section actions inside their section. One clear primary action per context. Back stays in the shared position.
12. **Use the right detail destination.** Record details that open below their list should open on a dedicated in-app page in the same tab. Keep useful side-by-side views, such as course offerings on wide screens; at narrow widths open a detail page instead of placing details under a long list. Dropdowns, field errors and nested form rows are not affected.
13. **Clickable records are discoverable.** Make the whole student record the click target and remove its redundant **Open** button. Keep a real link on the name for keyboard users, with visible focus and a hover cue. Independent controls in the row must not trigger navigation. Preserve text selection.

*Check:* Open a record from a filtered list, go Back, then repeat from a direct link and on mobile. Each action should clearly belong to what it changes.

### Forms and selection

14. **One step at a time.** Split complex work into sequential views. Creating a course offering has four steps: Term and course; Instructors; Lectures, tutorials and labs; Review and create. A step indicator at the top shows every step name, the current position and completed steps. Drop numbered form-section headings.
15. **Preserve progress and validate locally.** **Next** validates the current step and moves on; **Back** keeps entered values. Show specific errors beside their fields, with a summary when useful, and focus the first error. Create only after the final review. Revalidate dependent choices when a term or course changes, and prevent duplicate submissions.
16. **Separate Add session from Add group.** A session belongs to a group; a group belongs to the offering. Use explicit labels and different container levels: **+ Add session to group 1** compact and right-aligned inside the group, **+ Add lecture group** in the section toolbar. Never two identical full-width outline buttons. The same applies to tutorials and labs.
17. **Search long option lists.** Advisor and instructor pickers are editable comboboxes with name and email filtering, visible selected values and explicit selection. Support arrow keys, Enter to select and Escape to dismiss without changing the selection. Explain no matches and loading failures.

*Check:* Complete the wizard, go Back twice, change the term and trigger an error. Values, dependent choices and step state should still make sense.

### Colour and icons

18. **Reuse the palette.** Background `#fbf4ed`, surface `#fffdfa`, primary `#a44517`, text `#382318`, muted text `#654b3a`. Category, state and interaction colours come from shared semantic tokens with readable pairs.
19. **Separate categories from statuses.** Course types are Core, Elective and HUMA, shown as labelled chips: Core warm peach/brown, Elective sage green, HUMA amber, identical wherever course types appear. Passed, Failed, In progress and workflow states use the status system in [Badges and status chips](#badges-and-status-chips). A category colour must never imply success or failure.
20. **Show before and after on one schedule.** Keep unchanged sessions visible. Overlay the old position as **Current – removed if approved** (amber, dashed border) and the new one as **Proposed – added if approved** (green, solid border). Add a legend and the exact day, time and room. Show overlaps visibly and say that the actual schedule has not changed yet.
21. **Icons where they help recognition.** One family, consistent sizes. Bell, search, close, download and chevrons may be compact icon controls with accessible names and tooltips. Keep text for primary, destructive and unfamiliar actions. Show **In progress** as an icon-plus-text chip, not a spinning loader.

*Check:* Can categories, statuses and proposed changes be understood in grayscale and without icons?

### Live state

22. **Notifications stay current and unobtrusive.** A top-right bell opens a compact dropdown with the latest five items, newest first, timestamps, read state, **View all** and **Mark all as read**. Updates arrive automatically, with no refresh button or page reload. Opening the dropdown does not mark everything read.
23. **Feedback and access are accurate.** The dropdown, inbox and count agree. **Mark all as read** applies to every owned unread item, not just the preview. Show loading, empty and error states; a failed update is not a known zero. Never steal focus when updates arrive. Permissions are enforced on the server, and each role sees only what applies to it.

## UX principles

Good UI is a series of decisions you can defend. Make the next step obvious and every exception intentional.

- **Work method:** understand the current flow, propose at least two options with trade-offs, decide and say why, build with the shared components, then test real states and scenarios. Don't remove a required feature to make a design cleaner. A requirement copied as-is is not a design brief: state the user, their goal and what they must know at each step.
- **Hierarchy:** decide what deserves attention first. Put key metadata in a line under the title, group "what you need to know" facts, and give one clear call to action. Avoid generic "quick action" links.
- **One primary action per area.** Secondary actions are ghost buttons; destructive actions are clearly different.
- **Progressive disclosure:** show the most-used controls first and put the rest one step away. Hide complexity, not capability.
- **Modal or page:** a dialog for a short confirmation with the consequence stated; a full page for long or complex forms.
- **Row actions** are always visible and reachable by keyboard and touch, never hover-only.
- **Every state is designed:** default, loading, success (with where to find the result), empty (what happened and what to do next) and error or conflict (what happened and how to recover).
- **Time-based data:** a list for precise details and what happens next, a calendar or timeline for sequence and timing.
- **Responsive:** adapt the layout, not just its width. On phones, summaries move above fields and the primary action spans the full width.
- **No AI slop:** no stock hero-plus-three-cards layouts, frosted glass or `backdrop-filter`, gradient or glowing buttons, emoji icons, decorative blobs or filler copy. Remove before you add. When a design is called "off", name each specific problem, fix it and list what changed.
- **Follow a given reference exactly** and never copy another product's or designer's work.

## Acceptance pass

Before calling UI work done, check every affected role and page at desktop (1440px) and narrow (390px) widths:

- [ ] Page title is specific; no repeated role badge or filler subtitle.
- [ ] Labels and values are clearly distinct; related values sit together.
- [ ] Actions sit in their scope, with one primary action per area.
- [ ] Back returns to the previous page with its state; direct links have a safe parent.
- [ ] Details open in the right destination; clickable records work by mouse and keyboard.
- [ ] Keyboard focus is visible everywhere and nothing depends on hover alone.
- [ ] Long names, empty records, loading, error with retry, empty results and success feedback all look right.
- [ ] Nothing relies on colour alone; statuses read in grayscale and print.
- [ ] No horizontal page scroll; tables stack below 960px.
- [ ] Only shared tokens and components are used; no one-off CSS or hardcoded values.
- [ ] Transcripts and calendars print cleanly.
- [ ] `npm run lint` in `client/` passes.
