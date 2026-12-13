import { test, expect, signIn } from './fixtures.js';

test.skip(!process.env.DEMO_ACCOUNT_PASSWORD, 'Seed the local demo accounts and set DEMO_ACCOUNT_PASSWORD.');

const staffRoles = [
  ['demo-teacher', 'Teacher'],
  ['demo-department-arts', 'Department staff'],
  ['demo-chairperson', 'Chairperson'],
  ['demo-exam-office', 'Exam office staff'],
  ['demo-student-affairs', 'Student affairs staff'],
  ['demo-administrator', 'System administrator'],
];

for (const [uid, roleTitle] of staffRoles) {
  test(`${roleTitle} reaches the staff dashboard and signs out`, async ({ page, demoAccount }) => {
    await signIn(page, demoAccount(uid));
    await expect(page).toHaveURL(/\/staff$/);
    await expect(page.getByRole('heading', { name: 'Staff dashboard' })).toBeVisible();
    await expect(page.getByText(roleTitle, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
}

test('student landing and session end hold across reload, history, and a second tab', async ({
  page, context, demoAccount,
}) => {
  await page.goto('/staff');
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page, demoAccount('demo-student-arts'));
  await expect(page).toHaveURL(/\/student$/);
  const heading = page.getByRole('heading', { name: 'Student portal' });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();

  const otherTab = await context.newPage();
  await otherTab.goto('/student');
  await expect(otherTab.getByRole('heading', { name: 'Student portal' })).toBeVisible();
  await page.goto('/staff');
  await expect(page.getByText('This portal is unavailable to your account.')).toBeVisible();
  await page.getByRole('link', { name: 'Student portal' }).last().click();
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('You signed out.')).toBeVisible();
  await expect(otherTab.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(heading).toHaveCount(0);
});
