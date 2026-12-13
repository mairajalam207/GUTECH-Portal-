import { test, expect, signIn } from './fixtures.js';

test.skip(!process.env.DEMO_ACCOUNT_PASSWORD, 'Seed the local demo accounts and set DEMO_ACCOUNT_PASSWORD.');

for (const [department, other] of [['arts', 'science'], ['science', 'arts']]) {
  test(`the ${department} reviewer sees only their assigned records and controls`, async ({ page, demoAccount }) => {
    await signIn(page, demoAccount(`demo-department-${department}`));
    await expect(page.getByRole('heading', { name: `Fictional ${department} enrollment record` })).toBeVisible();
    await expect(page.getByText(`Fictional ${other} enrollment record`)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Mark.*reviewed/ })).toBeEnabled();
  });
}

test('an assigned teacher can read but cannot review', async ({ page, demoAccount }) => {
  await signIn(page, demoAccount('demo-teacher'));
  await expect(page.getByText('Fictional arts enrollment record')).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark.*reviewed/ })).toHaveCount(0);
});

test('unassigned staff see an empty state', async ({ page, demoAccount }) => {
  await signIn(page, demoAccount('demo-unassigned'));
  await expect(page.getByText('There are no records in your assignments.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark.*reviewed/ })).toHaveCount(0);
});
