---
name: refactor-module
description: Refactors a Python module or script into smaller submodules while preserving behavior. Use when the user explicitly asks to refactor, split or restructure a module.
---

# Refactor a module

Goal: split the referenced module into cohesive submodules without changing behavior.

## Steps

1. Read the module and find its callers (imports, entry points, tests).
2. Establish a safety net: run the existing tests. If the module has none, write
   characterization tests for its current behavior first.
3. Group related functions and classes into submodules, or use one module per
   class or function where that is clearer. Each module has one responsibility.
4. Keep the original import path working (re-export from `__init__.py` or the
   original module) so existing callers and the main script still work.
5. In moved or touched code:
   - review docstrings (English, concise) and add missing ones
   - verify and fix type hints
   - remove unused imports, variables and unnecessary comments
   - add newly required dependencies using the project's package manager
6. Run lint, type check and the full test suite. Fix failures systematically.

## Rules

- Behavior must stay identical. Do not fix bugs or change logic during the refactor;
  list suspected bugs in the final summary instead.
- Do not touch unrelated code.
- If docs/architecture.md describes the module structure, update it.

## Final summary

List new files, moved symbols, test results and any open observations.
