// Browser tests for the pages around the demos: the home page, the open enrollment sample,
// the AI workflow case study, and the "From my work to this demo" block on each demo.
import { test, expect } from './fixtures';

// Every page that carries an ownership block.
const OWN_PAGES = ['/carrier-bill-check/', '/reject-desk/', '/first-paycheck-check/', '/leave-tracker/', '/open-enrollment/'];

for (const path of OWN_PAGES) {
  test(`${path} has one ownership block with a visible summary and details that fold by keyboard`, async ({ page, problems }) => {
    await page.goto(path);
    const block = page.locator('section.own');
    await expect(block).toHaveCount(1);
    await expect(block.locator('.own-sum')).toBeVisible();
    await expect(block.locator('.own-sum')).toContainText(/AI (coding )?assistant/);

    // On a desktop screen the details start open. Enter closes them and Space opens them again.
    const details = block.locator('details.own-more');
    const summary = details.locator('summary');
    await expect(details).toHaveAttribute('open', '');
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(details).not.toHaveAttribute('open', '');
    await expect(block.locator('.own-grid')).toBeHidden();
    await expect(block.locator('.own-sum')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(details).toHaveAttribute('open', '');
    await expect(block.locator('.own-grid dt')).toHaveCount(6);
    expect(problems).toEqual([]);
  });
}

test('on a phone the ownership details start closed and the summary sentence still shows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/leave-tracker/');
  await expect(page.locator('section.own .own-sum')).toBeVisible();
  await expect(page.locator('section.own details.own-more')).not.toHaveAttribute('open', '');
});

test('the open enrollment sample has no leftover ".label" notice', async ({ page }) => {
  await page.goto('/open-enrollment/');
  await expect(page.locator('.label')).toHaveCount(0);
});

test('the home page hero names the target role', async ({ page, problems }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Wes Shelton | Benefits Systems and HRIS');
  await expect(page.locator('.eyebrow').first()).toHaveText('BENEFITS SYSTEMS AND HRIS');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('I improve benefits operations and the HR systems behind them.');
  await expect(page.getByText('Benefits Systems and HRIS roles.').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('the three example links go to the sample, the Legal case and the demo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Start with three examples' }).click();
  const cards = page.locator('#start .start-cards li');
  await expect(cards).toHaveCount(3);

  await page.getByRole('link', { name: 'Read the open enrollment sample' }).click();
  await expect(page).toHaveURL(/\/open-enrollment\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: 'Try the carrier bill check' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Carrier bill check' })).toBeVisible();

  // The middle link opens a case on the home page. Back closes it and returns focus to the link.
  await page.goto('/');
  const legal = page.getByRole('link', { name: 'Open the Legal intake routing case' });
  await legal.click();
  await expect(page).toHaveURL(/#work\/legal-intake-routing$/);
  await expect(page.locator('#detail')).toBeVisible();
  await expect(page.locator('#detail-title')).toContainText('Legal');
  await expect(page.locator('#detail-title')).toBeFocused();
  await page.goBack();
  await expect(page.locator('#detail')).toBeHidden();
  await expect(page.locator('#cards')).toBeVisible();
  await expect(legal).toBeFocused();
});

test('a direct link to Legal Intake Routing opens the right tab and panel', async ({ page, problems }) => {
  await page.goto('/#work/legal-intake-routing');
  await expect(page.locator('#detail')).toBeVisible();
  await expect(page.locator('#detail-title')).toContainText('Legal');
  await expect(page.locator('#cards')).toBeHidden();
  // The case sits under the AI Enablement tab, so that tab is the pressed one.
  await expect(page.locator('.lane[aria-pressed="true"]')).toHaveText('AI Enablement');

  // "Back to work" shows the cards for that tab, with the Legal card among them.
  await page.locator('#back').click();
  await expect(page.locator('#detail')).toBeHidden();
  await expect(page.locator('.card-btn[data-case-id]').filter({ hasText: 'Legal intake routing' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('the case study opens a folded section when its id is in the address', async ({ page, problems }) => {
  await page.goto('/ai-workflow-case-study.html');
  await expect(page.locator('#tests-all')).not.toHaveAttribute('open', '');

  await page.goto('/ai-workflow-case-study.html#tests-all');
  await expect(page.locator('#tests-all')).toHaveAttribute('open', '');
  await expect(page.locator('#tests-all > summary')).toBeInViewport();

  // A target inside a folded section opens the section around it.
  await page.goto('/ai-workflow-case-study.html#worked-example');
  await expect(page.locator('#cycle')).toHaveAttribute('open', '');
  await expect(page.locator('#worked-example')).toBeVisible();
  expect(problems).toEqual([]);
});
