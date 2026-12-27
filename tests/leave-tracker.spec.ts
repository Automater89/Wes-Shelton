// Browser tests for the shared leave tracker demo (/leave-tracker/).
//
// What this file locks in:
//   - A step cannot be finished until its gate is met (Case Lead, premium terms, required document).
//   - A case cannot close while a document is still needed or a premium repayment plan has no sign-off.
//   - The FMLA clock runs in order: eligibility notice, waiting on the certification,
//     designation notice, designated.
//   - Workers' comp: Form WC-100 follows the days off work, and lowering the days leaves a case note.
//   - Premium math, the sign-off lock, the plan year warning, and the privacy rule for the
//     statement and the email (neither names the type of leave).
//   - Counts, filters, mail linking and Undo.
//
// The page works in days from today. Each test pins today to one date so results do not
// change with the calendar. The plan year test picks its own dates.
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const MID_YEAR = new Date('2026-06-15T12:00:00');
const YEAR_END = new Date('2026-12-27T12:00:00');

async function openTracker(page: Page, today: Date = MID_YEAR) {
  await page.clock.setFixedTime(today);
  await page.goto('/leave-tracker/');
  await expect(page.getByRole('heading', { level: 1, name: 'Shared leave tracker' })).toBeVisible();
}

// The to-do list row for one employee (not the detail panel under it).
const caseRow = (page: Page, name: string) =>
  page.locator('#rows > tr:not(.detail)').filter({ has: page.getByRole('button', { name, exact: true }) });
const pressStepDone = (page: Page, name: string) => caseRow(page, name).getByRole('button', { name: 'Step done' }).click();
const openCase = (page: Page, name: string) => caseRow(page, name).getByRole('button', { name, exact: true }).click();
const detail = (page: Page) => page.locator('#rows > tr.detail');
const message = (page: Page) => page.locator('#say');
const listTitle = (page: Page) => page.locator('#list-title');
const closedTitle = (page: Page) => page.locator('#closed-title');
const markReceived = (page: Page, document: string) =>
  detail(page).locator('.doc').filter({ hasText: document }).getByRole('button', { name: 'Mark received' }).click();

async function tickBothSignOffs(page: Page) {
  await page.getByLabel('Benefits checked the amounts').click();
  await page.getByLabel('Payroll checked the schedule').click();
  await expect(page.getByLabel('Benefits checked the amounts')).toBeChecked();
  await expect(page.getByLabel('Payroll checked the schedule')).toBeChecked();
}

async function setNumber(page: Page, label: string, value: string) {
  const field = page.getByLabel(label);
  await field.fill(value);
  await field.blur();
}

test.describe('Page and guided scenarios', () => {
  test('the page loads with 15 open cases and the three guided scenarios run without errors', async ({ page, problems }) => {
    await openTracker(page);
    await expect(page).toHaveTitle(/Shared leave tracker demo/);
    await expect(listTitle(page)).toHaveText('To-do list (15 of 15)');
    await expect(page.locator('#rows > tr:not(.detail)')).toHaveCount(15);

    const showMe = page.getByRole('button', { name: 'Show me' });
    await expect(showMe).toHaveCount(3);
    await showMe.nth(0).click();
    await expect(caseRow(page, 'A. Rivera')).toBeVisible();
    await showMe.nth(1).click();
    await expect(caseRow(page, 'M. Chen')).toBeVisible();
    await showMe.nth(2).click();
    await expect(detail(page).getByRole('heading', { name: 'Benefit premiums missed during leave' })).toBeVisible();

    expect(problems).toEqual([]);
  });
});

test.describe('A step cannot be finished until its gate is met', () => {
  test('a case with no Case Lead cannot move until one is picked', async ({ page }) => {
    await openTracker(page);
    await pressStepDone(page, 'A. Rivera');
    await expect(message(page)).toContainText('Pick a Case Lead for A. Rivera first');
    await expect(caseRow(page, 'A. Rivera')).toContainText('Send eligibility and rights notice');

    await page.getByLabel('Case Lead for A. Rivera').selectOption({ label: 'Dana Lewis' });
    await expect(message(page)).toContainText('Dana Lewis is now the Case Lead for A. Rivera');
    await pressStepDone(page, 'A. Rivera');
    await expect(message(page)).toContainText('Done: "Send eligibility and rights notice" for A. Rivera');
    await expect(caseRow(page, 'A. Rivera')).toContainText('Set premium payment terms for the leave');
  });

  test('a hand-off to the other team keeps the same Case Lead and leaves a note', async ({ page }) => {
    await openTracker(page);
    await pressStepDone(page, 'M. Chen');
    await expect(message(page)).toContainText('This step belongs to HR Business Partner. Dana Lewis stays the Case Lead.');
    const row = caseRow(page, 'M. Chen');
    await expect(row).toContainText('Confirm return date with manager');
    await expect(row).toContainText('Done by: HR Business Partner');
    await expect(row).toContainText('Handed to HR Business Partner');
    await expect(page.getByLabel('Case Lead for M. Chen')).toHaveValue('0'); // still Dana Lewis
  });

  test('the premium terms step cannot be finished until the terms are picked', async ({ page }) => {
    await openTracker(page);
    await pressStepDone(page, 'P. Adeyemi');
    await expect(message(page)).toContainText('Not yet. Pick the premium terms for P. Adeyemi first');
    await expect(caseRow(page, 'P. Adeyemi')).toContainText('Set premium payment terms for the leave');

    // The tracker opens the case so the terms picker is in view.
    await page.getByLabel('How the employee pays their share during leave').selectOption({ label: 'Pay during leave, on the usual schedule' });
    await expect(message(page)).toContainText('Give the employee the terms in writing');
    await pressStepDone(page, 'P. Adeyemi');
    await expect(caseRow(page, 'P. Adeyemi')).toContainText('Get medical certification back');
  });

  test('a step that needs a document cannot be finished until the document is marked received', async ({ page }) => {
    await openTracker(page);
    await pressStepDone(page, 'S. Patel');
    await expect(message(page)).toContainText('Not yet. Mark "Medical certification" received for S. Patel first.');
    await expect(caseRow(page, 'S. Patel')).toContainText('Get medical certification back');

    await openCase(page, 'S. Patel');
    await markReceived(page, 'Medical certification');
    await pressStepDone(page, 'S. Patel');
    await expect(caseRow(page, 'S. Patel')).toContainText('Send designation notice');
  });
});

test.describe('Closing a case', () => {
  test('a case cannot close while a document is still needed', async ({ page }) => {
    await openTracker(page);
    await pressStepDone(page, 'R. Haddad');
    await expect(message(page)).toContainText('R. Haddad cannot close: "Fitness-for-duty note (if policy requires)" is still needed');
    await expect(caseRow(page, 'R. Haddad')).toBeVisible();
    await expect(closedTitle(page)).toHaveText('Closed cases (0)');
  });

  test('a case cannot close while missed premiums have no signed-off repayment plan', async ({ page }) => {
    await openTracker(page);
    // K. Washington has every document in, so the premium balance is the only thing in the way.
    await pressStepDone(page, 'K. Washington');
    await expect(message(page)).toContainText('K. Washington cannot close: $93.50 in missed premiums has no signed-off repayment plan');
    await expect(caseRow(page, 'K. Washington')).toBeVisible();
    await expect(closedTitle(page)).toHaveText('Closed cases (0)');

    // One sign-off is not enough.
    await page.getByLabel('Benefits checked the amounts').click();
    await pressStepDone(page, 'K. Washington');
    await expect(message(page)).toContainText('cannot close');
    await expect(caseRow(page, 'K. Washington')).toBeVisible();
  });

  test('a case closes once the last document is in and both teams have signed off', async ({ page }) => {
    await openTracker(page);
    await openCase(page, 'R. Haddad');
    await markReceived(page, 'Fitness-for-duty note');
    await pressStepDone(page, 'R. Haddad');
    await expect(message(page)).toContainText('$871.00 in missed premiums has no signed-off repayment plan');

    await tickBothSignOffs(page);
    await pressStepDone(page, 'R. Haddad');
    await expect(message(page)).toContainText('Closed the case for R. Haddad');
    await expect(caseRow(page, 'R. Haddad')).toHaveCount(0);
    await expect(listTitle(page)).toHaveText('To-do list (14 of 14)');
    await expect(closedTitle(page)).toHaveText('Closed cases (1)');
    await expect(page.locator('#closed')).toContainText('R. Haddad, closed today');
  });

  test('Undo brings a closed case back', async ({ page }) => {
    await openTracker(page);
    // C. Moreau is on the last step with every document in and no premiums owed.
    await pressStepDone(page, 'C. Moreau');
    await expect(message(page)).toContainText('Closed the case for C. Moreau');
    await expect(closedTitle(page)).toHaveText('Closed cases (1)');

    await message(page).getByRole('button', { name: 'Undo' }).click();
    await expect(message(page)).toContainText('Undone.');
    await expect(caseRow(page, 'C. Moreau')).toBeVisible();
    await expect(listTitle(page)).toHaveText('To-do list (15 of 15)');
    await expect(closedTitle(page)).toHaveText('Closed cases (0)');
  });
});

test.describe('FMLA clock on a case that is also FMLA', () => {
  test('the overdue eligibility notice on T. Okafor shows as overdue', async ({ page }) => {
    await openTracker(page);
    const row = caseRow(page, 'T. Okafor');
    await expect(row).toContainText('also FMLA');
    await expect(row).toContainText('FMLA clock: eligibility notice due');
    await expect(row).toContainText('Overdue 1 day');
    await expect(row.getByRole('button', { name: 'Mark notice sent' })).toBeVisible();
  });

  test('the clock runs eligibility notice, waiting on the certification, designation notice, designated', async ({ page }) => {
    await openTracker(page);
    const row = caseRow(page, 'T. Okafor');

    await row.getByRole('button', { name: 'Mark notice sent' }).click();
    await expect(message(page)).toContainText('Marked the eligibility notice sent for T. Okafor');
    await expect(row).toContainText('FMLA clock: waiting on the certification');
    await expect(row.getByRole('button', { name: 'Mark notice sent' })).toHaveCount(0);

    await openCase(page, 'T. Okafor');
    await markReceived(page, 'FMLA medical certification');
    await expect(message(page)).toContainText('The FMLA designation notice is now due.');
    await expect(row).toContainText('FMLA clock: designation notice due');

    await row.getByRole('button', { name: 'Mark notice sent' }).click();
    await expect(message(page)).toContainText('The leave is designated.');
    await expect(row).toContainText('FMLA clock: designated');
    await expect(row.getByRole('button', { name: 'Mark notice sent' })).toHaveCount(0);
  });

  test('a certification that arrives first does not replace the eligibility notice', async ({ page }) => {
    await openTracker(page);
    const row = caseRow(page, 'T. Okafor');
    await openCase(page, 'T. Okafor');
    await markReceived(page, 'FMLA medical certification');
    await expect(message(page)).toContainText('The eligibility notice is still open.');
    await expect(row).toContainText('FMLA clock: eligibility notice due');
    await expect(row).toContainText('Overdue 1 day');
    await expect(row).not.toContainText('FMLA clock: designated');

    // Once the eligibility notice is marked sent, the designation notice comes due.
    await row.getByRole('button', { name: 'Mark notice sent' }).click();
    await expect(row).toContainText('FMLA clock: designation notice due');
    await expect(row.getByRole('button', { name: 'Mark notice sent' })).toBeVisible();
  });
});

test.describe("Workers' comp: Form WC-100 follows the days off work", () => {
  const DAYS_OFF = 'Days off work so far, not counting the day of the injury';

  test('lowering the days off to 7 or less when the form was overdue leaves a note on the case', async ({ page }) => {
    await openTracker(page);
    const row = caseRow(page, 'T. Okafor');
    await expect(row).toContainText('1 of 4 in');
    await openCase(page, 'T. Okafor');
    await expect(page.getByLabel(DAYS_OFF)).toHaveValue('8');

    await setNumber(page, DAYS_OFF, '5');
    await expect(message(page)).toContainText('Form WC-100 is not needed so far. A note on the case records the change.');
    await expect(row).toContainText('Days off changed from 8 to 5. Form WC-100 was overdue 1 day and is now marked not needed.');
    await expect(detail(page).locator('.doc').filter({ hasText: 'Form WC-100' })).toContainText('Not needed so far');
    await expect(row).toContainText('1 of 3 in');
  });

  test('raising the days off past 7 adds the form, and lowering them again records that it was still needed', async ({ page }) => {
    await openTracker(page);
    const row = caseRow(page, 'H. Olsen');
    await expect(row).toContainText('1 of 2 in');
    await openCase(page, 'H. Olsen');
    await expect(detail(page).locator('.doc').filter({ hasText: 'Form WC-100' })).toContainText('Not needed so far');

    await setNumber(page, DAYS_OFF, '8');
    await expect(message(page)).toContainText('Form WC-100 is now needed, due today');
    await expect(row).toContainText('1 of 3 in');
    await expect(detail(page)).toContainText('More than 7 days in a row, so Form WC-100 applies.');

    await setNumber(page, DAYS_OFF, '3');
    await expect(row).toContainText('Days off changed from 8 to 3. Form WC-100 was still needed and is now marked not needed.');
    await expect(row).toContainText('1 of 2 in');
  });
});

test.describe('Premiums missed during leave', () => {

  test('equal repayment paychecks are stated once, and never as "1 paychecks"', async ({ page }) => {
    await openTracker(page);
    await openCase(page, 'K. Washington');
    await page.getByLabel('Repay over (paychecks)').selectOption('2');
    await expect(detail(page)).toContainText('2 paychecks of $46.75');
    await expect(detail(page)).not.toContainText('1 paychecks');
  });

  test('four equal repayment paychecks read "4 paychecks of", with no separate last one', async ({ page }) => {
    await openTracker(page);
    await openCase(page, 'R. Haddad');
    const premiums = detail(page).locator('.arr');
    await expect(premiums).toContainText('4 paychecks of $217.75');
    await expect(premiums).not.toContainText('a last one of');
    await expect(premiums).not.toContainText('the last one is');
  });

  test('the balance is the missed deductions less what the employee already paid, and the payments add up to it', async ({ page }) => {
    await openTracker(page);
    await openCase(page, 'K. Washington');
    const premiums = detail(page).locator('.arr');
    // $62.00 + $9.75 = $71.75 a paycheck, 2 missed = $143.50, less $50.00 paid = $93.50.
    await expect(premiums).toContainText('Balance owed$93.50');
    // 3 x $23.37 + $23.39 = $93.50. The last payment takes the leftover cents.
    await expect(premiums).toContainText('3 paychecks of $23.37 and a last one of $23.39');
    // The per-paycheck line says what the last paycheck is when it differs by a few cents.
    await expect(premiums).toContainText('= $95.12 for 4 paychecks (the last one is $95.14)');

    await page.getByLabel('Repay over (paychecks)').selectOption('6');
    // 5 x $15.58 + $15.60 = $93.50.
    await expect(premiums).toContainText('5 paychecks of $15.58 and a last one of $15.60');
    await expect(caseRow(page, 'K. Washington')).toContainText('premiums: $93.50');
  });

  test('the statement and the email stay locked until both teams sign off', async ({ page }) => {
    await openTracker(page);
    await openCase(page, 'R. Haddad');
    const statement = page.getByRole('button', { name: 'Show the statement' });
    const email = page.getByRole('button', { name: 'Preview the return-to-work email' });
    await expect(statement).toBeDisabled();
    await expect(email).toBeDisabled();

    await page.getByLabel('Benefits checked the amounts').click();
    await expect(statement).toBeDisabled();

    await page.getByLabel('Payroll checked the schedule').click();
    await expect(message(page)).toContainText('Both teams signed off on premiums for R. Haddad');
    await expect(statement).toBeEnabled();
    await expect(email).toBeEnabled();
  });

  test('changing an amount after sign-off clears both sign-offs and locks the documents again', async ({ page }) => {
    await openTracker(page);
    await openCase(page, 'R. Haddad');
    await tickBothSignOffs(page);
    await expect(page.getByRole('button', { name: 'Show the statement' })).toBeEnabled();

    await setNumber(page, 'Pay periods missed', '5');
    // $217.75 a paycheck x 5 = $1,088.75.
    await expect(message(page)).toContainText('Balance owed: $1,088.75');
    await expect(page.getByLabel('Benefits checked the amounts')).not.toBeChecked();
    await expect(page.getByLabel('Payroll checked the schedule')).not.toBeChecked();
    await expect(page.getByRole('button', { name: 'Show the statement' })).toBeDisabled();
  });

  test('the statement and the email never name the type of leave or call it unpaid', async ({ page }) => {
    await openTracker(page);
    // K. Washington is a workers' comp case that is also FMLA: the hardest case for this rule.
    await openCase(page, 'K. Washington');
    await tickBothSignOffs(page);
    const namesTheLeave = /FMLA|workers|comp\b|disability|accommodation|injur|medical leave|unpaid/i;
    const popUp = page.getByRole('dialog');

    await page.getByRole('button', { name: 'Show the statement' }).click();
    await expect(popUp.getByRole('heading', { name: 'Benefit premium statement' })).toBeVisible();
    await expect(popUp).toContainText('Reason: Leave of Absence');
    await expect(popUp).toContainText('$93.50');
    await expect(popUp).not.toContainText(namesTheLeave);

    await popUp.getByRole('button', { name: '2. Return-to-work email' }).click();
    await expect(popUp).toContainText('Subject: Welcome back: your benefit premiums');
    await expect(popUp).toContainText('leave of absence');
    await expect(popUp).not.toContainText(namesTheLeave);

    await popUp.getByRole('button', { name: 'Close' }).click();
    await expect(popUp).toBeHidden();
  });

  test('a repayment that runs into a new plan year shows a warning and starts as post-tax', async ({ page }) => {
    // R. Haddad returns in 6 days and repays over 4 biweekly paychecks. From December 27 that
    // runs into the next calendar year.
    await openTracker(page, YEAR_END);
    await openCase(page, 'R. Haddad');
    await expect(detail(page).locator('.arr')).toContainText('this repayment runs into a new plan year');
    await expect(page.getByLabel('Tax treatment')).toHaveValue('Post-tax');
  });

  test('a repayment inside one plan year shows no warning and starts as pre-tax', async ({ page }) => {
    await openTracker(page, MID_YEAR);
    await openCase(page, 'R. Haddad');
    await expect(detail(page).locator('.arr')).toContainText('this repayment stays inside one plan year');
    await expect(detail(page).locator('.arr')).not.toContainText('runs into a new plan year');
    await expect(page.getByLabel('Tax treatment')).toHaveValue('Pre-tax (Section 125)');
  });
});

test.describe('Counts, filters and mail', () => {
  test('each count tile shows the same number of cases as the list does when the tile is pressed', async ({ page }) => {
    await openTracker(page);
    for (const label of ['Overdue', 'Due in the next 7 days', 'No Case Lead yet', 'Open cases']) {
      const tile = page.locator('#tiles button').filter({ hasText: label });
      const count = Number(await tile.locator('b').innerText());
      await tile.click();
      await expect(page.locator('#rows > tr:not(.detail)')).toHaveCount(count);
      await expect(listTitle(page)).toHaveText(`To-do list (${count} of 15)`);
    }
    // The made-up data has 2 overdue cases and 4 with no Case Lead.
    await expect(page.locator('#tiles button').filter({ hasText: 'Overdue' }).locator('b')).toHaveText('2');
    await expect(page.locator('#tiles button').filter({ hasText: 'No Case Lead yet' }).locator('b')).toHaveText('4');
  });

  test('a team sees its own cases, cases waiting on its step, and every case with no Case Lead', async ({ page }) => {
    await openTracker(page);
    await page.locator('#team-buttons').getByRole('button', { name: 'HR Business Partner' }).click();
    await expect(page.locator('#showing')).toHaveText('Showing: HR Business Partner (plus cases with no Case Lead).');
    await expect(caseRow(page, 'C. Moreau')).toBeVisible();   // led by an HR Business Partner
    await expect(caseRow(page, 'R. Haddad')).toBeVisible();   // led by Benefits, next step is HR Business Partner
    await expect(caseRow(page, 'A. Rivera')).toBeVisible();   // no Case Lead
    await expect(caseRow(page, 'S. Patel')).toHaveCount(0);   // Benefits lead and a Benefits step

    await page.getByRole('button', { name: 'Show everything' }).click();
    await expect(listTitle(page)).toHaveText('To-do list (15 of 15)');
  });

  test('mail from an unknown address can be linked to a case and then marked reviewed', async ({ page }) => {
    await openTracker(page);
    await expect(page.locator('#mail-title')).toHaveText('New mail to review (4)');
    const mailRow = page.locator('#mail-rows tr').filter({ hasText: 'jb.home@example.net' });
    await expect(mailRow).toContainText('No match');

    await page.getByLabel('Link jb.home@example.net to a case').selectOption({ label: 'J. Brooks' });
    await expect(message(page)).toContainText('Linked that address to J. Brooks');
    await expect(mailRow).toContainText('J. Brooks');
    await expect(caseRow(page, 'J. Brooks')).toContainText('1 new');

    await mailRow.getByRole('button', { name: 'Mark reviewed' }).click();
    await expect(page.locator('#mail-title')).toHaveText('New mail to review (3)');
    await expect(caseRow(page, 'J. Brooks')).not.toContainText('1 new');
  });
});
