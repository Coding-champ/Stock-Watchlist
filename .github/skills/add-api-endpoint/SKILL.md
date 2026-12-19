---
name: add-api-endpoint
description: Adds or changes a FastAPI endpoint end to end (schemas, service, route, tests, docs). Use when the user asks for a new API route or a change to the request, response or behavior of an existing route.
---

# Add or change an API endpoint

## Steps

1. Read docs/architecture.md and docs/api_route_inventory.md. Check whether a
   similar route exists and follow its pattern.
2. Settle the contract before coding: HTTP method and path, request and response
   shape, auth, error cases, pagination. Ask if anything is unclear.
3. Write tests first: happy path, validation error (422), not found or
   unauthorized where applicable, boundary values for inputs. Use the project's
   test client and fixtures.
4. Implement:
   - Pydantic v2 schemas for request and response, separate from DB models.
   - The route handler only validates and delegates, logic lives in the service layer.
   - Dependencies via `Depends`.
   - Specific errors in the project's existing error format.
5. If the change needs a schema change in the database, stop and use the
   `db-migration` skill first.
6. Update docs/api_route_inventory.md in the same change. Add a changelog entry
   if the change is user-visible, and update docs/architecture.md if structure changed.
7. Run lint, type check and tests with coverage.

## Rules

- Changing the response shape or status codes of an existing route is a breaking
  change. Flag it and ask before proceeding.
- Do not change the frontend unasked. List the frontend changes the route requires.

## Final summary

Method and path, files changed, tests added, docs updated, breaking changes.
