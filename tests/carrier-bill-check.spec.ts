// Browser tests for the carrier bill check demo (/carrier-bill-check/).
// Covers: page smoke check, first-load counts and totals, F. Lindgren as a late report,
// K. Sato's next step, credit status order (requested, approved, posted, denied),
// the manager summary reflecting real statuses, filters, and the three "Show me" scenarios.
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

async function open(page: Page) {
  await page.goto('/carrier-bill-check/');
}

async function runCheck(page: Page) {
  await open(page);
  await page.getByRole('button', { name: 'Check the bill', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bill checked' })).toBeVisible();
}

const row = (page: Page, name: string) => page.locator(`#rows tr[data-row="${name}"]`);
const statusOf = (page: Page, name: string) => page.getByLabel(`Status for ${name}`);
const tile = (page: Page, label: string) => page.locator('#tiles .tile').filter({ hasText: label });

test('the page loads with its title and a basic walkthrough raises no errors', async ({ page, problems }) => {
  await open(page);
  await expect(page).toHaveTitle(/\S/);
  await expect(page.getByRole('heading', { level: 1, name: 'Carrier bill check' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Summary for manager review' })).toBeDisabled();

  await page.getByRole('button', { name: 'Check the bill', exact: true }).click();
  await page.getByRole('button', { name: /^Lines to act on/ }).click();
  await page.getByRole('button', { name: 'E. Brooks', exact: true }).click();
  await statusOf(page, 'E. Brooks').selectOption('Requested');
  await page.getByRole('button', { name: 'Summary for manager review' }).click();
  await expect(page.getByRole('dialog', { name: 'Summary for manager review' })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).first().click();

  expect(problems).toEqual([]);
});

test('on first check there are 6 lines to act on, 1 timing and 3 correct', async ({ page }) => {
  await runCheck(page);
  const act = tile(page, 'Lines to act on');
  await expect(act.locator('b')).toHaveText('6');
  await expect(act).toContainText('plus 1 timing, 3 correct');

  await expect(page.getByRole('button', { name: 'Everything (10)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lines to act on (6)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Timing (1)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Correct (3)' })).toBeVisible();
  // 10 flagged plus 6 exact matches account for all 16 people on the enrollment list.
  await expect(page.locator('#filter-note')).toContainText('6 of 16 people matched exactly');
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(10);
});

test('the totals reconcile: billed minus expected premium is the $130 difference', async ({ page }) => {
  await open(page);
  await expect(tile(page, 'Expected premium').locator('b')).toHaveText('?');
  await page.getByRole('button', { name: 'Check the bill', exact: true }).click();
  await expect(tile(page, 'Total billed').locator('b')).toHaveText('$17,530');
  await expect(tile(page, 'Expected premium').locator('b')).toHaveText('$17,400');
  await expect(tile(page, 'Difference').locator('b')).toHaveText('$130');
  await expect(page.locator('#bill tr').last()).toContainText('$17,530');
});

test('F. Lindgren is reported late by us and counts as a line to act on', async ({ page }) => {
  await runCheck(page);
  await expect(row(page, 'F. Lindgren')).toContainText('Reported late by us');
  await page.getByRole('button', { name: 'Lines to act on (6)' }).click();
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(6);
  await expect(row(page, 'F. Lindgren')).toBeVisible();
  await expect(statusOf(page, 'F. Lindgren')).toHaveValue('Not started');
});

test('K. Sato\'s next step asks for no action the page cannot take', async ({ page }) => {
  await runCheck(page);
  await expect(row(page, 'K. Sato')).toContainText('Correct');
  await expect(row(page, 'K. Sato')).toContainText('Nothing to request');
  await expect(statusOf(page, 'K. Sato')).toHaveCount(0);

  await page.getByRole('button', { name: 'K. Sato', exact: true }).click();
  const nextStep = page.locator('#rows tr.detail dt', { hasText: 'Next step' }).locator('xpath=following-sibling::dd[1]');
  await expect(nextStep).toHaveText(/^Nothing to request/);
  await expect(nextStep).not.toHaveText(/\b(ask|call|tell|send|confirm|contact)\b/i);
});

test('a credit moves from requested to approved to posted one step at a time', async ({ page }) => {
  await runCheck(page);
  const sel = statusOf(page, 'E. Brooks');
  await sel.selectOption('Requested');
  await expect(sel).toHaveValue('Requested');
  await sel.selectOption('Approved');
  await expect(sel).toHaveValue('Approved');
  await sel.selectOption('Posted');
  await expect(sel).toHaveValue('Posted');
  await expect(page.getByRole('status')).toContainText('E. Brooks: marked posted');
});

test('a credit cannot be approved, posted or denied before it is requested', async ({ page }) => {
  await runCheck(page);
  const sel = statusOf(page, 'G. Marsh');
  for (const skip of ['Approved', 'Posted', 'Denied']) {
    await sel.selectOption(skip);
    await expect(sel).toHaveValue('Not started');
    await expect(page.getByRole('status')).toContainText('Not yet. G. Marsh is "Not started"');
  }
});

test('a requested credit cannot be marked posted before it is approved', async ({ page }) => {
  await runCheck(page);
  const sel = statusOf(page, 'L. Dubois');
  await sel.selectOption('Requested');
  await sel.selectOption('Posted');
  await expect(sel).toHaveValue('Requested');
  await expect(page.getByRole('status')).toContainText('Not yet. L. Dubois is "Requested"');
});

test('a requested credit can be denied', async ({ page }) => {
  await runCheck(page);
  const sel = statusOf(page, 'B. Okoye');
  await sel.selectOption('Requested');
  await sel.selectOption('Denied');
  await expect(sel).toHaveValue('Denied');
  await expect(page.getByRole('status')).toContainText('B. Okoye: status set to denied');
});

// A carrier denies a request, so Denied follows Requested only.
test('an approved credit cannot be denied', async ({ page }) => {
  await runCheck(page);
  const sel = statusOf(page, 'L. Dubois');
  await sel.selectOption('Requested');
  await sel.selectOption('Approved');
  await sel.selectOption('Denied');
  await expect(sel).toHaveValue('Approved');
  await expect(page.getByRole('status')).toContainText('A credit can be denied only while it is requested.');
});

// A denied credit starts over: it has to be requested again before it can be approved or posted.
test('a denied credit cannot be marked posted without being approved', async ({ page }) => {
  await runCheck(page);
  const sel = statusOf(page, 'E. Brooks');
  await sel.selectOption('Requested');
  await sel.selectOption('Denied');
  await sel.selectOption('Posted');
  await expect(sel).toHaveValue('Denied');
  await expect(page.getByRole('status')).toContainText('A denied credit has to be requested again first.');
  await sel.selectOption('Requested');
  await expect(sel).toHaveValue('Requested');
});

test('the manager summary shows each line\'s real status instead of calling everything pending', async ({ page }) => {
  await runCheck(page);
  await statusOf(page, 'E. Brooks').selectOption('Requested');
  await statusOf(page, 'E. Brooks').selectOption('Approved');
  await statusOf(page, 'F. Lindgren').selectOption('Requested');

  await page.getByRole('button', { name: 'Summary for manager review' }).click();
  const text = page.locator('#sum-text');
  await expect(text).toContainText('Total billed: $17,530');
  await expect(text).toContainText('Difference: $130');
  await expect(text).not.toContainText(/pending/i);
  await expect(text).toContainText(/- E\. Brooks:.*Status: Approved\./);
  await expect(text).toContainText(/- F\. Lindgren:.*Status: Requested\./);
  await expect(text).toContainText(/- G\. Marsh:.*Status: Not started\./);
});

test('the filters show only the matching results', async ({ page }) => {
  await runCheck(page);
  await page.getByRole('button', { name: 'Timing (1)' }).click();
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(1);
  await expect(row(page, 'H. Petrov')).toContainText('Timing');
  await expect(page.locator('#findings-title')).toHaveText('What the check found (1 of 10)');

  await page.getByRole('button', { name: 'Correct (3)' }).click();
  await expect(page.getByRole('button', { name: 'Correct (3)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(3);
  for (const name of ['J. Adeyemi', 'K. Sato', 'M. Young']) await expect(row(page, name)).toBeVisible();

  await page.getByRole('button', { name: 'Everything (10)' }).click();
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(10);
});

test('the guided scenarios run the check and open the right finding', async ({ page }) => {
  await open(page);
  const showMe = page.getByRole('button', { name: 'Show me' });

  await showMe.nth(0).click();
  await expect(page.getByRole('status')).toContainText('$130 off in total');
  await expect(tile(page, 'Difference').locator('b')).toHaveText('$130');

  await showMe.nth(1).click();
  await expect(row(page, 'H. Petrov')).toContainText('Timing');
  await expect(row(page, 'H. Petrov')).toContainText('Nothing to request');
  await expect(page.locator('#rows tr.detail')).toContainText('Look for H. Petrov on the February bill');

  await showMe.nth(2).click();
  const detail = page.locator('#rows tr.detail');
  await expect(detail).toHaveCount(1);
  await expect(detail).toContainText('Three checks before asking for a credit');
  await expect(detail).toContainText('COBRA notice: not sent');
  await expect(detail).toContainText('fall outside and may not come back');
});
