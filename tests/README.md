# Demo tests

Browser tests for the four benefits operations demos on this site. They open each demo page in a real browser, press the same buttons a visitor would, and check that the page follows its own rules.

These files are for checking the site. They are not part of the portfolio content.

## What is covered

| Demo | File | Tests |
|---|---|---|
| Shared leave tracker | `leave-tracker.spec.ts` | 23 |
| Carrier bill check | `carrier-bill-check.spec.ts` | 12, plus 1 known gap |
| Reject desk | `reject-desk.spec.ts` | 11 |
| First paycheck check | `first-paycheck-check.spec.ts` | 11 |

Each test name is a plain sentence that states one rule, for example "a case cannot close while a document is still needed". The rules fixed in the two review rounds on 2026-12-24 each have a test.

## Run the tests

You need Node.js 20 or later and Python 3 (Python serves the site, the same way the main README does).

```bash
cd tests
npm ci
npx playwright install chromium
npm test
```

To watch the browser while the tests run: `npm run test:headed`.

To run one demo: `npx playwright test leave-tracker.spec.ts`.

## On GitHub

`.github/workflows/demo-tests.yml` runs every test on each pull request and on each push to `main`. A red check on a pull request means a demo rule broke. Open the run and read the failed test name to see which rule.

## Known gap

One test in `carrier-bill-check.spec.ts` is marked `test.fixme`, so it is skipped: "a denied credit cannot be marked posted without being approved". Today the page lets a credit go from Denied straight to Posted. When the page is fixed, change `test.fixme` to `test` and the rule is locked in.

## How the tests are built

- `fixtures.ts` blocks every request that does not go to the local test server. The pages load an analytics script, and test runs must not count as visits. It also collects browser errors so a test can check there were none.
- The tests do not change the demo pages. They find things by the words and labels a visitor sees.
- The leave tracker works in days from today. Its tests pin today to one date so results do not change with the calendar.
- Every test loads a fresh page, so tests do not depend on each other.

## When a demo changes

If you change a rule or the sample data on a demo page, a test can fail because it still describes the old behavior. Update the test in the same pull request, so the test and the page always say the same thing.
