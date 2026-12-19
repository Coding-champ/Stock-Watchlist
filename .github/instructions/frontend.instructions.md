---
description: React/TypeScript conventions for the Vite frontend
applyTo: "**/*.{ts,tsx}"
---

- Functional components with hooks. No `any`, use proper types or `unknown`.
- All backend calls go through the central API client, not ad-hoc `fetch` calls
  in components. (`frontend/src/hooks/useApi.js` and `frontend/src/hooks/useApiQuery.js`)
- Environment variables exposed to the browser need the `VITE_` prefix and are
  public. Never put secrets in them.
- Handle loading and error states for every async data source.
