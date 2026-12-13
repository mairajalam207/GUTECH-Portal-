import { test, expect, signIn } from './fixtures.js';

test.skip(!process.env.DEMO_ACCOUNT_PASSWORD, 'Seed the local demo accounts and set DEMO_ACCOUNT_PASSWORD.');

const credentialMessage = 'The email or password could not be verified. Check your details and try again.';

test('invalid inputs focus the first field and invalid credentials give generic feedback', async ({ page, demoAccount }) => {
  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByLabel('Email')).toBeFocused();
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Enter a valid email address.');
  await expect(page.getByLabel('Password')).toHaveAccessibleDescription('Enter your password.');
  await signIn(page, { ...demoAccount('demo-student-arts'), password: 'fictional-wrong-password' });
  await expect(page.getByRole('alert')).toHaveText(credentialMessage);
  await signIn(page, { ...demoAccount('demo-student-arts'), email: 'missing@portal.example.test' });
  await expect(page.getByRole('alert')).toHaveText(credentialMessage);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
});

test('verified account without access gets help and a route back to the form', async ({ page, demoAccount }) => {
  await signIn(page, demoAccount('demo-disabled'));
  await expect(page.getByRole('heading', { name: 'Account unavailable' })).toBeFocused();
  await expect(page.getByRole('alert')).toContainText('Contact the demo coordinator');
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeFocused();
  await expect(page.getByLabel('Password')).toBeEmpty();
});

test('wrong portal offers a focused recovery view and a return to allowed access', async ({ page, demoAccount }) => {
  await signIn(page, demoAccount('demo-student-science'));
  await expect(page.getByRole('heading', { name: 'Student portal' })).toBeVisible();
  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Assigned records' })).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Student portal' }).click();
  await expect(page.getByRole('heading', { name: 'My records' })).toBeVisible();
});

test('expiry during review clears private content and requires explicit resubmission', async ({ page, demoAccount }) => {
  let attempts = 0;
  let expired = false;
  const account = demoAccount('demo-department-science');
  await page.route('**/api/me', async (route) => {
    if (expired) await route.fulfill({ status: 401, json: { error: { code: 'SESSION_EXPIRED' } } });
    else await route.continue();
  });
  await page.route('**/api/auth/session', async (route) => {
    const response = await route.fetch();
    if (response.status() === 201) expired = false;
    await route.fulfill({ response });
  });
  await page.route('**/api/staff/records/*/review', async (route) => {
    attempts += 1;
    if (attempts === 1) {
      // Model the backend's expired-write response while preserving the shared demo fixture.
      expired = true;
      await route.fulfill({ status: 401, json: { error: { code: 'SESSION_EXPIRED' } } });
    } else {
      await route.fulfill({ status: 204 });
    }
  });
  await signIn(page, account);
  const review = page.getByRole('button', { name: /Mark .* reviewed/ });
  await review.click();
  await expect(page.getByRole('status')).toHaveText(/Your session expired/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeFocused();
  await expect(page.getByText('Fictional science enrollment record')).toHaveCount(0);
  // Firebase records authentication time to whole seconds.
  const nextSecond = Math.floor(Date.now() / 1000) * 1000 + 1000;
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, nextSecond - Date.now()) + 30));
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(review).toBeVisible();
  expect(attempts).toBe(1);
  await review.click();
  await expect(page.getByText('Review saved.')).toBeVisible();
  expect(attempts).toBe(2);
});
