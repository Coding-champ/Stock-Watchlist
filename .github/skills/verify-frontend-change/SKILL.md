---
name: verify-frontend-change
description: Verifies a frontend change in the running app (browser interaction, console check, optional performance trace) before reporting it as done. Use after editing React components, pages, styles or routes that change what the user sees or does in the UI.
---

# Verify a frontend change

Never report a UI change as done based on a successful edit alone.

## 0. Prerequisites

- Use the available browser automation tool (e.g. Chrome DevTools MCP or
  Playwright MCP). If none is available, say so, skip steps 2-5 and give the user
  a short manual checklist instead. Never claim a check you did not run.
- Only open localhost URLs.

## 1. Static checks

Run type check, lint and frontend tests using the commands in AGENTS.md.
Fix failures before opening the browser.

## 2. Run the app

- Reuse a running dev server; otherwise start it with the command from AGENTS.md.
- If the page needs data, make sure the backend is running as well.
- Open the edited route. If unclear, look it up in the router configuration.

## 3. Interact with the change

- Exercise the changed behavior (click, type, toggle, submit) and confirm the
  expected state change.
- If the change touches data fetching, also check loading, error and empty states.
- For visual changes, take before/after screenshots. Store them outside tracked
  files and do not commit them.

## 4. Console and network

- Note console errors and warnings before the change as a baseline, then compare.
  Report anything new.
- Check for failed network requests (4xx/5xx) caused by the change.

## 5. Performance (only when relevant)

Only if the change affects initial load, large lists, images, bundle size or
layout shifts. Measure against a production build (`npm run build`, then
`npm run preview`), not the dev server. Report LCP, CLS and TBT, and compare
with the previous state if possible.

## Failure handling

If a step fails, fix the issue and rerun the affected steps. After 3 failed
attempts, stop and report findings instead of looping.

## Final report

List what was verified, what was not (and why), new console or network issues,
and where the screenshots are.
