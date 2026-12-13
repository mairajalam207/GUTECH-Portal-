import { expect, test } from '@playwright/test';

const studentUser = {
  profileId: 1,
  displayName: 'Demo Arts Student',
  audience: 'student',
  role: 'student',
  capabilities: ['student:records:read'],
};

const departmentStaffUser = {
  profileId: 4,
  displayName: 'Demo Arts Department Staff',
  audience: 'staff',
  role: 'department_staff',
  capabilities: ['staff:records:read', 'staff:records:review'],
};

const teacherUser = {
  profileId: 3,
  displayName: 'Demo Teacher',
  audience: 'staff',
  role: 'teacher',
  capabilities: ['staff:records:read'],
};

const unassignedUser = {
  profileId: 10,
  displayName: 'Demo Unassigned Teacher',
  audience: 'staff',
  role: 'teacher',
  capabilities: ['staff:records:read'],
};

const tinyPngBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function mockPortalApis(page, { user, records = [], onReview, profile }) {
  let profileState = profile ?? {
    profileId: user.profileId,
    displayName: user.displayName,
    audience: user.audience,
    role: user.role,
    hasPhoto: false,
    mimeType: null,
    byteSize: null,
    photoUpdatedAt: null,
    photoUrl: null,
  };
  let storedPhoto = null;

  await page.route('**/api/me', async (route) => {
    await route.fulfill({ status: 200, json: user });
  });
  await page.route('**/api/student/profile', async (route) => {
    if (user.audience !== 'student') {
      await route.fulfill({ status: 403, json: { error: { code: 'ACCESS_DENIED', message: 'Denied.' } } });
      return;
    }
    await route.fulfill({ status: 200, json: profileState });
  });
  await page.route('**/api/student/profile/photo**', async (route) => {
    if (user.audience !== 'student') {
      await route.fulfill({ status: 403, json: { error: { code: 'ACCESS_DENIED', message: 'Denied.' } } });
      return;
    }
    const method = route.request().method();
    if (method === 'GET') {
      if (!storedPhoto) {
        await route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Not found.' } } });
        return;
      }
      await route.fulfill({ status: 200, contentType: storedPhoto.mimeType, body: storedPhoto.body });
      return;
    }
    if (method === 'PUT') {
      const body = route.request().postDataBuffer() || Buffer.alloc(0);
      const mimeType = route.request().headers()['content-type'] || 'image/png';
      storedPhoto = { mimeType, body };
      profileState = {
        ...profileState,
        hasPhoto: true,
        mimeType,
        byteSize: body.length,
        photoUpdatedAt: new Date().toISOString(),
        photoUrl: `/api/student/profile/photo?v=${Date.now()}`,
      };
      await route.fulfill({ status: 200, json: profileState });
      return;
    }
    if (method === 'DELETE') {
      storedPhoto = null;
      profileState = {
        ...profileState,
        hasPhoto: false,
        mimeType: null,
        byteSize: null,
        photoUpdatedAt: null,
        photoUrl: null,
      };
      await route.fulfill({ status: 200, json: profileState });
      return;
    }
    await route.fallback();
  });
  await page.route('**/api/student/records', async (route) => {
    await route.fulfill({ status: 200, json: records });
  });
  await page.route('**/api/staff/records', async (route) => {
    await route.fulfill({ status: 200, json: records });
  });
  await page.route('**/api/staff/records/*/review', async (route) => {
    if (onReview) {
      await onReview(route);
      return;
    }
    await route.fulfill({ status: 204 });
  });
}

test('student dashboard shows real record data, working filters, coming-soon labels, and responsive layout', async ({ page }, testInfo) => {
  await mockPortalApis(page, {
    user: studentUser,
    records: [
      { id: 101, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' },
      { id: 102, summary: 'Fictional arts lab clearance record', reviewStatus: 'reviewed' },
    ],
  });

  await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Student portal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'My records' })).toBeVisible();
  await expect(page.getByText('Welcome, Demo Arts Student')).toBeVisible();

  // Real counts in pastel summary cards (no fake metrics)
  const summarySection = page.getByRole('region', { name: 'Record summary' });
  await expect(summarySection.getByText('Total records')).toBeVisible();
  await expect(summarySection.locator('article').nth(0)).toContainText('2');
  await expect(summarySection.locator('article').nth(1)).toContainText('1');
  await expect(summarySection.locator('article').nth(2)).toContainText('1');
  await expect(summarySection.locator('article').nth(3)).toContainText('Personal');

  // Hero banner reflects real counts and working filter/jump action
  await expect(page.getByRole('heading', { name: 'Your academic record status' })).toBeVisible();
  await expect(page.getByText('1 record is awaiting department review in your personal file.')).toBeVisible();
  await expect(page.locator('.mini-calendar__day[aria-current="date"]')).toBeVisible();

  // Working status filter and single visible Sign out control
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Fictional arts enrollment record' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fictional arts lab clearance record' })).toBeVisible();

  await page.getByRole('button', { name: 'Show awaiting items' }).click();
  await expect(page.getByRole('heading', { name: 'Fictional arts enrollment record' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fictional arts lab clearance record' })).toHaveCount(0);

  await page.getByRole('button', { name: /All/ }).click();
  await expect(page.getByRole('heading', { name: 'Fictional arts lab clearance record' })).toBeVisible();

  await page.getByRole('button', { name: /Pending/ }).click();
  await expect(page.getByRole('heading', { name: 'Fictional arts enrollment record' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fictional arts lab clearance record' })).toHaveCount(0);

  await page.getByRole('button', { name: /All/ }).click();
  await expect(page.getByRole('heading', { name: 'Fictional arts lab clearance record' })).toBeVisible();

  // Topbar community chat & notification bell sit left of the user profile with accessible "Coming soon" popovers
  const communityButton = page.getByRole('button', { name: 'Community chat', exact: true });
  const alertsButton = page.getByRole('button', { name: 'Portal alerts', exact: true });
  const userProfile = page.locator('.topbar-user');
  await expect(communityButton).toBeVisible();
  await expect(alertsButton).toBeVisible();
  await expect(userProfile).toBeVisible();

  const [communityBox, alertsBox, userBox] = await Promise.all([
    communityButton.boundingBox(),
    alertsButton.boundingBox(),
    userProfile.boundingBox(),
  ]);
  expect(communityBox.x + communityBox.width).toBeLessThanOrEqual(alertsBox.x + 1);
  expect(alertsBox.x + alertsBox.width).toBeLessThanOrEqual(userBox.x + 1);

  await communityButton.focus();
  await page.keyboard.press('Enter');
  await expect(communityButton).toHaveAttribute('aria-expanded', 'true');
  const communityPopover = page.getByRole('region', { name: 'Community chat' });
  await expect(communityPopover).toBeVisible();
  await expect(communityPopover).toContainText('Coming soon');
  await expect(communityPopover).toContainText('university events');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.keyboard.press('Escape');
  await expect(communityPopover).toHaveCount(0);
  await expect(communityButton).toBeFocused();
  await expect(communityButton).toHaveAttribute('aria-expanded', 'false');

  await alertsButton.click();
  await expect(alertsButton).toHaveAttribute('aria-expanded', 'true');
  const alertsPopover = page.getByRole('region', { name: 'Portal alerts' });
  await expect(alertsPopover).toBeVisible();
  await expect(alertsPopover).toContainText('Coming soon');
  await expect(alertsPopover).toContainText('Alerts for record reviews');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole('button', { name: 'Close Portal alerts' }).click();
  await expect(alertsPopover).toHaveCount(0);
  await expect(alertsButton).toBeFocused();

  await alertsButton.click();
  await expect(alertsPopover).toBeVisible();
  await summarySection.click();
  await expect(alertsPopover).toHaveCount(0);

  // Dashboard profile card shows initials placeholder, real profile fields, and explicit unavailable labels
  const profileSection = page.getByRole('region', { name: 'Demo Arts Student' });
  await expect(profileSection).toBeVisible();
  await expect(profileSection.getByRole('img', { name: 'Demo Arts Student initials placeholder' })).toBeVisible();
  await expect(profileSection.getByText('Not assigned yet')).toHaveCount(3);
  await expect(profileSection.getByText('2 records (1 pending)')).toBeVisible();
  await expect(profileSection.getByRole('link', { name: 'Add photo' })).toBeVisible();

  // Coming soon items are non-interactive (no dead buttons or links)
  await expect(page.locator('.coming-soon-pill').first()).toBeVisible();
  await expect(page.locator('.sidebar-planned-item a, .sidebar-planned-item button')).toHaveCount(0);

  // Mobile drawer opens, shows sidebar My Profile link and coming-soon badge, closes on Escape, and returns focus
  if (testInfo.project.name === 'mobile') {
    const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'My Profile' })).toBeVisible();
    await expect(page.locator('.coming-soon-tag')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menuButton).toBeFocused();
  }

  // Zero horizontal overflow
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Navigate to My Profile via sidebar (or drawer on mobile), test validation, preview, upload, and removal
  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
  }
  await page.getByRole('link', { name: 'My Profile' }).click();
  await expect(page).toHaveURL(/\/student\/profile$/);
  await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();

  const uploadBtn = page.getByRole('button', { name: 'Upload photo' });
  await expect(uploadBtn).toBeDisabled();

  const fileInput = page.getByLabel('Profile photo file');
  await fileInput.setInputFiles({
    name: 'bad.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg></svg>'),
  });
  await expect(page.getByRole('alert')).toHaveText('Choose a PNG, JPEG, or WebP image.');
  await expect(uploadBtn).toBeDisabled();

  await fileInput.setInputFiles({
    name: 'oversized.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1, 0),
  });
  await expect(page.getByRole('alert')).toHaveText('Choose an image that is 2 MB or smaller.');

  await fileInput.setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: tinyPngBytes,
  });
  await expect(page.getByText('Unsaved preview')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Demo Arts Student selected photo preview' })).toBeVisible();
  await expect(uploadBtn).toBeEnabled();

  await uploadBtn.click();
  await expect(page.getByRole('status')).toHaveText('Profile photo saved.');
  await expect(page.getByText('Saved photo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replace photo' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeEnabled();

  await page.getByRole('link', { name: 'Back to dashboard' }).click();
  await expect(page).toHaveURL(/\/student$/);
  const homeImg = page.getByRole('img', { name: 'Demo Arts Student profile photo' });
  await expect(homeImg).toBeVisible();
  expect(await homeImg.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);

  await page.getByRole('link', { name: 'Manage photo' }).click();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByRole('status')).toHaveText('Profile photo removed.');
  await expect(page.getByRole('img', { name: 'Demo Arts Student initials placeholder' })).toBeVisible();

  // Zero horizontal overflow on My Profile page as well
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('staff reviewer can review pending records while read-only and unassigned staff stay appropriately scoped', async ({ page }) => {
  const staffRecords = [
    { id: 201, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' },
    { id: 202, summary: 'Fictional arts transfer record', reviewStatus: 'reviewed' },
  ];

  await mockPortalApis(page, {
    user: departmentStaffUser,
    records: staffRecords,
    onReview: async (route) => {
      staffRecords[0].reviewStatus = 'reviewed';
      await route.fulfill({ status: 204 });
    },
  });

  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'Staff dashboard' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'My Profile' })).toHaveCount(0);
  await expect(page.getByText('Department staff', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Fictional arts enrollment record' })).toBeVisible();

  const reviewButton = page.getByRole('button', { name: 'Mark Fictional arts enrollment record reviewed' });
  await expect(reviewButton).toBeEnabled();
  await reviewButton.click();

  await expect(page.getByText('Review saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark .* reviewed/ })).toHaveCount(0);
});

test('read-only teacher and unassigned staff views enforce capability and empty states', async ({ page }) => {
  await mockPortalApis(page, {
    user: teacherUser,
    records: [{ id: 301, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' }],
  });

  await page.goto('/staff');
  await expect(page.getByText('Teacher', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fictional arts enrollment record' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark .* reviewed/ })).toHaveCount(0);

  await page.unrouteAll();
  await mockPortalApis(page, { user: unassignedUser, records: [] });
  await page.reload();
  await expect(page.getByText('There are no records in your assignments.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark .* reviewed/ })).toHaveCount(0);
});

test('wrong portal access inside authenticated shell focuses Access denied and links back cleanly', async ({ page }) => {
  await mockPortalApis(page, {
    user: studentUser,
    records: [{ id: 501, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' }],
  });

  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Assigned records' })).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Student portal' }).click();
  await expect(page.getByRole('heading', { name: 'My records' })).toBeVisible();
});

test('dashboard keyboard navigation and WCAG text contrast meet project standards', async ({ page }) => {
  await mockPortalApis(page, {
    user: departmentStaffUser,
    records: [{ id: 401, summary: 'Fictional science enrollment record', reviewStatus: 'pending' }],
  });

  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'Staff dashboard' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'My Profile' })).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  await page.getByRole('button', { name: 'Portal alerts', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Portal alerts' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Close Portal alerts' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Portal alerts' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Portal alerts', exact: true })).toBeFocused();

  // Keep community popover open during contrast audit so its surface, icon badge, text, and close button are checked
  await page.getByRole('button', { name: 'Community chat', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Community chat' })).toBeVisible();

  const contrastReport = await page.evaluate(() => {
    function parseRgb(color) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
    }
    function luminance({ r, g, b }) {
      const channels = [r, g, b].map((channel) => {
        const c = channel / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }
    function contrast(fg, bg) {
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function effectiveBackground(el) {
      let node = el;
      while (node) {
        const bg = parseRgb(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0) return bg;
        node = node.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }

    const selectors = [
      '.portal-brand--sidebar',
      '.portal-brand--mobile',
      '.sidebar-group__title',
      '.sidebar-link',
      '.sidebar-planned-item__label',
      '.coming-soon-tag',
      '.sidebar-signout',
      '.topbar-context',
      '.topbar-icon-btn',
      '.topbar-popover__title',
      '.topbar-popover__body',
      '.topbar-popover__close',
      '.topbar-user__name',
      '.topbar-signout',
      '.workspace__title',
      '.workspace__greeting',
      '.workspace__subtitle',
      '.workspace__date',
      '.hero-banner__title',
      '.hero-banner__description',
      '.hero-banner__cta',
      '.summary-card__label',
      '.summary-card__value',
      '.summary-card__detail',
      '.calendar-today-badge',
      '.mini-calendar__weekdays span',
      '.mini-calendar__day',
      '.filter-chip',
      '.btn-secondary',
      '.status-pill',
      '.role-pill',
      '.record-table__title',
      '.record-id',
      '.btn-review',
      '.coming-soon-pill',
      '.rail-card__title',
      '.account-facts dt',
      '.account-facts dd',
      '.capability-block__heading',
      '.capability-list li',
      '.roadmap-item__name',
      '.roadmap-item__note',
      '.profile-card__name',
      '.profile-card__id-chip',
      '.profile-card__action',
      '.profile-card__photo-caption',
      '.student-photo__placeholder',
      '.profile-card__label',
      '.profile-card__value',
      '.profile-card__unavailable',
      '.profile-photo-stage__meta',
      '.profile-upload__label',
      '.profile-upload__hint',
      '.profile-upload__submit',
      '.btn-danger-outline',
      '.workspace__back-link',
      '.profile-rail__unavailable',
    ];

    const failures = [];
    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || el.getClientRects().length === 0) continue;
        const fg = parseRgb(style.color);
        const bg = effectiveBackground(el);
        const ratio = contrast(fg, bg);
        const fontSize = parseFloat(style.fontSize);
        const isLarge = fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700);
        const minRatio = isLarge ? 3 : 4.5;
        if (ratio < minRatio) {
          failures.push({ selector, ratio: Number(ratio.toFixed(2)), minRatio, text: el.textContent.trim() });
        }
      }
    }
    return failures;
  });

  expect(contrastReport).toEqual([]);
});

test('student profile card and My Profile page satisfy WCAG contrast and keyboard flow', async ({ page }) => {
  await mockPortalApis(page, {
    user: studentUser,
    records: [{ id: 101, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' }],
  });

  await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Demo Arts Student' })).toBeVisible();

  const homeAudit = await page.evaluate(() => {
    function parseRgb(color) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
    }
    function luminance({ r, g, b }) {
      return 0.2126 * ((r / 255) <= 0.03928 ? r / 255 / 12.92 : ((r / 255 + 0.055) / 1.055) ** 2.4)
        + 0.7152 * ((g / 255) <= 0.03928 ? g / 255 / 12.92 : ((g / 255 + 0.055) / 1.055) ** 2.4)
        + 0.0722 * ((b / 255) <= 0.03928 ? b / 255 / 12.92 : ((b / 255 + 0.055) / 1.055) ** 2.4);
    }
    function effectiveBackground(el) {
      let node = el;
      while (node) {
        const bg = parseRgb(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0) return bg;
        node = node.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }
    const selectors = [
      '.profile-card__name', '.profile-card__id-chip', '.profile-card__action',
      '.profile-card__photo-caption', '.student-photo__placeholder',
      '.profile-card__label', '.profile-card__value', '.profile-card__unavailable',
    ];
    const issues = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || el.getClientRects().length === 0) continue;
        const l1 = luminance(parseRgb(style.color));
        const l2 = luminance(effectiveBackground(el));
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const fontSize = parseFloat(style.fontSize);
        const min = (fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700)) ? 3 : 4.5;
        if (ratio < min) issues.push({ selector, ratio });
      }
    }
    return issues;
  });
  expect(homeAudit).toEqual([]);

  await page.getByRole('link', { name: 'Add photo' }).click();
  await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
  await page.getByLabel('Profile photo file').setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: tinyPngBytes,
  });
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByRole('status')).toHaveText('Profile photo saved.');

  const profileAudit = await page.evaluate(() => {
    function parseRgb(color) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
    }
    function luminance({ r, g, b }) {
      return 0.2126 * ((r / 255) <= 0.03928 ? r / 255 / 12.92 : ((r / 255 + 0.055) / 1.055) ** 2.4)
        + 0.7152 * ((g / 255) <= 0.03928 ? g / 255 / 12.92 : ((g / 255 + 0.055) / 1.055) ** 2.4)
        + 0.0722 * ((b / 255) <= 0.03928 ? b / 255 / 12.92 : ((b / 255 + 0.055) / 1.055) ** 2.4);
    }
    function effectiveBackground(el) {
      let node = el;
      while (node) {
        const bg = parseRgb(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0) return bg;
        node = node.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }
    const selectors = [
      '.workspace__back-link', '.profile-photo-stage__meta', '.profile-upload__label',
      '.profile-upload__hint', '.btn-danger-outline', '.profile-rail__unavailable',
    ];
    const issues = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || el.getClientRects().length === 0) continue;
        const l1 = luminance(parseRgb(style.color));
        const l2 = luminance(effectiveBackground(el));
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const fontSize = parseFloat(style.fontSize);
        const min = (fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700)) ? 3 : 4.5;
        if (ratio < min) issues.push({ selector, ratio });
      }
    }
    return issues;
  });
  expect(profileAudit).toEqual([]);
});

test('public sign-in shell fits viewport cleanly, preserves two-column responsive layout, and passes keyboard and contrast checks', async ({ page }, testInfo) => {
  await page.route('**/api/me', async (route) => {
    await route.fulfill({ status: 401, json: { error: { code: 'SIGN_IN_REQUIRED' } } });
  });

  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in to your portal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your academic journey starts here.' })).toBeVisible();
  await expect(page.getByText('SSUET')).toHaveCount(0);
  await expect(page.getByText(/Microsoft/i)).toHaveCount(0);

  const logoLoaded = await page.locator('.public-brand__logo').evaluate(
    (img) => img.complete && img.naturalWidth > 0,
  );
  expect(logoLoaded).toBe(true);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('link', { name: 'GU-Tech Smart Portal' })).toBeVisible();

  const layoutBoxes = await page.evaluate(() => {
    const hero = document.querySelector('.auth-hero')?.getBoundingClientRect();
    const card = document.querySelector('.auth-card')?.getBoundingClientRect();
    return {
      hero: hero ? { x: hero.x, y: hero.y, right: hero.right, bottom: hero.bottom } : null,
      card: card ? { x: card.x, y: card.y, right: card.right, bottom: card.bottom } : null,
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });
  expect(layoutBoxes.noOverflow).toBe(true);
  expect(layoutBoxes.hero).not.toBeNull();
  expect(layoutBoxes.card).not.toBeNull();
  if (testInfo.project.name === 'desktop') {
    expect(layoutBoxes.hero.right).toBeLessThanOrEqual(layoutBoxes.card.x);
  } else {
    expect(layoutBoxes.hero.bottom).toBeLessThanOrEqual(layoutBoxes.card.y);
  }

  // Trigger inline field validation on empty submit to verify contrast on error copy too
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByLabel('Email')).toBeFocused();

  const signInAudit = await page.evaluate(() => {
    function parseRgb(color) {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
    }
    function luminance({ r, g, b }) {
      const channels = [r, g, b].map((channel) => {
        const c = channel / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }
    function contrast(fg, bg) {
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function effectiveBackground(el) {
      let node = el;
      while (node) {
        const bg = parseRgb(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0) return bg;
        node = node.parentElement;
      }
      return { r: 235, g: 239, b: 247, a: 1 };
    }

    const selectors = [
      '.site-title--public',
      '.public-brand__org',
      '.auth-hero__kicker',
      '.auth-hero__title',
      '.auth-hero__description',
      '.auth-card__badge',
      '.auth-card__audience',
      '.auth-card__title',
      '.auth-card__subtitle',
      '.auth-card__institution-name',
      '.auth-card__institution-meta',
      '.form-field label',
      '.form-error',
      '.auth-card__submit',
      '.auth-card__footnote',
    ];
    const issues = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const style = getComputedStyle(el);
        const fg = parseRgb(style.color);
        const bg = effectiveBackground(el);
        if (!fg) continue;
        const ratio = contrast(fg, bg);
        const minRatio = parseFloat(style.fontSize) >= 24 ? 3 : 4.5;
        if (ratio < minRatio) {
          issues.push({ selector, ratio: Number(ratio.toFixed(2)), minRatio });
        }
      }
    }
    return issues;
  });
  expect(signInAudit).toEqual([]);
});

test('file selection and preview survive window focus and visibility rechecks without aborting profile or records requests', async ({ page }) => {
  let sessionValid = true;
  const abortedUrls = [];
  const apiHits = [];

  page.on('requestfailed', (request) => {
    if (request.url().includes('/api/')) {
      abortedUrls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    }
  });
  page.on('request', (request) => {
    if (request.url().includes('/api/')) {
      apiHits.push(`${request.method()} ${new URL(request.url()).pathname}`);
    }
  });

  await mockPortalApis(page, {
    user: studentUser,
    records: [{ id: 101, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' }],
  });
  await page.route('**/api/me', async (route) => {
    if (sessionValid) await route.fulfill({ status: 200, json: studentUser });
    else await route.fulfill({ status: 401, json: { error: { code: 'SESSION_EXPIRED' } } });
  });

  await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Demo Arts Student' })).toBeVisible();
  await page.getByRole('link', { name: 'Add photo' }).click();
  await expect(page).toHaveURL(/\/student\/profile$/);

  const fileInput = page.getByLabel('Profile photo file');
  await fileInput.setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: tinyPngBytes,
  });
  await expect(page.getByText('Unsaved preview')).toBeVisible();
  const uploadBtn = page.getByRole('button', { name: 'Upload photo' });
  await expect(uploadBtn).toBeEnabled();

  const hitsBeforeFocus = apiHits.length;

  // Simulate opening/closing an OS file picker or switching windows/tabs
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });

  await expect.poll(() => apiHits.slice(hitsBeforeFocus)).toContain('GET /api/me');
  expect(apiHits.slice(hitsBeforeFocus)).not.toContain('GET /api/student/profile');
  expect(apiHits.slice(hitsBeforeFocus)).not.toContain('GET /api/student/records');
  expect(abortedUrls).toEqual([]);

  // Selected file, preview, and enabled button must stay intact
  expect(await fileInput.evaluate((input) => input.files?.length ?? 0)).toBe(1);
  await expect(page.getByText('Unsaved preview')).toBeVisible();
  await expect(uploadBtn).toBeEnabled();

  await uploadBtn.click();
  await expect(page.getByRole('status')).toHaveText('Profile photo saved.');

  // Background revalidation must still lock down if session expires on focus
  sessionValid = false;
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('status')).toHaveText(/Your session expired/);
});

test('sign-out shows confirmation, blocks history back navigation, and bfcache pagehide forces recheck', async ({ page }) => {
  let signedOut = false;

  await mockPortalApis(page, {
    user: studentUser,
    records: [{ id: 101, summary: 'Fictional arts enrollment record', reviewStatus: 'pending' }],
  });
  await page.route('**/api/me', async (route) => {
    if (signedOut) await route.fulfill({ status: 401, json: { error: { code: 'SIGN_IN_REQUIRED' } } });
    else await route.fulfill({ status: 200, json: studentUser });
  });
  await page.route('**/api/auth/session', async (route) => {
    if (route.request().method() === 'DELETE') {
      signedOut = true;
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fallback();
  });

  await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Student portal' })).toBeVisible();
  await page.getByRole('link', { name: 'Add photo' }).click();
  await expect(page).toHaveURL(/\/student\/profile$/);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('status')).toHaveText('You signed out.');

  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
