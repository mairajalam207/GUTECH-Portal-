import { test, expect, signIn } from './fixtures.js';

test.skip(!process.env.DEMO_ACCOUNT_PASSWORD, 'Seed the local demo accounts and set DEMO_ACCOUNT_PASSWORD.');

for (const [department, other] of [['arts', 'science'], ['science', 'arts']]) {
  test(`the ${department} student sees only owned records`, async ({ page, demoAccount }) => {
    await signIn(page, demoAccount(`demo-student-${department}`));
    await expect(page.getByRole('heading', { name: 'My records' })).toBeVisible();
    await expect(page.getByText(`Fictional ${department} enrollment record`)).toBeVisible();
    await expect(page.getByText(`Fictional ${other} enrollment record`)).toHaveCount(0);
    await page.goto('/staff');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Staff dashboard' })).toHaveCount(0);
  });
}

const samplePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('student uploads, replaces, persists across refresh, isolates from other student, and removes profile photo', async ({
  page, demoAccount,
}, testInfo) => {
  await page.waitForTimeout(1050);
  await signIn(page, demoAccount('demo-student-science'));
  await expect(page.getByRole('heading', { name: 'Demo Science Student' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Demo Science Student initials placeholder' })).toBeVisible();

  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
  }
  await page.getByRole('link', { name: 'My Profile' }).click();
  await expect(page).toHaveURL(/\/student\/profile$/);

  const jpegBytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#204880';
    ctx.fillRect(0, 0, 2, 2);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const binary = atob(dataUrl.split(',')[1]);
    return Array.from(binary, (ch) => ch.charCodeAt(0));
  });

  const fileInput = page.getByLabel('Profile photo file');
  await fileInput.setInputFiles({
    name: 'science-student.png',
    mimeType: 'image/png',
    buffer: samplePng,
  });
  await expect(page.getByText('Unsaved preview')).toBeVisible();
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByRole('status')).toHaveText('Profile photo saved.');

  await page.getByRole('link', { name: 'Back to dashboard' }).click();
  await expect(page).toHaveURL(/\/student$/);
  const cardPhoto = page.getByRole('img', { name: 'Demo Science Student profile photo' });
  await expect(cardPhoto).toBeVisible();
  expect(await cardPhoto.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);

  // Photo remains persisted on dashboard after hard refresh
  await page.reload();
  await expect(cardPhoto).toBeVisible();
  expect(await cardPhoto.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);

  // Replace with JPEG via Manage photo link
  await page.getByRole('link', { name: 'Manage photo' }).click();
  await fileInput.setInputFiles({
    name: 'science-student.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(jpegBytes),
  });
  await page.getByRole('button', { name: 'Replace photo' }).click();
  await expect(page.getByRole('status')).toHaveText('Profile photo replaced.');
  await page.reload();
  await expect(page.getByRole('img', { name: 'Demo Science Student profile photo' })).toBeVisible();

  // Sign out and confirm another student sees only their own initials placeholder, not science student's photo
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await signIn(page, demoAccount('demo-student-arts'));
  await expect(page.getByRole('img', { name: 'Demo Arts Student initials placeholder' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Demo Science Student/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out' }).click();

  // Firebase records authentication time to whole seconds; wait for next second before re-authenticating same account.
  await page.waitForTimeout(1050);
  await signIn(page, demoAccount('demo-student-science'));
  await page.getByRole('link', { name: 'Manage photo' }).click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByRole('status')).toHaveText('Profile photo removed.');
  await page.getByRole('link', { name: 'Back to dashboard' }).click();
  await expect(page.getByRole('img', { name: 'Demo Science Student initials placeholder' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: 'Demo Science Student initials placeholder' })).toBeVisible();
});
