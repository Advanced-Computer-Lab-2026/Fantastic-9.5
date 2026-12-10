# Schedule Copilot — implementation plan (Sprint 3 extra feature)

This plan is meant to be followed almost word for word. Every file, endpoint, data shape, rule and message is decided here.
Read `docs/AGENTS.md` and `docs/design.md` first; their rules still apply (layering, `{ ok, data }` responses, errors from
`utils/errors.js`, tokens only, loading/empty/error states, no new npm packages, models are add-only).

## 1. What the feature is

Building an advising student's schedule is the hardest manual workflow in the app (#57, #58, #62–#81). The advisor picks
mandatory and elective courses, checks credit hours, then assigns lecture/tutorial/lab groups one by one while avoiding clashes
and full groups. **Schedule Copilot** builds complete, valid schedule options for the advisor, explains the trade-offs with an
LLM, and applies the chosen option to the draft in one atomic step. It also lets students write their preferences in plain
language and get structured preferences back.

Design principle (say this at the demo): **code decides, AI explains.** A deterministic engine builds and ranks options and the
app's own validation (`collectValidationIssues`) checks every one. The LLM only (a) turns free text into structured preferences
that a person confirms and (b) writes explanations. The AI can never create an invalid schedule.

### User stories

| # | As a | I can |
|---|---|---|
| C1 | Advising student | describe my preferences in my own words and get structured preferences (AI) that I review and add before saving |
| C2 | Advisor / Coordinator | see the constraints Copilot will use — the student's ranked preferences and constraints the AI read from the student's note — and switch any off |
| C3 | Advisor / Coordinator | generate up to 3 complete, valid schedule options for an advising student's draft |
| C4 | Advisor / Coordinator | compare the options (hours, days on campus, earliest/latest class, gaps, preferences met and missed, timetable) with an AI explanation of the trade-offs |
| C5 | Advisor / Coordinator | apply one option to the draft atomically (seats claimed/released in one transaction) and keep editing with the existing tools |
| C6 | Advisor / Coordinator | see exactly why no valid option exists and what to do next |
| C7 | Coordinator | view Copilot activity: every run, its outcome, how often options are applied, how much advisors changed afterwards, and each run's details |

## 2. Who does what

Two people, file-level ownership so there are no merge conflicts. **Person A** = Sagy, **Person B** = teammate.

| Area | Owner |
|---|---|
| Phase 0 scaffold (model, constants, env, mounts, empty route files) | A |
| LLM gateway `llm.service.js`, prompts and AI validation `copilotAi.service.js`, `scripts/checkLlm.js` | A |
| C1 student preference assistant (server + client) | A |
| C7 Copilot activity (server + client) | A |
| README / AGENTS.md / design.md updates | A |
| Engine `copilotEngine.js` (pure), `copilot.service.js`, `copilot.controller.js`, `copilot.routes.js`, `middleware/copilotValidation.js` | B |
| C2–C6 advisor UI (`CopilotPanel` etc.) and the change in `AdvisingScheduleBuilder.jsx` | B |
| Demo seed script `scripts/seedCopilotDemo.js` | B |

### Branches

`main` is the base (`development` is 34 commits behind and unused now).

1. Integration branch: `feature/schedule-copilot` (already created off `main`). A commits Phase 0 there and pushes.
2. A works on `feature/schedule-copilot-ai` and B on `feature/schedule-copilot-engine`, both branched from `feature/schedule-copilot` **after Phase 0 is pushed**. PRs go into `feature/schedule-copilot`.
3. The final PR goes from `feature/schedule-copilot` into `main`.

Commit names: `feat(copilot): …`, `test(copilot): …`, `docs(copilot): …`.

### Order of work

| Phase | A | B |
|---|---|---|
| 0 (A, ~2 h, must land first) | Section 4 scaffold | — (read this plan, the advising services and the builder) |
| 1 (parallel) | `llm.service.js`, `copilotAi.service.js`, `checkLlm.js`, C1 | `copilotEngine.js` + engine tests, `copilot.service.js` (with AI calls behind the functions A exports — until A merges, import them as-is; they exist as stubs from Phase 0) |
| 2 (parallel) | C7 server + page (reuses B's `CopilotOptionCard` read-only; build the page shell first) | C2–C6 UI, apply flow, seed script |
| 3 (together) | Docs, demo rehearsal | Bug fixes, acceptance checklist (section 12) |

## 3. Free LLM setup (no payment)

Providers are tried in order; if one fails (timeout, 429, 5xx, bad JSON) the next is used. All three speak the OpenAI
chat-completions format, so plain `fetch` (Node 24) is enough — **no SDK, no new package**.

| Provider | Key from | Endpoint | Default model (override in env) |
|---|---|---|---|
| Groq | https://console.groq.com/keys | `https://api.groq.com/openai/v1/chat/completions` | `openai/gpt-oss-20b` |
| Gemini | https://aistudio.google.com/apikey | `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` | `gemini-2.5-flash` |
| OpenRouter | https://openrouter.ai/keys | `https://openrouter.ai/api/v1/chat/completions` | `openrouter/free` |

Model names change. At setup, list the live models and set the env var if a default no longer exists:
`curl -H "Authorization: Bearer $GROQ_API_KEY" https://api.groq.com/openai/v1/models` (same path `/models` for the other two
base URLs). Then run `node scripts/checkLlm.js` (section 6.3) — it must print `OK` for at least one provider before the demo.

New `server/.env` entries (add to the README `.env` block, under a `# Schedule Copilot (free LLM providers)` comment):

```
LLM_PROVIDER_ORDER=groq,gemini,openrouter
GROQ_API_KEY=
GROQ_MODEL=
GEMINI_API_KEY=
GEMINI_MODEL=
OPENROUTER_API_KEY=
OPENROUTER_MODEL=
LLM_TIMEOUT_MS=12000
```

A provider without a key is skipped. With no keys at all, the AI parts return "unavailable" and everything else still works.

**Privacy rule:** never send names, emails, student IDs or user IDs to a provider. Send course codes, credit hours, days, times
and the student's own preference text only after `redactText` (section 6.2).

## 4. Phase 0 scaffold (A)

### 4.1 Constants — append to `server/src/constants/academicRules.js`

```js
// Schedule Copilot (Sprint 3). Engine limits, scoring weights and AI limits.
export const COPILOT_MAX_OPTIONS = 3;
export const COPILOT_MAX_COURSE_SETS = 12;
export const COPILOT_MAX_OPTIONAL_CANDIDATES = 8;
export const COPILOT_SEARCH_NODE_LIMIT = 200000;
export const COPILOT_RUN_TTL_MINUTES = 30;
export const COPILOT_GENERATE_PER_HOUR = 15;   // per staff user
export const COPILOT_INTERPRET_PER_HOUR = 15;  // per user (student assistant and note reading)
export const COPILOT_INTERPRET_MAX_CHARS = 500;
export const COPILOT_MAX_INTERPRETED_ITEMS = 10;
export const COPILOT_NOTE_CONSTRAINT_WEIGHT = 3;
export const COPILOT_WEIGHTS = { hoursUsed: 4, curriculum: 0.3, freeDay: 1.5, gapHour: -0.5, keptSlot: 0.5 };
export const COPILOT_CONSTRAINT_SOURCES = ['preference', 'note'];
export const COPILOT_OPTION_TAGS = ['bestMatch', 'mostHours', 'mostCompact'];
export const COPILOT_RUN_OUTCOMES = ['applied', 'notApplied', 'noOptions']; // derived on read, never stored
```

Preference weight for a ranked preference at 0-based index `i` is `Math.max(1, 10 - i)` (computed in the engine, not a constant).

### 4.2 Model — `server/src/models/CopilotRun.js`

```js
import mongoose from 'mongoose';
import { COPILOT_CONSTRAINT_SOURCES, COPILOT_OPTION_TAGS, PREFERENCE_KINDS, ROLES, SLOT_TYPES, WEEK_DAYS, MINUTES_PER_DAY } from '../constants/academicRules.js';
const { ObjectId } = mongoose.Schema.Types;

// One Copilot generation for an advising student's draft (C3–C7). Append-only history: options are a
// snapshot so the record stays readable if offerings change later. Outcome is derived, never stored:
// appliedAt → applied, no options → noOptions, otherwise notApplied.
const constraintSchema = new mongoose.Schema({
  key: { type: String, required: true },                 // 'pref-0', 'note-2'
  source: { type: String, enum: COPILOT_CONSTRAINT_SOURCES, required: true },
  priority: { type: Number, min: 0, default: null },     // preference index; null for note constraints
  kind: { type: String, enum: PREFERENCE_KINDS, required: true },
  day: { type: String, enum: WEEK_DAYS },
  startMinute: { type: Number, min: 0, max: MINUTES_PER_DAY },
  endMinute: { type: Number, min: 0, max: MINUTES_PER_DAY },
  course: { type: ObjectId, ref: 'Course' },
  courseCode: { type: String },
  groupNumber: { type: Number, min: 1 },
  quote: { type: String, maxlength: 200 },               // note text the AI based it on
  enabled: { type: Boolean, default: true },
}, { _id: false });

const sessionSnapshot = new mongoose.Schema({ day: String, startMinute: Number, endMinute: Number, room: String }, { _id: false });
const slotSnapshot = new mongoose.Schema({ slotId: ObjectId, type: { type: String, enum: SLOT_TYPES }, groupNumber: Number,
  sessions: [sessionSnapshot] }, { _id: false });
const optionCourseSchema = new mongoose.Schema({
  course: { type: ObjectId, ref: 'Course', required: true }, offering: { type: ObjectId, ref: 'CourseOffering', required: true },
  code: String, name: String, creditHours: Number,
  role: { type: String, enum: ['mandatory', 'locked', 'kept', 'optional'], required: true },
  extraHoursRequest: { type: ObjectId, ref: 'ExtraHoursRequest', default: null },
  slots: [slotSnapshot],
}, { _id: false });

const optionExplanationSchema = new mongoose.Schema({
  optionId: String, summary: { type: String, maxlength: 400 }, tradeOffs: [String],
}, { _id: false });

const optionSchema = new mongoose.Schema({
  optionId: { type: String, enum: ['A', 'B', 'C'], required: true },
  tags: [{ type: String, enum: COPILOT_OPTION_TAGS }],
  score: { type: Number, required: true },
  courses: [optionCourseSchema],
  summary: {
    creditHours: Number, daysOnCampus: Number, freeDays: [String], earliestStart: Number, latestEnd: Number, gapMinutes: Number,
    met: [String], missed: [String], notApplicable: [String],   // constraint keys
  },
  warnings: [String],
}, { _id: false });

const copilotRunSchema = new mongoose.Schema({
  student: { type: ObjectId, ref: 'User', required: true },
  term: { type: ObjectId, ref: 'AcademicTerm', required: true },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  createdByRole: { type: String, enum: ROLES, required: true },
  draftVersion: { type: Number, min: 0, required: true },
  settings: { keepExistingCourses: { type: Boolean, default: true } },
  constraints: [constraintSchema],
  options: [optionSchema],
  noOptionReasons: [String],
  search: { courseSetsTried: Number, nodesVisited: Number, truncated: Boolean, durationMs: Number },
  explanation: {
    source: { type: String, enum: ['ai', 'unavailable'], default: 'unavailable' },
    provider: { type: String, default: null }, model: { type: String, default: null },
    overview: { type: String, maxlength: 600, default: '' },
    perOption: [optionExplanationSchema],
  },
  warnings: [String],                                     // engine warnings for the whole run (e.g. search truncated)
  appliedOptionId: { type: String, default: null },
  appliedAt: { type: Date, default: null },
  appliedBy: { type: ObjectId, ref: 'User', default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

copilotRunSchema.index({ student: 1, term: 1, createdAt: -1 });
copilotRunSchema.index({ createdAt: -1 });
export const CopilotRun = mongoose.model('CopilotRun', copilotRunSchema);
```

### 4.3 Stubs and mounts

- `server/src/services/llm.service.js` exporting `export async function completeJson() { throw new AppError('The AI assistant is not configured.', 503); }` (A replaces it in Phase 1).
- `server/src/services/copilotAi.service.js` exporting `interpretPreferenceText`, `explainOptions` with the signatures in section 6.2, each throwing the same 503 for now.
- `server/src/routes/copilot.routes.js` and `server/src/routes/copilotActivity.routes.js`: `const router = Router(); export default router;`
- `app.js`: import both and mount before `notFoundHandler`:
  `app.use("/api/copilot", copilotRoutes);` and `app.use("/api/copilot-activity", copilotActivityRoutes);`
- README `.env` block (section 3). Commit `feat(copilot): scaffold model, constants and routes`, push.

## 5. Engine (B) — `server/src/services/copilotEngine.js`

Pure module: no Mongoose, no I/O, deterministic. Everything the service needs to know is in the input.

### 5.1 Input

```js
generateOptions({
  courses: [{
    courseId, offeringId, code, name, creditHours,
    role: 'mandatory' | 'locked' | 'kept' | 'optional',
    recommendedSemester,            // number or null
    extraHoursRequest,              // id or null (locked entries)
    fixedSlots,                     // { lecture?, tutorial?, lab? } slotIds — only for 'locked' entries that already have groups
    currentSlots,                   // { type: slotId } currently held in the draft (for stability bonus and seat check)
    requiredTypes: ['lecture', 'tutorial', ...],
    groups: { lecture: [{ slotId, groupNumber, sessions: [{ day, startMinute, endMinute, room }], remaining }], tutorial: [...], lab: [...] },
  }],
  constraints: [/* enabled constraints only, shape of constraintSchema */],
  allowance: { allowedHours /* number | null */, extraHours },
  settings: { keepExistingCourses },
  weekDays: WEEK_DAYS,
})
// returns { options: [Option], reasons: [string], warnings: [string], stats: { courseSetsTried, nodesVisited, truncated } }
```

A group is **available** for a course when `sessions.length > 0` and (`remaining > 0` or `slotId === currentSlots[type]`).

### 5.2 Course sets

1. `required` = all `mandatory` + all `locked` + (`settings.keepExistingCourses` ? all `kept` : none).
2. `budget` = `allowedHours === null ? null : allowedHours + extraHours`.
3. If `budget !== null && hours(required) > budget` → return no options with reason
   `"The required courses need ${h} credit hours but only ${budget} are allowed. Request a mandatory-course removal${probation ? '' : ' or extra hours'} first."`
   (the service passes `onProbation` inside `allowance` for this wording).
4. If `budget === null`: only the required set is used; add warning `"No credit-hour allowance is defined for this semester, so Copilot only placed required courses."`
5. Optional candidates = `optional` courses sorted by `recommendedSemester` ascending (null last), then `code`; keep the first `COPILOT_MAX_OPTIONAL_CANDIDATES`.
6. Enumerate subsets of candidates by DFS whose total hours fit in `budget - hours(required)`. Keep only **maximal** subsets (no other candidate still fits). Always include the empty subset if no candidate fits.
7. Set score = `hours(subset) + Σ COPILOT_WEIGHTS.curriculum * max(0, 10 - recommendedSemester)`. Keep the best `COPILOT_MAX_COURSE_SETS` (tie-break: sorted codes joined, ascending). Each course set = `required ∪ subset`.

### 5.3 Group assignment per course set

1. Per course, build **combos**: the cartesian product of available groups for each required type (`fixedSlots` force a single choice). Drop combos where the course's own sessions overlap (`sessionsOverlap` from `utils/timetable.js`).
2. A course with zero combos makes the set infeasible. If it is `mandatory` or `locked`, record a reason:
   - no available group for a type → `"${code} has no ${type} group with free seats. Join the waitlist or ask the Coordinator for a seat."`
   - all combos self-clash → `"${code}'s groups always clash with each other. Ask an Administrator to check the offering."`
3. Order courses by number of combos ascending, then DFS: pick a combo, skip it if any session overlaps an already placed meeting, recurse. Count every visited node; stop at `COPILOT_SEARCH_NODE_LIMIT` and set `truncated = true` (add warning `"Copilot checked the first 200,000 combinations; there may be other valid options."`).
4. At each complete assignment compute the score (5.4) and keep the best 3 for this set.
5. If a set containing all mandatory courses yields no assignment, find the first pair of required courses where every combo of one clashes with every combo of the other and record `"${a} and ${b} cannot be timetabled together without a clash."`; if no single pair explains it: `"The required courses cannot be timetabled together without a clash."`.

### 5.4 Scoring

```
score = Σ constraintScore
      + (budget ? COPILOT_WEIGHTS.hoursUsed * hours / budget : 0)
      + Σ optional courses COPILOT_WEIGHTS.curriculum * max(0, 10 - recommendedSemester)
      + COPILOT_WEIGHTS.freeDay * (number of weekDays with no meeting)
      + COPILOT_WEIGHTS.gapHour * (total idle hours between the first and last meeting of each day)
      + COPILOT_WEIGHTS.keptSlot * (slots equal to currentSlots)
```

`constraintScore = weight * s`, `weight = source === 'preference' ? Math.max(1, 10 - priority) : COPILOT_NOTE_CONSTRAINT_WEIGHT`, and `s ∈ [-1, 1]`:

| kind | s |
|---|---|
| `dayOff` | +1 if no meeting on `day`, else −1 |
| `avoidedDay` | +1 if no meeting on `day`, else −1 |
| `preferredDay` | +1 if at least one meeting on `day`, else −1 |
| `avoidedTimeRange` | +1 if no meeting (on `day`, or any day when `day` is empty) overlaps the range, else −1 |
| `preferredTimeRange` | `2f − 1`, `f` = share of relevant meetings fully inside the range (no relevant meetings → not applicable, s = 0) |
| `preferredGroup` | course not in the set → not applicable (0); +1 if any assigned slot of the course has `groupNumber`, else −1 |

A constraint is **met** when `s > 0`, **missed** when `s < 0`, **notApplicable** when it does not apply.

### 5.5 Picking and labelling options

1. Pool all kept assignments, sort by score desc, then hours desc, then days on campus asc, then a signature string (sorted `code:slotIds`) asc — fully deterministic.
2. Accept an assignment if it differs from every accepted one in its course set **or** in at least 2 slots. Stop at `COPILOT_MAX_OPTIONS`.
3. Name them `A`, `B`, `C` in order. Tags: `bestMatch` on A; `mostHours` on the option with the strictly highest hours (if not all equal); `mostCompact` on the option with the most free days, then fewest gap minutes (if unique).
4. Summary: `creditHours`, `daysOnCampus`, `freeDays` (day names), `earliestStart`, `latestEnd` (minutes), `gapMinutes`, `met`/`missed`/`notApplicable` (constraint keys).

### 5.6 Engine tests — `server/tests/copilotEngine.test.js` (B)

Build small fixtures by hand (like `tests/seatManagement.test.js`). Required cases:
1. Mandatory course always included; optional courses fill up to the budget and no further.
2. A full group is never used unless the student already holds it.
3. Clashing groups are never combined; a clash-free combination is found when one exists.
4. `dayOff thursday` ranks a Thursday-free option first.
5. Required hours over budget → no options, the exact reason text.
6. Mandatory course with every tutorial group full → no options, the waitlist reason.
7. Two mandatory courses that always clash → the pair reason.
8. Same input twice → identical output (determinism).
9. Options are distinct (rule 5.5.2) and at most 3.
10. Node limit reached → `truncated: true` and the warning.

## 6. AI layer (A)

### 6.1 `server/src/services/llm.service.js`

```js
// completeJson({ system, user, maxTokens = 800, temperature = 0.2 }) → { data, provider, model, latencyMs }
```

- Reads `LLM_PROVIDER_ORDER` (default `groq,gemini,openrouter`); skips providers without a key.
- For each provider: `POST {baseUrl}/chat/completions` with `Authorization: Bearer <key>`, body
  `{ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature, max_tokens: maxTokens, response_format: { type: 'json_object' } }`.
  OpenRouter also gets headers `HTTP-Referer: http://localhost:5173` and `X-Title: GUC Scheduling`.
- `signal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS) || 12000)`.
- Parse `choices[0].message.content`; if `JSON.parse` fails, take the substring from the first `{` to the last `}` and parse again; if that fails, treat it as a provider failure.
- Any HTTP error, timeout or parse failure → `console.warn('[llm]', provider, reason)` (never log keys or prompt text) and try the next provider.
- All failed / none configured → `throw new AppError('The AI assistant is unavailable right now. You can continue without it.', 503)`.
- Export `rateLimit(userId, bucket, perHour)`: in-memory `Map` of timestamps; over the limit → `throw new AppError('You have used the AI assistant a lot in the last hour. Try again in a few minutes.', 429)`.
- Tests `server/tests/llm.test.js` (mock `globalThis.fetch` with `t.mock.method`): first provider 500 → second used; timeout → next; invalid JSON then recovered by brace extraction; no keys → 503; rate limit → 429 on the 16th call.

### 6.2 `server/src/services/copilotAi.service.js`

`describeConstraint(constraint)`: the server copy of the client's `describePreference` in
`client/src/utils/preferenceFormat.js` (same sentences, e.g. "Desired day off: Thursday", "Avoided time: Tuesday 08:00 – 12:00",
"Preferred group: CSEN 401, group 2"). Export it; `explainOptions` and B's service use it.

`redactText(text)`: removes email addresses, sequences of 7+ digits and student-ID patterns `\b\d{1,2}-\d{1,5}\b`, replacing them with `[removed]`.

**`interpretPreferenceText({ text, courses, weekDays })`** → `{ items, unmatched, provider, model }`
- `courses` = `[{ id, code, name, groups: [numbers] }]` the student can be placed in this term.
- In-memory cache (Map, max 100 entries) keyed by `sha256(text + JSON of course codes/groups)`.
- System prompt (exact):

```
You convert a university student's scheduling wishes into structured preferences.
Return only JSON: {"items":[{"kind":"...","day":"...","start":"HH:MM","end":"HH:MM","courseCode":"...","groupNumber":1,"quote":"..."}],"unmatched":["..."]}
Allowed kinds: preferredDay, avoidedDay, dayOff, preferredTimeRange, avoidedTimeRange, preferredGroup.
Days: saturday, sunday, monday, tuesday, wednesday, thursday (the teaching week; there are no Friday classes).
Use day for every kind except preferredGroup. Time kinds need start and end in 24-hour HH:MM; day is optional for them (omit it for "every day").
"Mornings" means 08:00-12:00, "afternoons" 12:00-17:00, "finish by X" means avoid X-21:00, "start after X" means avoid 08:00-X.
preferredGroup needs courseCode and groupNumber from the provided course list only.
quote must be the exact words from the student's text that the item came from.
Put any wish you cannot express with these kinds in unmatched, in a few words. Never invent courses, groups or days. At most 10 items, highest priority first.
```

- User message: `JSON.stringify({ text: redactText(text), courses: courses.map(({ code, name, groups }) => ({ code, name, groups })) })`.
- **Validate every item on the server** and drop invalid ones (add `"Could not use: <quote or kind>"` to `unmatched`): kind allowed; day in `WEEK_DAYS` (required except time kinds and preferredGroup); times match `HH:MM`, `07:00 ≤ start < end ≤ 22:00`; `courseCode` (case- and space-insensitive) maps to a provided course and `groupNumber` is in its groups; `quote` kept only if it is a case-insensitive substring of the original text; remove duplicates; cap at `COPILOT_MAX_INTERPRETED_ITEMS`.
- Output items in the stored preference shape: `{ kind, day?, startMinute?, endMinute?, course? (id), groupNumber?, quote? }`.

**`explainOptions({ options, constraints })`** → `{ overview, perOption: [{ optionId, summary, tradeOffs }], provider, model }`
- Input sent: per option `{ optionId, tags, creditHours, daysOnCampus, freeDays, earliestStart: 'HH:MM', latestEnd: 'HH:MM', gapHours, courses: [{ code, creditHours, groups: 'L1 T2 Lab1' }], met: [descriptions], missed: [descriptions] }`; constraints as plain descriptions (use the same wording as the client's `describePreference`). No student data beyond that.
- System prompt (exact):

```
You help a university academic advisor choose between schedule options that are all already valid.
Explain the trade-offs in plain, neutral English for the advisor. Use only facts from the input. Do not recommend breaking rules.
Return only JSON: {"overview":"max 2 sentences","options":[{"optionId":"A","summary":"max 2 sentences","tradeOffs":["max 3 short points"]}]}
```

- Validate: every `optionId` from the input present exactly once; lengths (overview ≤ 600, summary ≤ 400, ≤ 3 trade-offs of ≤ 160 chars); **hallucination guard**: every token matching `/\b[A-Z]{2,5}\s?\d{3,4}\b/` must be a course code present in the options, otherwise discard the whole explanation and throw the 503 (the caller then stores `source: 'unavailable'`).
- Tests `server/tests/copilotAi.test.js`: invalid kinds/days/times/courses dropped; quote not in text removed; redaction; hallucinated course code → rejected; valid explanation accepted.

### 6.3 `server/scripts/checkLlm.js`

`import 'dotenv/config'`; for each configured provider send `{"ok":true}`-returning prompt using `completeJson` restricted to that provider (export an internal `completeJsonWith(provider, …)` for this) and print `groq: OK (model, 640 ms)` or `groq: FAILED (reason)`. Add `"check:llm": "node scripts/checkLlm.js"` to `server/package.json` scripts.

## 7. Server: Copilot service and API (B)

### 7.1 `server/src/services/copilot.service.js`

Reuse, do not copy: `getContext`, `getDraft`, `allowanceFor`, `mandatoryIds`, `saveEntries` (advisingSchedule.service), `collectValidationIssues` (advisingValidation.service), `getStudentPreferences` (preference.service), `requiredSlotTypes` (utils/scheduleEntries), `explainOptions`, `interpretPreferenceText`, `rateLimit` (A's services).

**`getCopilotContext(studentId, actor)`**
1. `getDraft(studentId, actor)` (enforces Advisor assignment / Coordinator role).
2. Preferences → constraints: `pref-${i}` for each item, `source: 'preference'`, `priority: i`, course resolved to `{ _id, code, name }` for display, `enabled: true`.
3. Returns `{ term, draft: { exists, version, editable }, constraints, note: { text } | null, latestRun: RunDTO | null }` where `latestRun` is the newest run for this student and term created less than `COPILOT_RUN_TTL_MINUTES` ago.

**`readNoteConstraints(studentId, actor)`** (C2)
1. Access check via `getContext`. Rate limit `rateLimit(actor.id, 'interpret', COPILOT_INTERPRET_PER_HOUR)`.
2. No note → `BadRequestError('This student has not written a note.')`.
3. `interpretPreferenceText` with the student's placeable courses (published offerings for the major in the term, as in `preference.service.js#offeringsFor`).
4. Return `{ constraints: items.map((item, i) => ({ key: 'note-' + i, source: 'note', priority: null, ...item, enabled: true })), unmatched, ai: { provider, model } }`.

**`generateRun(studentId, input, actor)`** (C3, C4, C6) — `input = { expectedVersion, keepExistingCourses, constraints }`
1. Rate limit `'generate'`, `COPILOT_GENERATE_PER_HOUR`.
2. `getContext` → no draft: `ConflictError('Create a draft schedule before using Copilot.')`; not editable: `ConflictError('This schedule is no longer an editable draft. Reopen it to use Copilot.')`; version mismatch: `ConflictError('This draft changed in another session. Reload it and try again.')`.
3. Build engine courses:
   - `view = await getDraft(...)`. Roles, first match wins: draft entry with `extraHoursRequest` → `locked` (fixedSlots = its assigned slots); course in `view.mandatoryCourses` (offered mandatory, whether or not already in the draft) → `mandatory`; any other draft entry → `kept`; `view.eligibleCourses` → `optional`. For every course already in the draft, `currentSlots` = its assigned slot ids (read from the raw `schedule.entries`).
   - Load all those offerings once: `CourseOffering.find({ _id: { $in } }).populate('course', 'code name creditHours lectureHours tutorialHours labHours')`.
   - `groups[type]` from `offering.slots` (`remaining = capacity - assignedCount`), `requiredTypes = requiredSlotTypes(offering)`.
4. `allowance = { ...allowanceFor(profile), extraHours: view.creditHours.extra, onProbation }`.
5. `generateOptions(...)` with only `enabled` constraints; measure `durationMs`.
6. **Validate each option** with `collectValidationIssues(profile, term, { entries, bachelorProject: schedule.bachelorProject })`. Drop any option with a `blocking` issue other than `capacity` (seats are checked by the engine and again on apply) and log a `console.warn` — this should never happen. Copy `warning` messages to `option.warnings`.
7. If options exist: `explainOptions` in `try/catch`; on failure keep `explanation.source = 'unavailable'`.
8. Create the `CopilotRun` (snapshot courses with code, name, hours, role and slot sessions) and return the RunDTO with status 201.

**`getRun(runId, actor)`**: load, then `getContext(run.student, actor)` for access (Advisors only their current advisees). Not found → `NotFoundError('This Copilot run could not be found.')`.

**`applyRun(runId, { optionId, expectedVersion }, actor)`** (C5)
1. Load the run and check access as above. Option not found → `BadRequestError('Choose option A, B or C.')`. Already applied → `ConflictError('This option was already applied.')`. Older than `COPILOT_RUN_TTL_MINUTES` → `ConflictError('These options are more than 30 minutes old. Generate new options.')`.
2. `saveEntries(run.student, actor, expectedVersion, mutate)` where `mutate({ profile, term, schedule, session })`:
   - `schedule.__v !== run.draftVersion` → `ConflictError('The draft changed after these options were generated. Generate new options.')`.
   - `entries = option.courses.map(c => ({ offering: c.offering, ...slots by type (slotId), ...(c.extraHoursRequest && { extraHoursRequest: c.extraHoursRequest }) }))`.
   - Re-run `collectValidationIssues(profile, term, { entries, bachelorProject: schedule.bachelorProject }, session)`; any blocking issue except `capacity` → `ConflictError('This option is no longer valid. Generate new options.')` with `details` = the messages.
   - Mark applied in the same session: `CopilotRun.updateOne({ _id: run._id, appliedAt: null }, { $set: { appliedOptionId, appliedAt: new Date(), appliedBy: actor.id } }, { session })`; `modifiedCount !== 1` → `ConflictError('This option was already applied.')`.
   - Return `entries`. `saveEntries` then claims/releases seats atomically (a seat taken meanwhile → its existing "group is now full" ConflictError) and announces freed seats.
3. Return `{ draft: <view from saveEntries>, run: RunDTO }`.

### 7.2 RunDTO (exact shape sent to clients)

```js
{
  id, studentId, term: { id, academicYear, season }, createdAt, createdBy: { id, fullName, role },
  draftVersion, expiresAt, settings: { keepExistingCourses },
  constraints: [{ key, source, priority, kind, day, startMinute, endMinute, course: { _id, code, name } | null, groupNumber, quote, enabled }],
  options: [{ optionId, tags, courses: [{ courseId, offeringId, code, name, creditHours, role,
    groups: [{ type, slotId, groupNumber, sessions }] }], summary: { creditHours, daysOnCampus, freeDays, earliestStart, latestEnd, gapMinutes, met, missed, notApplicable }, warnings }],
  noOptionReasons, warnings, search: { courseSetsTried, nodesVisited, truncated, durationMs },
  explanation: { source, provider, model, overview, perOption },
  outcome: 'applied' | 'notApplied' | 'noOptions', appliedOptionId, appliedAt
}
```

`groups` uses the same shape `toMeetings` in `client/src/utils/scheduleFormat.js` expects, so the timetable renders directly.

### 7.3 Routes, controller, validation

`copilot.routes.js` (all `requireAuth, requireRole('advisor', 'coordinator')`):

| Method | Path | Controller | Body |
|---|---|---|---|
| GET | `/students/:studentId/context` | `getContext` | — |
| POST | `/students/:studentId/note-constraints` | `readNote` | `{}` |
| POST | `/students/:studentId/runs` | `generate` | `{ expectedVersion, keepExistingCourses, constraints }` |
| GET | `/runs/:runId` | `getRun` | — |
| POST | `/runs/:runId/apply` | `apply` | `{ optionId, expectedVersion }` |

`middleware/copilotValidation.js`: ids are 24-hex ObjectIds; `expectedVersion` non-negative safe integer; `keepExistingCourses` boolean; `constraints` an array of ≤ 30 objects with only the constraint keys, each validated exactly like `preferenceValidation.js` plus `key` (string ≤ 20), `source` in `COPILOT_CONSTRAINT_SOURCES`, `priority` null or integer ≥ 0, `enabled` boolean, `quote` optional string ≤ 200; `optionId` in `['A','B','C']`. Put the cleaned object on `req.validated`. Controllers follow `advisingSchedule.controller.js`: read `req.validated`, call the service, `sendSuccess`.

Tests `server/tests/copilotService.test.js` (mocks as in `seatManagement.test.js`): advisor not assigned → 403; stale version → 409; generate stores a run with 3 options and `explanation.source: 'unavailable'` when `explainOptions` throws; apply with a changed draft → 409; apply twice → 409; apply success calls `saveEntries` with the option entries and keeps `extraHoursRequest` on locked entries.

## 8. Advisor UI (B)

Files: `client/src/api/copilotApi.js` (same `request` helper pattern as `advisingScheduleApi.js`), `hooks/useCopilot.js`, `components/CopilotPanel.jsx`, `components/CopilotConstraintList.jsx`, `components/CopilotOptionCard.jsx`, `components/CopilotNoOptions.jsx`, `components/CopilotPanel.css`.

API functions (`copilotApi.js`, base `/api/copilot`): `getCopilotContextApi(studentId, signal)`,
`readNoteConstraintsApi(studentId)`, `generateCopilotRunApi(studentId, { expectedVersion, keepExistingCourses, constraints })`,
`getCopilotRunApi(runId, signal)`, `applyCopilotOptionApi(runId, optionId, expectedVersion)`.

`useCopilot(studentId, draftVersion)` returns `{ context, loading, error, reload, constraints, toggleConstraint(key),
keepExisting, setKeepExisting, readNote(), readingNote, noteUnmatched, generate(), generating, run, selectedOptionId,
selectOption(id), apply(optionId) → Promise<string | null> (success message or null), applying, actionError }`.
Note constraints returned by `readNote` are merged into `constraints` (replacing earlier `note-*` ones). `generate` sends only
the constraint list as currently shown (with `enabled` flags) and the current `draftVersion`.

### 8.1 Placement in `AdvisingScheduleBuilder.jsx`

- Add `{ id: 'copilot', label: 'Copilot' }` as the **first** entry of `panels`.
- In the Courses step, when `editable`, above "In this schedule", add a compact callout row: text **"Copilot can build complete options from the student's preferences."** and a `btn-ghost btn-sm` **Open Copilot** that calls `setStep('copilot')`.
- `{step === 'copilot' && <CopilotPanel studentId={studentId} draft={data} editable={editable} onApplied={() => { draft.reload(); validation.refresh(); setStep('timetable'); }} />}`.
- `useCopilot` returns the success notice; after apply the builder shows `"Option B applied to the draft. Seats were updated. Check the timetable, then continue as usual."` (pass it up through `onApplied(message)` and show it with the existing `alert-success` area — add an optional `notice` override state in the builder).

### 8.2 `CopilotPanel` layout (inside `.builder-step`, title `h4.builder-step-title` "Copilot")

1. **Constraints** (`CopilotConstraintList`): one row per constraint: checkbox (enabled), the sentence from `describePreference`, and a chip: `journey-chip-neutral` "Preference 1" (priority + 1) or `journey-chip-accent` "From note · AI". Note constraints show the quote under the row in muted text: *From the note: "…"*. If the student has a note and it has not been read: `btn-ghost` **Read the student's note with AI** (busy label "Reading the note…"); unmatched wishes listed under "Copilot could not use:". No preferences and no note → muted text "This student has no preferences. Copilot will still build valid options, ranked by credit hours and a compact week."
2. Checkbox **Keep courses already in the draft** (default on, hint: "Mandatory courses and extra-hours courses are always kept.").
3. `btn-primary` **Generate options** (busy "Building options…"; disabled when not editable, with the muted text "Reopen the schedule to use Copilot." — `LockedNote` is private to the builder, so don't import it). While loading show `LoadingState label="Checking every valid combination…"`.
4. **Results**:
   - Header line: "3 options · checked {courseSetsTried} course combinations in {durationMs} ms" (+ truncated warning).
   - AI overview block: small label **AI summary** (`journey-chip-accent`) and `explanation.overview`; when `source === 'unavailable'`: muted "The AI summary is unavailable right now. The options and their checks are not affected."
   - Option cards (`CopilotOptionCard`) in a grid: `grid-template-columns: repeat(auto-fit, minmax(280px, 1fr))`, `gap: var(--j-gap)`. Below 720px show a `journey-pill` row "Option A / B / C" and only the selected card.
   - Card content (`.card`, flat): title "Option A" + tag chips ("Best match", "Most credit hours", "Most compact"); a `dl` of Credit hours (`18 h`), Days on campus (`4 · Thursday off`), Day span (`08:15–15:45`), Idle time (`1 h 30 min`); "Preferences" list with a text status on each line — **Met** / **Missed** / **Not applicable** (never colour alone); course list `CSEN 401 · L1 T2 Lab1` with `CourseTypeBadge`-style role chips "Mandatory"/"Kept"/"Extra hours"; AI summary + trade-offs bullets; warnings in `alert-error`-style only if present; actions: `btn-ghost` **Preview timetable** (`aria-pressed`) and `btn-primary` **Apply to draft** (only on the selected card; other cards show `btn-ghost`).
   - Preview: full-width `WeekCalendar` under the cards for the selected option: `meetings={toMeetings(option.courses.map(c => ({ offering: c.offeringId, code: c.code, name: c.name, groups: c.groups })))}`, `markDaysOff`.
5. **Apply**: `useConfirm` dialog — title "Apply option B to the draft?", message "The draft's courses and groups will be replaced by this option. Seats for groups no longer used are released and new seats are claimed in one step. Mandatory and extra-hours courses stay.", confirm label "Apply option B". Not destructive styling.
6. **Stale**: if `draft.schedule.version !== run.draftVersion` or `expiresAt` passed, show `alert-error` "The draft changed since these options were generated." with **Generate again**, and disable Apply.
7. **No options** (`CopilotNoOptions`): `EmptyState` title "No valid schedule found", the reasons as a list, then next steps: links/buttons to the builder's **Extra hours** panel and a sentence about waitlists/removal requests as relevant.
8. **Errors**: `alert-error` with the server message and **Try again**; 429/503 messages are shown as given.

Responsive: everything stacks under 720px; primary actions full width on phones (`.form-actions` pattern). Use tokens only; no new colours.

## 9. Student preference assistant — C1 (A)

- Server: `POST /api/preferences/me/interpret` in `preference.routes.js` (`requireAuth, requireRole('student')`, validation: body `{ text }`, string, trimmed length 5–`COPILOT_INTERPRET_MAX_CHARS`). Service `interpretMyPreferences(text, actor)` in `preference.service.js`: `requireAdvisingStudent`, active term with open deadline (same `editable` check, else `ConflictError('The advising deadline has passed, so preferences can no longer be changed.')`), rate limit, `interpretPreferenceText` with `offeringsFor(term._id, profile.major)`. Returns `{ items, unmatched, ai: { provider, model } }`. Writes nothing.
- Client: `interpretPreferencesApi(text)` in `preferencesApi.js`; `hooks/usePreferenceAssistant.js`; `components/PreferenceAssistant.jsx`; in `useSchedulingPreferences.js` add `addItems(items)` that appends rows via `toRow`, skipping exact duplicates of existing items.
- `SchedulingPreferencesPage.jsx`: add a third tab `{ id: 'assistant', label: 'Describe in words' }`. Tab content (`.card`): label "Describe what you need", `textarea` (4 rows, max 500, counter), hint "Example: I work on Tuesday mornings and would like Thursdays off. This text is sent to an AI service, so don't include personal details.", `btn-primary` **Suggest preferences** (busy "Reading…"). Results: checklist (all ticked) of `describePreference` sentences with the quote under each; "Could not use" list; `btn-primary` **Add {n} to my preferences** → `addItems`, switch to the "My preferences" tab and show notice "Added {n} preferences. Check their order, then save." Nothing is saved until the existing **Save preferences**. Disabled when `!canEdit`.

## 10. Copilot activity — C7 (A)

- Server: `copilotActivity.routes.js` → `GET /` and `GET /:runId`, `requireAuth, requireRole('coordinator')`; `copilotActivity.controller.js`; `copilotActivity.service.js`.
  - List query: `search` (student ID or name, via `matchEveryWord` like the other directories, `SEARCH_MAX_LENGTH`), `outcome` (`applied|notApplied|noOptions`), `page` (20 per page). Current term only (`findCurrentTerm`).
  - Response `{ summary: { runs, applied, appliedRate, noOptions, averageMetShare }, items: [{ id, createdAt, student: { id, fullName, studentId }, createdBy: { fullName, role }, optionCount, outcome, appliedOptionId, metShare }], page, totalPages, total }`. `metShare` = met / (met + missed) of the applied option, else of option A; derived.
  - Details: RunDTO + `student` + **change since applying** (derived): compare the applied option's entries with the student's current `Schedule` entries → `{ status: 'keptAsApplied' | 'edited' | 'draftGone', addedCourses: [codes], removedCourses: [codes], changedGroups: [ 'CSEN 401 tutorial 1 → 2' ] }`.
- Client API: `getCopilotActivityApi({ search, outcome, page }, signal)` and `getCopilotActivityRunApi(runId, signal)`; the list hook sends `useDebouncedValue(search.trim())` like `useSlotChangeRequests`.
- Client: `api/copilotActivityApi.js`, `hooks/useCopilotActivity.js`, `pages/CopilotActivityPage.jsx` (+ `.css`), `components/CopilotRunDetails.jsx`. Route `#copilotActivity` and details `#copilotActivity/<runId>` via `useDetailRoute`; in `App.jsx` `if (user.role === 'coordinator' && isRoute(page, 'copilotActivity'))`; nav link `{ page: 'copilotActivity', label: 'Copilot activity' }` in the coordinator Scheduling group after `SCHEDULE_HISTORY_LINK`.
- Page: `BackLink`, `PageHeader` "Copilot activity" (subtitle: the term); four stat tiles (`.card-sage` etc.: Runs, Applied (with %), No valid option, Average preferences met); `InstantSearch` + outcome `journey-pill` filter; `.data-table` (Date, Student, Run by, Options, Outcome chip with text, Preferences met) with `clickable-row` and `data-label`s; details show constraints, options using `CopilotOptionCard` with a `readOnly` prop (no actions), the AI block with provider/model, and the "Since applying" section. Loading, empty ("No Copilot runs this term yet.") and error with **Try again**.
- Tests `server/tests/copilotActivity.test.js`: advisor gets 403; outcome derivation; change-since-applying diff.

## 11. Demo data (B) — `server/scripts/seedCopilotDemo.js`

Follow `scripts/seedSeatManagementDemo.js` exactly: add-only, dry run by default, `--yes` to apply, `--remove` to delete; every record belongs to accounts with prefix `copilotdemo.`; re-running removes its own data first; password `Password123!`; add `"seed:copilot-demo": "node scripts/seedCopilotDemo.js"` to package.json.

1. **copilotdemo.layla** — advising, CS, semester 5, good standing, assigned to `amr.talaat@guc.edu.eg`. Courses of semesters 1–4 passed (`CourseRecord`), except **two** courses that are offered and published in the current term with at least 2 tutorial or lab groups having free seats: those are `failed` (mandatory). Preferences: `dayOff thursday`, `avoidedTimeRange tuesday 08:00–12:00`, `preferredGroup` (first failed course, group 2). Note: "I work at a café on Tuesday mornings and I'd rather finish by 4pm on most days." No draft schedule. → Generates 3 options; the note adds "avoid 16:00–21:00".
2. **copilotdemo.nour** — advising, CS, semester 4, **probation** (allowance 26 h). Failed courses whose total hours exceed 26, all offered: take published current-term CS offerings eligible for semester ≤ 4, largest credit hours first, until the total passes 26. If the offered hours never pass 26, print a warning and skip Nour instead of faking data. → "No valid schedule found" with the credit-hour reason (C6).
3. Print the logins and what to show.

## 11b. Decisions already made (don't reopen them)

- **No new notifications.** Applying an option changes a private draft; the student sees the schedule through the existing review flow (#80).
- **The AI never writes data.** Interpreted preferences are only saved by the student's own **Save preferences**; note constraints apply only to the run they were sent with.
- **No student-facing Copilot.** Students only get the preference assistant (C1).
- **Runs are history.** `CopilotRun` documents are never updated except to record the one application, and never deleted.
- **Copilot never touches requests.** It doesn't create extra-hours, removal or waitlist requests; it only names them as next steps.
- **Engine warnings** (allowance missing, search truncated) are stored in `CopilotRun.warnings` and returned as `warnings` in the RunDTO.

## 12. Acceptance checklist (both, before the final PR)

- [ ] `npm test` in `server/` and `npm run lint` in `client/` pass; new tests from sections 5.6, 6, 7, 10 exist.
- [ ] `npm run check:llm` prints OK for at least one provider; with all keys removed, Copilot still generates options and shows "AI summary unavailable".
- [ ] Generated options always pass the draft validation panel after applying (0 blocking issues apart from processing blockers).
- [ ] Two browser tabs: apply in one, apply in the other → clear 409 message, no double seats.
- [ ] Advisor not assigned to the student → 403 on every Copilot endpoint; students cannot call advisor endpoints; advisors cannot open Copilot activity.
- [ ] Every state designed: loading, empty, no options, error with Try again, stale run, deadline passed (student assistant).
- [ ] 1440px and 390px widths: no horizontal scroll, options stack/switch, primary buttons full width on phones; keyboard focus visible; statuses readable without colour.
- [ ] No names, emails or IDs in LLM requests (check with a temporary `console.log` of the request body, then remove it).
- [ ] README (env + feature section), `docs/AGENTS.md` (a "Schedule Copilot" bullet under Shared building blocks with endpoints, files and tests) updated.

## 13. Demo script (about 4 minutes)

1. Log in as **copilotdemo.layla** → Preferences → **Describe in words**: type "I work on Tuesday mornings and want Thursdays off" → Suggest → show quotes → Add → Save.
2. Log in as **amr.talaat** → Student directory → Layla → Planning → Schedule builder → **Create draft** → **Copilot**.
3. Show constraints; **Read the student's note with AI** → the "finish by 4pm" constraint appears with its quote.
4. **Generate options** → three cards, AI summary, met/missed lines; preview timetables of A and C.
5. **Apply option A** → timetable step, validation shows no blocking issues; change one group manually to show normal editing continues.
6. Open **copilotdemo.nour** → Copilot → Generate → "No valid schedule found" with the exact reason.
7. Log in as **mona.saleh** (Coordinator) → **Copilot activity** → stats, open Layla's run → "Edited since applying: CSEN … tutorial 1 → 2".
8. Close with the principle: the engine and the app's validation decide; the AI reads text and explains.
