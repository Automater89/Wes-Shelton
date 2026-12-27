// Shared setup for every demo test.
//
// 1. Requests to anything other than the local test server are blocked. The pages load an
//    analytics script from another site; test runs must not count as visits, and the tests
//    must pass with no internet.
// 2. Console errors and uncaught page errors are collected, so a test can assert there were none.
import { test as base, expect } from '@playwright/test';

export const test = base.extend<{ problems: string[] }>({
  page: async ({ page }, use) => {
    await page.route('**/*', (route) => {
      const host = new URL(route.request().url()).hostname;
      return host === '127.0.0.1' || host === 'localhost' ? route.continue() : route.abort();
    });
    await use(page);
  },
  problems: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push('Page error: ' + error.message));
    page.on('console', (message) => {
      // A blocked outside request logs "Failed to load resource". That is expected here.
      if (message.type() === 'error' && !message.text().includes('Failed to load resource')) {
        problems.push('Console error: ' + message.text());
      }
    });
    await use(problems);
  },
});

export { expect };
