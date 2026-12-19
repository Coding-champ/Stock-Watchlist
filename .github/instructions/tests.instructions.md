---
description: pytest conventions
applyTo: "**/test_*.py"
---

- Plain pytest functions, no test classes unless fixtures require grouping.
- Name tests `test_<unit>_<behavior>_<condition>`.
- Structure: arrange, act, assert. One behavior per test.
- Cover boundaries for every input range: minimum, maximum, just inside and just
  outside, plus invalid values. Use `pytest.mark.parametrize` for these.
- Mock network, external APIs and time. Tests must not hit the internet.
- Prefer fixtures for setup and teardown over repeated boilerplate.
- Keep test files under roughly 450 lines, split by feature if needed.
- Never change production code just to make a test pass. If a test reveals a bug,
  report it.
- New or changed behavior needs a test, and the test must fail without the change.
- Do not test standard-library or third-party code, except in deliberate
  integration tests.
  