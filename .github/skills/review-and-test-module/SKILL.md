---
name: review-and-test-module
description: Reviews a Python module (docstrings, type hints, dependencies, cleanup) and writes pytest unit tests for it. Use when the user explicitly asks to review a module or to write tests for it.
---

# Review and test a module

## Steps

1. Docstrings: review existing ones for accuracy against the code, add missing
   ones for public API. English, concise, objective.
2. Type hints: verify they match the actual behavior, fix or add them.
3. Dependencies: check the project's dependency manifest first, then add missing
   packages using the project's package manager.
4. Cleanup: remove unused imports, variables, parameters and unnecessary comments.
5. Tests: write pytest unit tests for all public functions, classes and methods,
   following .github/instructions/tests.instructions.md. Include boundary values
   and error paths for every branch that decides an outcome.
6. Run the tests with coverage (`pytest --cov --cov-fail-under=90`) and fix
   failing tests systematically.

## Rules

- If a test exposes a bug in the module, do not silently change the module. Report
  it and ask how to proceed, unless the fix is trivial and clearly intended.
- Do not touch unrelated code.

## Final summary

List what changed, coverage result, and any bugs or open questions found.
