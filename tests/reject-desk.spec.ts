// Covers the 834 work list, who owns each fix, and when a case can be confirmed.
import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const statusFor = (page: Page, name: string) => page.getByLabel(`Status for ${name}`);
const memberRow = (page: Page, name: string) => page.getByRole('row').filter({ has: button(page, name) });
const counts = (page: Page) => page.getByRole('region', { name: 'Counts' });

async function routeCase(page: Page, name: string, owner: string) {
  await button(page, name).click();
  await button(page, owner).click();
  await expect(memberRow(page, name).getByRole('cell', { name: owner, exact: true })).toBeVisible();
}

// Start collecting browser errors before navigation.
test.beforeEach(async ({ page, problems }) => {
  await page.goto('/reject-desk/');
  expect(problems).toEqual([]);
});

test('the desk loads and routes a group setup reject to the carrier without browser errors', async ({ page, problems }) => {
  await expect(page).toHaveTitle(/Eligibility file reject desk/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eligibility file reject desk');
  await routeCase(page, 'N. Haddad', 'Carrier');
  await expect(page.getByRole('status')).toContainText('N. Haddad: sent to the carrier.');
  await button(page, 'Close').click();
  await expect(page.getByRole('status')).toBeHidden();
  expect(problems).toEqual([]);
});

test('the 42 sent records include 38 loaded and four rejects, with warnings counted as loaded', async ({ page }) => {
  const summary = counts(page);
  await expect(summary).toContainText(/42\s*Records sent/);
  await expect(summary).toContainText(/38\s*Loaded\s*2 of them with a warning/);
  await expect(summary).toContainText(/4\s*Not loaded/);
  await expect(summary).toContainText(/1\s*Not on the file/);
});

test('the filters separate the four rejects, two warnings and one missing person', async ({ page }) => {
  const groups = [
    ['Not loaded', ['T. Banerjee', 'Child of R. Alvarez', 'M. Dlamini', 'N. Haddad']],
    ['Warnings', ['S. Cho', 'L. Fofana']],
    ['Not on the file', ['P. Greco']],
  ] as const;
  for (const [label, people] of groups) {
    await button(page, `${label} (${people.length})`).click();
    await expect(page.getByRole('heading', { name: `Work list (${people.length} of 7)` })).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveCount(people.length);
    for (const person of people) await expect(button(page, person)).toBeVisible();
  }
  await button(page, 'Everything (7)').click();
  await expect(page.getByRole('combobox')).toHaveCount(7);
});

test('one wrong plan code table entry fails while other members on the same plan loaded', async ({ page }) => {
  await page.getByRole('listitem').filter({ hasText: 'A reject you should not fix' }).getByRole('button').click();
  await button(page, 'File owner').click();
  await expect(memberRow(page, 'T. Banerjee')).toContainText('File owner');
  const explanation = page.getByText(/Right: File owner\./);
  await expect(explanation).toBeVisible();
  const answer = page.getByText(/Other records on this plan went out as PPO27 and loaded/);
  await expect(answer).toContainText(/one entry in the table .* is wrong/);
  await expect(answer).toContainText('Any record that hits that entry will fail');
  await expect(answer).not.toContainText(/(everyone|all (members|records)|every (member|record)) on (this|the) plan/i);
});

test('only the Alvarez child needs a birth date added to the enrollment record', async ({ page }) => {
  await button(page, 'Warnings (2)').click();
  await page.getByRole('listitem').filter({ hasText: 'One family member rejected' }).getByRole('button').click();
  await expect(memberRow(page, 'Child of R. Alvarez')).toContainText('for the child only. R. Alvarez and spouse loaded');
  await expect(page.getByRole('row', { name: /^Child's date of birth/ })).toContainText('Blank in our record');
  await button(page, 'Enrollment record').click();
  await expect(page.getByText(/Get the birth date from R. Alvarez/)).toBeVisible();
});

test('only a correct owner unlocks the status and counts toward routing progress', async ({ page }) => {
  const status = statusFor(page, 'M. Dlamini');
  await expect(status).toBeDisabled();
  await button(page, 'M. Dlamini').click();
  await button(page, 'Carrier').click();
  await expect(page.getByText(/The carrier's ID matches the ID card/)).toBeVisible();
  await expect(memberRow(page, 'M. Dlamini')).toContainText('Not decided');
  await expect(status).toBeDisabled();
  await expect(counts(page)).toContainText('0 of 7');
  await button(page, 'Enrollment record').click();
  await expect(status).toBeEnabled();
  await expect(counts(page)).toContainText('1 of 7');
  await button(page, 'File owner').click();
  await expect(status).toBeDisabled();
  await expect(counts(page)).toContainText('0 of 7');
});

test('a reject moves from source correction to the next file to carrier confirmation', async ({ page }) => {
  await routeCase(page, 'M. Dlamini', 'Enrollment record');
  const status = statusFor(page, 'M. Dlamini');
  await expect(status).toHaveValue('Open');
  for (const step of ['Fixed at the source', 'On the next file', 'Confirmed by carrier']) {
    await status.selectOption(step);
    await expect(status).toHaveValue(step);
    await expect(page.getByRole('status')).toContainText(`M. Dlamini: status set to ${step.toLowerCase()}.`);
  }
});

test('a reject can move back a step before the carrier confirms it', async ({ page }) => {
  await routeCase(page, 'M. Dlamini', 'Enrollment record');
  const status = statusFor(page, 'M. Dlamini');
  await status.selectOption('Fixed at the source');
  await status.selectOption('On the next file');
  await status.selectOption('Open');
  await expect(status).toHaveValue('Open');
});

// Confirmed is final. Reopening a confirmed record used to bring the manual update button back.
test('a record the carrier confirmed cannot be reopened, so it never gets a manual update', async ({ page }) => {
  await routeCase(page, 'T. Banerjee', 'File owner');
  const status = statusFor(page, 'T. Banerjee');
  for (const step of ['Fixed at the source', 'On the next file', 'Confirmed by carrier']) await status.selectOption(step);
  for (const back of ['Open', 'Fixed at the source', 'On the next file']) {
    await status.selectOption(back);
    await expect(status).toHaveValue('Confirmed by carrier');
    await expect(page.getByRole('status')).toContainText('No change. T. Banerjee is "Confirmed by carrier"');
    await expect(button(page, 'Confirmed by carrier, no manual update needed')).toBeDisabled();
    await expect(button(page, 'Log a manual update with the carrier')).toHaveCount(0);
  }
  await expect(memberRow(page, 'T. Banerjee')).not.toContainText('Manual update open');
});

test('a reject cannot skip either the source correction or the next file', async ({ page }) => {
  await routeCase(page, 'T. Banerjee', 'File owner');
  const status = statusFor(page, 'T. Banerjee');
  for (const skipped of ['On the next file', 'Confirmed by carrier']) {
    await status.selectOption(skipped);
    await expect(status).toHaveValue('Open');
    await expect(page.getByRole('status')).toContainText('Not yet. T. Banerjee is "Open"');
  }
  await status.selectOption('Fixed at the source');
  await status.selectOption('Confirmed by carrier');
  await expect(status).toHaveValue('Fixed at the source');
  await expect(page.getByRole('status')).toContainText('Not yet. T. Banerjee is "Fixed at the source"');
});

test('a loaded warning that needs no fix can go straight from open to confirmed', async ({ page }) => {
  await page.getByRole('listitem').filter({ hasText: 'A warning is not a reject' }).getByRole('button').click();
  await expect(memberRow(page, 'S. Cho')).toContainText('Loaded and covered');
  await button(page, 'No fix needed').click();
  await expect(page.getByText(/S. Cho is enrolled. The carrier picked a default provider/)).toBeVisible();
  const status = statusFor(page, 'S. Cho');
  await expect(status).toHaveValue('Open');
  await status.selectOption('Confirmed by carrier');
  await expect(status).toHaveValue('Confirmed by carrier');
  await expect(page.getByRole('status')).toContainText('S. Cho: status set to confirmed by carrier.');
});

test('a late enrollment has no file lines and a manual add still needs the January load to confirm it', async ({ page }) => {
  await routeCase(page, 'P. Greco', 'No fix needed');
  await expect(page.getByText(/There are no lines to show/)).toBeVisible();
  await expect(page.getByText(/P. Greco enrolled two days after the cutoff/)).toBeVisible();
  await button(page, 'Log a manual update with the carrier').click();
  await expect(button(page, 'Manual update logged')).toBeDisabled();
  const status = statusFor(page, 'P. Greco');
  await status.selectOption('On the next file');
  await expect(status).toHaveValue('On the next file');
  await status.selectOption('Confirmed by carrier');
  await expect(status).toHaveValue('On the next file');
  await expect(page.getByRole('status')).toContainText('cannot confirm yet. The manual update stays open until the January 4 load');
  await expect(memberRow(page, 'P. Greco')).toContainText('Manual update open');
});

test('a record the carrier already confirmed cannot get a manual update', async ({ page }) => {
  await routeCase(page, 'P. Greco', 'No fix needed');
  await statusFor(page, 'P. Greco').selectOption('Confirmed by carrier');
  await expect(statusFor(page, 'P. Greco')).toHaveValue('Confirmed by carrier');
  await expect(button(page, 'Confirmed by carrier, no manual update needed')).toBeDisabled();
  await expect(memberRow(page, 'P. Greco')).not.toContainText('Manual update open');
});

test('routing and status survive filtering but reset when the desk reloads', async ({ page }) => {
  await routeCase(page, 'L. Fofana', 'No fix needed');
  await expect(page.getByText(/Close the December 10 manual update/)).toBeVisible();
  const status = statusFor(page, 'L. Fofana');
  await status.selectOption('Confirmed by carrier');
  await button(page, 'Not loaded (4)').click();
  await button(page, 'Warnings (2)').click();
  await expect(status).toHaveValue('Confirmed by carrier');
  await expect(counts(page)).toContainText('1 of 7');
  await page.reload();
  await expect(status).toBeDisabled();
  await expect(status).toHaveValue('Open');
  await expect(counts(page)).toContainText('0 of 7');
});
