// Browser tests for the First paycheck check demo (/first-paycheck-check/).
// Covers page load and walkthrough health, Payroll confirmation counts and summary list marking,
// Health FSA and no-HSA wording, cause grouping, filters, guided scenarios, and deduction math.

import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const DEMO_URL = '/first-paycheck-check/';

function parseDollars(text: string): number {
  const cleaned = text.replace(/[^0-9.-]/g, '');
  return Math.round(parseFloat(cleaned) * 100);
}

function tileByLabel(page: Page, label: string) {
  return page.locator('#tiles .tile', { hasText: label });
}

test('page loads with heading, initial unchecked state, and no console or page errors during a walkthrough', async ({ page, problems }) => {
  await page.goto(DEMO_URL);

  await expect(page).toHaveTitle(/First paycheck check/);
  await expect(page.getByRole('heading', { level: 1, name: 'First paycheck check' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check the paycheck' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Exception list for Payroll' })).toBeDisabled();
  await expect(page.locator('#findings-card')).toBeHidden();
  await expect(tileByLabel(page, 'People to send to Payroll').locator('b')).toHaveText('?');

  // Basic walkthrough: run check, expand a person, update a status, open and close Payroll dialog.
  await page.getByRole('button', { name: 'Check the paycheck' }).click();
  await expect(page.locator('#findings-card')).toBeVisible();
  await page.getByRole('button', { name: 'C. Oyelaran' }).click();
  await expect(page.locator('#rows tr.detail')).toBeVisible();
  await page.getByLabel('Status for C. Oyelaran').selectOption('Confirmed');
  await page.getByRole('button', { name: 'Exception list for Payroll' }).click();
  await expect(page.getByRole('dialog', { name: 'Exception list for Payroll' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog', { name: 'Exception list for Payroll' })).toBeHidden();

  expect(problems).toEqual([]);
});

test('confirming a fix lowers the People to send to Payroll count by one', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  const payrollTile = tileByLabel(page, 'People to send to Payroll');
  await expect(payrollTile.locator('b')).toHaveText('7');
  await expect(payrollTile).toContainText('5 causes, so 5 fixes');

  // Intermediate statuses do not remove the person from the Payroll count.
  const statusSelect = page.getByLabel('Status for C. Oyelaran');
  await statusSelect.selectOption('Sent to Payroll');
  await expect(payrollTile.locator('b')).toHaveText('7');

  await statusSelect.selectOption('Corrected on a later check');
  await expect(payrollTile.locator('b')).toHaveText('7');

  // Confirming the fix removes the person from the count and updates the subtitle and status bar.
  await statusSelect.selectOption('Confirmed');
  await expect(payrollTile.locator('b')).toHaveText('6');
  await expect(payrollTile).toContainText('1 of 7 confirmed on a later paycheck');
  await expect(page.getByRole('status')).toContainText('C. Oyelaran: confirmed.');

  // Moving back from Confirmed puts the person back on the count.
  await statusSelect.selectOption('Not sent');
  await expect(payrollTile.locator('b')).toHaveText('7');
  await expect(payrollTile).toContainText('5 causes, so 5 fixes');
});

test('confirming all seven fixes brings the People to send to Payroll count to zero', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  const actionable = [
    'B. Nakamura',
    'C. Oyelaran',
    'D. Kowalczyk',
    'E. Sandoval',
    'F. Iqbal',
    'G. Thornton',
    'H. Vasquez',
  ];

  for (const name of actionable) {
    await page.getByLabel(`Status for ${name}`).selectOption('Confirmed');
  }

  const payrollTile = tileByLabel(page, 'People to send to Payroll');
  await expect(payrollTile.locator('b')).toHaveText('0');
  await expect(payrollTile).toContainText('7 of 7 confirmed on a later paycheck');
  await expect(payrollTile).toHaveAttribute('data-tone', 'good');
});

test('confirmed fixes are marked as confirmed on the Payroll exception list', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  await page.getByLabel('Status for B. Nakamura').selectOption('Confirmed');
  await page.getByLabel('Status for C. Oyelaran').selectOption('Confirmed');

  await page.getByRole('button', { name: 'Exception list for Payroll' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exception list for Payroll' });
  await expect(dialog).toBeVisible();

  const summary = await dialog.locator('pre').textContent();
  expect(summary).toContain('- B. Nakamura: +$8.33 on this check (confirmed fixed on a later paycheck)');
  expect(summary).toContain('- C. Oyelaran: -$6.00 on this check (confirmed fixed on a later paycheck)');
  expect(summary).toContain('- D. Kowalczyk: -$6.00 on this check');
  expect(summary).not.toContain('D. Kowalczyk: -$6.00 on this check (confirmed');
});

test('uses Health FSA instead of Health spending account and states the sample employer offers no HSA', async ({ page }) => {
  await page.goto(DEMO_URL);

  // Elections and payroll tables name the account Health FSA.
  await expect(page.locator('#elect')).toContainText('Health FSA, $2,600.00 a year');
  await expect(page.locator('#elect')).toContainText('Limited-purpose FSA, $1,300.00 a year');
  await expect(page.locator('#pay')).toContainText('Health FSA');

  // Cost schedule names Health FSA and states that the sample employer offers no HSA.
  await page.getByRole('heading', { name: '2027 cost schedule' }).click();
  await expect(page.getByText(/A limited-purpose FSA pays for dental and vision only/)).toBeVisible();
  await expect(page.getByText(/This sample employer has no HSA payroll deduction\./)).toBeVisible();

  // Running the check and opening B. Nakamura's detail also uses Health FSA and never Health spending account.
  await page.getByRole('button', { name: 'Check the paycheck' }).click();
  await page.getByRole('button', { name: 'B. Nakamura' }).click();
  await expect(page.locator('#rows tr.detail')).toContainText('Health FSA');

  const fullText = (await page.locator('main').textContent()) ?? '';
  expect(fullText.toLowerCase()).not.toContain('health spending account');
});

test('summary tile counts and finding filter counts add up after running the check', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  const checkedCount = Number(await tileByLabel(page, 'Deduction lines checked').locator('b').textContent());
  const matchedCount = Number(await tileByLabel(page, 'Lines that matched').locator('b').textContent());
  const toPayrollCount = Number(await tileByLabel(page, 'People to send to Payroll').locator('b').textContent());

  expect(checkedCount).toBe(30);
  expect(matchedCount).toBe(23);
  expect(toPayrollCount).toBe(7);
  expect(matchedCount + toPayrollCount).toBe(checkedCount);

  await expect(page.getByRole('button', { name: 'Everything (9)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send to Payroll (7)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Correct (2)' })).toBeVisible();

  // 4 matched people + 9 listed findings = 13 total people in the elections table.
  await expect(page.locator('#filter-note')).toContainText('4 of 13 people matched on every line and are not listed.');
  await expect(page.locator('#elect tr')).toHaveCount(13);
});

test('detail line differences equal deducted minus expected and add up to the tile totals', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  const actionable = [
    'B. Nakamura',
    'C. Oyelaran',
    'D. Kowalczyk',
    'E. Sandoval',
    'F. Iqbal',
    'G. Thornton',
    'H. Vasquez',
  ];

  let totalUnderCents = 0;
  let totalOverCents = 0;

  for (const name of actionable) {
    const row = page.locator(`tr[data-row="${name}"]`);
    const rowDiffText = (await row.locator('td[data-l="This paycheck"]').textContent()) ?? '';
    const rowDiffCents = parseDollars(rowDiffText);

    await row.getByRole('button', { name }).click();
    const detailRows = page.locator('#rows tr.detail tbody tr');
    const count = await detailRows.count();
    expect(count).toBeGreaterThan(0);

    let sumLineDiffCents = 0;
    for (let i = 0; i < count; i++) {
      const cells = detailRows.nth(i).locator('td');
      const expectedCents = parseDollars((await cells.nth(2).textContent()) ?? '');
      const deductedCents = parseDollars((await cells.nth(3).textContent()) ?? '');
      const diffCents = parseDollars((await cells.nth(4).textContent()) ?? '');

      expect(diffCents).toBe(deductedCents - expectedCents);
      sumLineDiffCents += diffCents;
    }

    expect(sumLineDiffCents).toBe(rowDiffCents);
    if (rowDiffCents < 0) totalUnderCents += -rowDiffCents;
    if (rowDiffCents > 0) totalOverCents += rowDiffCents;
  }

  const underTileCents = parseDollars((await tileByLabel(page, 'Taken too little').locator('b').textContent()) ?? '');
  const overTileCents = parseDollars((await tileByLabel(page, 'Taken too much').locator('b').textContent()) ?? '');

  expect(totalUnderCents).toBe(5200);
  expect(totalOverCents).toBe(10783);
  expect(underTileCents).toBe(totalUnderCents);
  expect(overTileCents).toBe(totalOverCents);
});

test('unpaid leave and waiting period show Correct with nothing to send to Payroll', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  for (const name of ['I. Bergstrom', 'J. Mwangi']) {
    const row = page.locator(`tr[data-row="${name}"]`);
    await expect(row).toContainText('$0.00');
    await expect(row).toContainText('Correct');
    await expect(row).toContainText('Nothing to send');
    await expect(row.locator('select')).toHaveCount(0);
  }

  await page.getByRole('button', { name: 'I. Bergstrom' }).click();
  const detailRows = page.locator('#rows tr.detail tbody tr');
  await expect(detailRows).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await expect(detailRows.nth(i).locator('td').nth(3)).toHaveText('$0.00');
    await expect(detailRows.nth(i).locator('td').nth(4)).toHaveText('None due');
  }
});

test('filter buttons switch between Everything, Send to Payroll, and Correct findings', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();

  await expect(page.locator('#findings-title')).toHaveText('What the check found (9 of 9)');
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(9);

  await page.getByRole('button', { name: 'Send to Payroll (7)' }).click();
  await expect(page.getByRole('button', { name: 'Send to Payroll (7)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#findings-title')).toHaveText('What the check found (7 of 9)');
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(7);
  await expect(page.locator('#rows')).not.toContainText('Nothing to send');

  await page.getByRole('button', { name: 'Correct (2)' }).click();
  await expect(page.getByRole('button', { name: 'Correct (2)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#findings-title')).toHaveText('What the check found (2 of 9)');
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(2);
  await expect(page.locator('#rows')).toContainText('I. Bergstrom');
  await expect(page.locator('#rows')).toContainText('J. Mwangi');

  await page.getByRole('button', { name: 'Everything (9)' }).click();
  await expect(page.locator('#rows tr[data-row]')).toHaveCount(9);
});

test('guided Show me buttons run the check and open the matching employee detail', async ({ page }) => {
  await page.goto(DEMO_URL);

  const showMeButtons = page.locator('.try button[data-show]');
  await showMeButtons.nth(0).click();

  await expect(page.locator('#findings-card')).toBeVisible();
  await expect(page.locator('#rows tr.detail')).toContainText('C. Oyelaran, D. Kowalczyk, E. Sandoval. One fix covers all 3.');

  await showMeButtons.nth(2).click();
  const detail = page.locator('#rows tr.detail');
  await expect(detail).toContainText('Health FSA');
  await expect(detail).toContainText('$100.00');
  await expect(detail).toContainText('$108.33');
  await expect(detail).toContainText('+$8.33');
  await expect(detail).toContainText('$216.58 over by the end of the year, across 26 paychecks.');
});

test('Payroll exception list groups exceptions by cause and lists no-action items separately', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();
  await page.getByRole('button', { name: 'Exception list for Payroll' }).click();

  const dialog = page.getByRole('dialog', { name: 'Exception list for Payroll' });
  await expect(dialog).toBeVisible();

  const summary = await dialog.locator('pre').textContent();
  expect(summary).toContain('30 deduction lines checked for 13 people. 7 people need a correction, from 5 causes.');
  expect(summary).toContain('Rate not updated (3 people)');
  expect(summary).toContain('Divided by 24, not 26 (1 person)');
  expect(summary).toContain('Deduction did not stop (1 person)');
  expect(summary).toContain('Deduction did not start (1 person)');
  expect(summary).toContain('Tier did not change (1 person)');
  expect(summary).toContain('No action for Payroll:');
  expect(summary).toContain('- I. Bergstrom: nothing deducted, on unpaid leave.');
  expect(summary).toContain('- J. Mwangi: nothing deducted, still in the waiting period.');

  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});

test('the Payroll list intro counts confirmed fixes', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();
  await page.getByLabel('Status for F. Iqbal').selectOption('Confirmed');
  await page.getByRole('button', { name: 'Exception list for Payroll' }).click();
  const summary = await page.getByRole('dialog', { name: 'Exception list for Payroll' }).locator('pre').textContent();
  expect(summary).toContain('7 people needed a correction, from 5 causes. 1 is confirmed fixed on a later paycheck. 6 still need one.');
});

test('the 24-paycheck finding calls the account a Health FSA', async ({ page }) => {
  await page.goto(DEMO_URL);
  await page.getByRole('button', { name: 'Check the paycheck' }).click();
  await expect(page.getByText('Health FSA taking too much each check')).toBeVisible();
  await expect(page.getByText('Spending account taking too much')).toHaveCount(0);
});

test('N. Park on the HDHP has a limited-purpose FSA, and its deduction matches', async ({ page }) => {
  await page.goto('/first-paycheck-check/');
  await expect(page.locator('#elect')).toContainText('Limited-purpose FSA, $1,300.00 a year');
  await expect(page.locator('#elect')).not.toContainText('Health FSA, $1,300.00 a year');
  await expect(page.locator('#pay')).toContainText('Limited-purpose FSA');
  // $1,300 over 26 paychecks is $50.00, which payroll took, so N. Park is not on the exception list.
  await page.getByRole('button', { name: 'Check the paycheck' }).first().click();
  await expect(page.locator('#rows')).not.toContainText('N. Park');
});

test('the 24-paycheck finding says what a yearly payroll limit would do', async ({ page }) => {
  await page.goto('/first-paycheck-check/');
  await page.getByRole('button', { name: 'Check the paycheck' }).first().click();
  await page.locator('button.name', { hasText: 'B. Nakamura' }).first().click();
  await expect(page.locator('#rows tr.detail')).toContainText('it would stop at $2,600.00 after 24 paychecks');
});
