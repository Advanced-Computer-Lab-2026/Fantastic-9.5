# AGENTS.md — Fantastic-9.5 (ACL Project)

MERN stack app (MongoDB Atlas, Express, React + Vite, Node). Read this
before touching `client/` or `server/`. This is a 10-person team project —
consistency here matters more than individual style.

## Inviolable Code & UI Rules

1. **Strict File Length Limit:** No file longer than 200 lines. Split
   components, routes, or controllers immediately if they grow past this
   threshold. (Slightly flexible — a file marginally over is okay.)
2. **Encapsulated Data Access:** No direct `mongoose` model calls inside
   Express route handlers, and no `fetch`/`axios` calls inside React
   components. All server data access lives in `services/` (which call
   Mongoose models); all client data access lives in `api/` (a thin fetch
   wrapper per resource). Routes and components only call these layers.
3. **Unified State Management:** Shared, cross-screen, or server-backed
   state goes through React Context + hooks (`src/context/`, `src/hooks/`)
   — not prop drilling, not one-off `useEffect` fetches scattered across
   components. `useState` is fine for component-local UI state only: form
   input values, toggles, modal open/closed, local validation errors.
4. **Consistent Async Error Shape:** Every Express route responds with
   `{ ok: true, data }` on success or `{ ok: false, error: { message, code } }`
   on failure — never a bare object or a raw thrown error. Every client
   `api/` function returns `{ data, error }` (never throws) so components
   can render loading/error/data states without try/catch sprawl.
5. **No Implicit `any`-equivalents:** Avoid untyped, shape-shifting
   objects passed between layers. Define plain-object "shapes" (JSDoc
   `@typedef` or a shared `types.js`) for anything crossing a
   service/controller/component boundary — a request body, an API
   response, a Mongoose lean() result.
6. **Role-Based Security Verification:** Every route that writes or
   modifies data must explicitly check `req.user` (set by the auth
   middleware) and its role/ownership before touching the database. Never
   trust a role or user ID sent in the request body.
7. **Zero Hardcoded Strings:** User-facing text, labels, and error
   messages are sourced from a central `src/constants/strings.js` on the
   client. Server error messages are sourced from
   `server/src/constants/errors.js`. No literal UI copy inline in JSX.
8. **Mandatory UI States:** Every screen/page component must explicitly
   handle `loading`, `error`, `empty`, and `data` — no component that only
   renders correctly on the happy path.
9. **Zero-Tolerance Linting:** Run `npm run lint` in `client/` (and `node
   --check` / lint in `server/` once configured) and confirm zero errors
   before marking any task complete.
10. **Desktop and Mobile:** Design for both. Use responsive CSS
    (flex/grid, relative units), not device-specific branches. Essential
    actions must never depend on hover; keep touch targets at least 44px.
11. **Debounced Search/Filter Inputs:** Any text input that triggers an API
    call on change must debounce at minimum 300ms (via a `useDebounce`
    hook). Never fire a request per keystroke.
12. **Cookies for Auth, Not localStorage:** Auth tokens (JWT) are set as
    `httpOnly` cookies by the server (`cookie-parser` + `jsonwebtoken`),
    never stored in `localStorage`/`sessionStorage`. The client never reads
    or manipulates the token directly.
13. **Environment Variables:** Secrets and environment-specific values
    (`MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, `PORT`) live only in
    `server/.env` (never committed — see `.env.example`). Never hardcode a
    connection string or secret in source.

## Data Flow Contract

Every feature follows this exact flow. No shortcuts.

```
React Component (trigger action / render)
  ↓
Custom Hook (useX) — owns loading/error/data state
  ↓
Client API module (client/src/api/xApi.js) — fetch wrapper
  ↓  HTTP
Express Route (server/src/routes/x.routes.js)
  ↓
Controller (server/src/controllers/x.controller.js) — request/response only
  ↓
Service (server/src/services/x.service.js) — business logic
  ↓
Mongoose Model (server/src/models/X.js)
  ↓
MongoDB Atlas
```

## Folder Structure

Every new file lives inside this structure. Grow it feature-by-feature as
routes/models get built — don't dump everything into `App.jsx` or
`app.js`.

```
Fantastic-9.5/
├── client/
│   └── src/
│       ├── api/            # one file per resource: authApi.js, usersApi.js...
│       ├── components/     # shared, reusable UI (Button, Card, Modal, Spinner...)
│       ├── context/        # React Context providers (AuthContext, etc.)
│       ├── hooks/          # useAuth, useDebounce, useX data hooks
│       ├── pages/          # route-level screens, composed from components/
│       ├── constants/      # strings.js, routes.js
│       ├── assets/
│       ├── App.jsx         # router only — no business logic
│       └── main.jsx
└── server/
    └── src/
        ├── config/         # db.js, env validation
        ├── models/         # Mongoose schemas
        ├── controllers/    # req/res handling, calls services
        ├── services/       # business logic, calls models
        ├── routes/         # express.Router() per resource
        ├── middleware/      # auth.js, errorHandler.js, roleCheck.js
        ├── constants/       # errors.js
        ├── seed/            # npm run seed
        ├── app.js           # express app, middleware, route mounting
        └── server.js        # entrypoint
```

## Development Rules

- ALWAYS run `npm run lint` (client) after rewriting components or hooks.
- Keep controllers thin — request parsing and response shaping only;
  business logic and DB queries belong in `services/`.
- Mount every new route in `app.js` under `/api/<resource>`; don't leave
  routers unmounted.
- **Docs stay in sync:** when a task changes anything documented here or
  in `README.md`, update the doc in the same task — never "later". If
  docs and code disagree, code is the source of truth: fix the doc, then
  mention the fix in your summary.

## Build & Test Commands

- Client dev server: `cd client && npm run dev` (http://localhost:5173)
- Server dev (auto-reload): `cd server && npm run dev` (http://localhost:4000)
- Client lint: `cd client && npm run lint`
- Client production build: `cd client && npm run build`
- Seed the database: `cd server && npm run seed`
- Server health check: `GET /api/health`

## Data Sources

- **Database:** MongoDB Atlas cluster shared by the team. Connection
  string goes in `server/.env` as `MONGO_URI` — never commit it. Copy
  `server/.env.example` and ask a teammate for the real value.
- **Client → API base URL:** configured via `CLIENT_URL`/API base env var;
  don't hardcode `http://localhost:4000` in `api/` modules.

## Design Direction

- Theme: **Sky Clarity** — white surfaces, systemBlue accents, Apple-style
  semantic color system. Define palette and spacing as CSS custom
  properties in `index.css` (or a `theme.css`); components reference the
  variables, not raw hex values. Font is still being decided — don't treat
  the current placeholder font as final.
- No design system tokens file exists yet (`AppColors`/`AppSizes`
  equivalents) — creating one (CSS variables + a `constants/sizes.js`) is
  a near-term task, not an assumption to skip.

## Autonomy

- Auto-accept file edits and creations within `client/` and `server/`.
- Auto-accept bash commands except: `git push`, destructive git commands,
  and installing new dependencies not already in `package.json` (confirm
  with the team first — this is a 10-person shared project).
- Never ask for confirmation on read-only operations.

## Active Technical Debt & Deferred Tasks

- **State management library:** currently plain React Context/hooks per
  rule 3. If cross-cutting state grows complex, evaluate Zustand before
  reaching for prop drilling or duplicated fetches — don't silently
  introduce a new library without updating this file.
- **Auth flow:** `bcryptjs`, `jsonwebtoken`, and `cookie-parser` are
  installed but no auth routes/middleware exist yet. First auth work
  should land `middleware/auth.js`, `routes/auth.routes.js`, and the
  `User` model together, following the Data Flow Contract above.
- **Linting on the server:** `server/` has no ESLint config yet
  (`client/` does). Add one before the codebase grows past a handful of
  files.
- **No tests configured:** `server`'s `test` script is a placeholder. Pick
  a test runner (e.g. Vitest/Jest + Supertest) before merging non-trivial
  business logic.
- **Design tokens file:** palette/spacing/typography not yet centralized
  (see Design Direction above).
