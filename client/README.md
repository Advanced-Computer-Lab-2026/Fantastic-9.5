# Client

React 19 + Vite frontend for the GUC University Scheduling System.

```bash
npm install
npm run dev      # http://localhost:5173, expects the API at http://localhost:4000
npm run lint     # must pass with zero errors before you finish a task
npm run build
```

- Styling and UI rules: [`docs/design.md`](../docs/design.md). Tokens live in `src/index.css`; shared page classes in `src/journey.css`.
- Code layout and conventions: [`docs/AGENTS.md`](../docs/AGENTS.md). Pages compose components, components never call `fetch` (API calls go in `src/api/`, used through hooks in `src/hooks/`).
