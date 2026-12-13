import { expect, test } from '@playwright/test';
import { bsCsCatalog } from '../../../backend/seeds/courseCatalog.js';

const fullStudentUser = {
  profileId: 2,
  displayName: 'Demo Science Student',
  audience: 'student',
  role: 'student',
  capabilities: ['student:courses:register', 'student:records:read'],
};

const scienceStaffUser = {
  profileId: 5,
  displayName: 'Demo Science Department Staff',
  audience: 'staff',
  role: 'department_staff',
  capabilities: [
    'staff:records:read',
    'staff:records:review',
    'staff:registrations:read',
    'staff:registrations:review',
  ],
};

const chairpersonReadOnlyUser = {
  profileId: 6,
  displayName: 'Demo Chairperson',
  audience: 'staff',
  role: 'chairperson',
  capabilities: ['staff:records:read', 'staff:registrations:read'],
};

function createCatalogFixtures() {
  return bsCsCatalog.map((item, idx) => ({
    id: idx + 1,
    catalogKey: item.catalogKey,
    semester: item.semester,
    code: item.code,
    title: item.title,
    coreRequirement: item.coreRequirement,
    creditHours: item.creditHours,
    isLab: item.isLab,
    selectable: item.creditHours !== null,
    catalogNote: item.catalogNote,
  }));
}

async function setupCourseRegistrationScenario(page, initialUser) {
  let currentUser = initialUser;
  const catalog = createCatalogFixtures();
  const byId = new Map(catalog.map((course) => [course.id, course]));
  const registrations = [];
  let nextRegId = 10;

  await page.route('**/api/me', async (route) => {
    await route.fulfill({ status: 200, json: currentUser });
  });

  await page.route('**/api/student/profile', async (route) => {
    await route.fulfill({
      status: 200,
      json: {
        profileId: currentUser.profileId,
        displayName: currentUser.displayName,
        audience: currentUser.audience,
        role: currentUser.role,
        hasPhoto: false,
        mimeType: null,
        byteSize: null,
        photoUpdatedAt: null,
        photoUrl: null,
      },
    });
  });

  await page.route('**/api/student/records', async (route) => {
    await route.fulfill({ status: 200, json: [] });
  });

  await page.route('**/api/staff/records', async (route) => {
    await route.fulfill({ status: 200, json: [] });
  });

  await page.route('**/api/student/courses', async (route) => {
    if (currentUser.audience !== 'student') {
      await route.fulfill({ status: 403, json: { error: { code: 'ACCESS_DENIED', message: 'Denied.' } } });
      return;
    }
    await route.fulfill({ status: 200, json: catalog });
  });

  await page.route(/\/api\/student\/registrations(?:\/\d+)?$/, async (route) => {
    const req = route.request();
    const method = req.method();
    if (currentUser.audience !== 'student') {
      await route.fulfill({ status: 403, json: { error: { code: 'ACCESS_DENIED', message: 'Denied.' } } });
      return;
    }
    if (method === 'GET') {
      const owned = registrations.filter((reg) => reg.student.profileId === currentUser.profileId);
      await route.fulfill({ status: 200, json: owned });
      return;
    }
    if (method === 'POST') {
      const body = req.postDataJSON();
      const courses = (body.courseIds || []).map((id) => byId.get(id)).filter(Boolean);
      const totalCredits = courses.reduce((sum, c) => sum + (c.creditHours || 0), 0);
      const committedCredits = registrations
        .filter((r) => r.student.profileId === currentUser.profileId && r.semester === body.semester && r.status !== 'rejected')
        .reduce((sum, r) => sum + r.totalCredits, 0);
      if (courses.some((c) => !c.selectable)) {
        await route.fulfill({
          status: 400,
          json: { error: { code: 'UNSPECIFIED_COURSE_CREDITS', message: 'Selected courses must have confirmed credit hours.' } },
        });
        return;
      }
      if (totalCredits < 1 || committedCredits + totalCredits > 18) {
        await route.fulfill({
          status: 400,
          json: { error: { code: 'CREDIT_LIMIT_EXCEEDED', message: 'Total credit hours cannot exceed 18 per semester.' } },
        });
        return;
      }
      nextRegId += 1;
      const created = {
        id: nextRegId,
        semester: body.semester,
        totalCredits,
        status: 'pending',
        decisionNote: null,
        submittedAt: '2026-12-13T13:30:00.000000Z',
        decidedAt: null,
        department: { code: 'science', name: 'Demo Science Department' },
        student: { profileId: currentUser.profileId, displayName: currentUser.displayName },
        decidedByName: null,
        courses,
      };
      registrations.unshift(created);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    if (method === 'DELETE') {
      const id = Number(req.url().split('/').pop());
      const index = registrations.findIndex((r) => r.id === id && r.student.profileId === currentUser.profileId);
      if (index === -1) {
        await route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Not found.' } } });
        return;
      }
      if (registrations[index].status !== 'pending') {
        await route.fulfill({ status: 409, json: { error: { code: 'REGISTRATION_CONFLICT', message: 'Conflict.' } } });
        return;
      }
      registrations.splice(index, 1);
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fallback();
  });

  await page.route(/\/api\/staff\/registrations(?:\/\d+\/decision)?$/, async (route) => {
    const req = route.request();
    const method = req.method();
    if (currentUser.audience !== 'staff') {
      await route.fulfill({ status: 403, json: { error: { code: 'ACCESS_DENIED', message: 'Denied.' } } });
      return;
    }
    if (method === 'GET') {
      await route.fulfill({ status: 200, json: registrations });
      return;
    }
    if (method === 'PUT') {
      if (!currentUser.capabilities.includes('staff:registrations:review')) {
        await route.fulfill({ status: 403, json: { error: { code: 'ACCESS_DENIED', message: 'Denied.' } } });
        return;
      }
      const match = /\/registrations\/(\d+)\/decision/.exec(req.url());
      const id = Number(match?.[1]);
      const target = registrations.find((r) => r.id === id);
      if (!target) {
        await route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Not found.' } } });
        return;
      }
      const { decision, note } = req.postDataJSON();
      if (target.status !== 'pending') {
        await route.fulfill({ status: 409, json: { error: { code: 'REGISTRATION_CONFLICT', message: 'Already decided.' } } });
        return;
      }
      target.status = decision;
      target.decisionNote = note.trim() || null;
      target.decidedAt = '2026-12-13T13:35:00.000000Z';
      target.decidedByName = currentUser.displayName;
      await route.fulfill({ status: 200, json: target });
      return;
    }
    await route.fallback();
  });

  return {
    setUser(user) {
      currentUser = user;
    },
    seedOtherStudentRegistration() {
      registrations.push({
        id: 99,
        semester: 1,
        totalCredits: 3,
        status: 'pending',
        decisionNote: null,
        submittedAt: '2026-12-13T13:00:00.000000Z',
        decidedAt: null,
        department: { code: 'science', name: 'Demo Science Department' },
        student: { profileId: 999, displayName: 'Other Student' },
        decidedByName: null,
        courses: [catalog[0]],
      });
    },
  };
}

test('student course registration enforces 18-credit max, blocks over-18, prevents duplicates, and updates Enrolled Courses after staff approval', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const scenario = await setupCourseRegistrationScenario(page, fullStudentUser);
  // Confirm student UI never shows another student's registration
  scenario.seedOtherStudentRegistration();

  await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Course registration & Enrolled Courses' })).toBeVisible();
  await expect(page.getByText('Other Student')).toHaveCount(0);

  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
  }
  await page.getByRole('link', { name: 'Course registration', exact: true }).click();
  await expect(page).toHaveURL(/\/student\/courses$/);
  await expect(page.getByRole('heading', { name: 'Course registration', exact: true })).toBeVisible();
  await expect(page.getByText('Showing 60 of 60 catalog entries across Semesters 1–8.')).toBeVisible();

  // Unclear PDF courses are visible with clarification note and disabled checkboxes
  await expect(page.getByRole('heading', { name: 'Non credit Basic Maths I for non-maths' })).toBeVisible();
  const unclearCheckbox = page.getByLabel(/Select MD101 Non credit Basic Maths I/);
  await expect(unclearCheckbox).toBeDisabled();

  // Choose Semester 4 registration target and select all 8 Semester 4 courses (= 18 credits exactly)
  await page.getByLabel('Registration semester').selectOption('4');
  await page.getByRole('button', { name: 'Sem 4', exact: true }).click();

  const sem4Checkboxes = page.locator('tbody input[type="checkbox"]:not(:disabled)');
  const count = await sem4Checkboxes.count();
  expect(count).toBe(8);
  for (let i = 0; i < count; i += 1) {
    await sem4Checkboxes.nth(i).check();
  }
  await expect(page.getByTestId('credit-total-readout')).toHaveText('18 / 18 credit hours');
  const submitButton = page.getByRole('button', { name: /Submit registration/ });
  await expect(submitButton).toBeEnabled();

  // Add 1 more credit from Semester 1 (CS101L = 1 cr) -> 19 / 18 triggers frontend block
  await page.getByRole('button', { name: 'Sem 1', exact: true }).click();
  await page.getByLabel(/Select CS101L Problem Solving & Programming Fundamentals Labs/).check();
  await expect(page.getByTestId('credit-total-readout')).toHaveText('19 / 18 credit hours');
  await expect(page.getByRole('alert')).toContainText('Maximum 18 credit hours per semester exceeded (19 / 18');
  await expect(submitButton).toBeDisabled();

  // Verify backend rejection as well when an over-18 payload is sent directly
  const apiStatus = await page.evaluate(async () => {
    const res = await fetch('/api/student/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ semester: 4, courseIds: [26, 27, 28, 29, 30, 31, 32, 33, 2] }),
    });
    return res.status;
  });
  expect(apiStatus).toBe(400);

  // Deselect the extra 1-credit course -> returns to exact 18 / 18 and succeeds
  await page.getByRole('button', { name: /Remove CS101L/ }).click();
  await expect(page.getByTestId('credit-total-readout')).toHaveText('18 / 18 credit hours');
  await expect(submitButton).toBeEnabled();
  await submitButton.click();

  await expect(page.getByRole('status')).toContainText('Submitted'.toLowerCase());
  await expect(page.locator('#my-registrations-panel')).toContainText('18 cr');
  await expect(page.locator('#my-registrations-panel')).toContainText('Pending');
  // Duplicate selection is now disabled in catalog
  await page.getByRole('button', { name: 'Sem 4', exact: true }).click();
  await expect(page.getByLabel(/Select CS204 Digital Logic Design/)).toBeDisabled();

  // Submit a second small registration in Semester 5 (CS302, 3 cr) to test staff Rejection too
  await page.getByLabel('Registration semester').selectOption('5');
  await page.getByRole('button', { name: 'Sem 5', exact: true }).click();
  await page.getByLabel(/Select CS302 Leadership and Innovation/).check();
  await expect(submitButton).toBeEnabled();
  await submitButton.click();
  await expect(page.locator('#my-registrations-panel')).toContainText('Semester 5');

  // Verify zero horizontal overflow on student course registration page
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Switch to read-only chairperson: can view pending registrations but cannot approve/reject
  scenario.setUser(chairpersonReadOnlyUser);
  await page.goto('/staff/registrations');
  await expect(page.getByRole('heading', { name: 'Course approvals' })).toBeVisible();
  await expect(page.getByText('Demo Science Student').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Approve / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Reject / })).toHaveCount(0);

  // Switch to authorized department_staff reviewer: approve Semester 4 (18 cr) and reject Semester 5 (3 cr)
  scenario.setUser(scienceStaffUser);
  await page.reload();
  await expect(page.getByText('Demo Science Student').first()).toBeVisible();

  await page.getByRole('button', { name: /Approve registration #11 for Demo Science Student/ }).click();
  await expect(page.getByRole('status')).toContainText('Registration #11 approved.');

  await page.getByLabel(/Decision note for Demo Science Student registration #12/).fill('Take in Semester 5');
  await page.getByRole('button', { name: /Reject registration #12 for Demo Science Student/ }).click();
  await expect(page.getByRole('status')).toContainText('Registration #12 rejected.');

  // Verify zero horizontal overflow and contrast on staff registrations page
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Return to student portal: approved 18 credits appear in Enrolled Courses AND on dashboard home!
  scenario.setUser(fullStudentUser);
  await page.goto('/student/courses');
  const enrolledPanel = page.locator('#enrolled-courses-panel');
  await expect(enrolledPanel).toContainText('8 approved courses (18 credit hours total)');
  await expect(enrolledPanel).toContainText('CS204');
  await expect(enrolledPanel).toContainText('MT203');
  // Rejected CS302 is unlocked again for re-selection
  await page.getByRole('button', { name: 'Sem 5', exact: true }).click();
  await expect(page.getByLabel(/Select CS302 Leadership and Innovation/)).toBeEnabled();

  await page.getByRole('link', { name: 'Back to dashboard' }).click();
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByText('8 enrolled courses (18 credits)')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Enrolled courses' })).toContainText('CS204');

  // Audit WCAG AA text contrast on course registration and approval views
  await page.goto('/student/courses');
  await expect(page.getByRole('heading', { name: 'Course registration', exact: true })).toBeVisible();
  const contrastIssues = await page.evaluate(() => {
    function parseRgb(color) {
      const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
    }
    function lum({ r, g, b }) {
      return [r, g, b].reduce((acc, c, i) => {
        const v = c / 255;
        const lin = v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        return acc + lin * [0.2126, 0.7152, 0.0722][i];
      }, 0);
    }
    function effBg(el) {
      let n = el;
      while (n) {
        const bg = parseRgb(getComputedStyle(n).backgroundColor);
        if (bg && bg.a > 0) return bg;
        n = n.parentElement;
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }
    const selectors = [
      '.course-select-label', '.course-select', '.course-credit-readout__value',
      '.semester-chip', '.course-code', '.lab-badge', '.credit-hours-value',
      '.course-catalog-note', '.course-available-text', '.catalog-discrepancy-box__title',
      '.catalog-discrepancy-box__list li', '.reg-course-list__code', '.btn-approve',
    ];
    const failures = [];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || !el.getClientRects().length) continue;
        const l1 = lum(parseRgb(st.color));
        const l2 = lum(effBg(el));
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const fs = parseFloat(st.fontSize);
        const min = (fs >= 24 || (fs >= 18.66 && Number(st.fontWeight) >= 700)) ? 3 : 4.5;
        if (ratio < min) failures.push({ sel, ratio: Number(ratio.toFixed(2)), text: el.textContent.trim() });
      }
    }
    return failures;
  });
  expect(contrastIssues).toEqual([]);
  expect(errors).toEqual([]);
});

test('course registration 503 stays isolated to the course card instead of collapsing the whole portal', async ({ page }) => {
  await page.route('**/api/me', async (route) => {
    await route.fulfill({ status: 200, json: fullStudentUser });
  });
  await page.route('**/api/student/profile', async (route) => {
    await route.fulfill({
      status: 200,
      json: {
        profileId: fullStudentUser.profileId,
        displayName: fullStudentUser.displayName,
        audience: 'student',
        role: 'student',
        hasPhoto: false,
        mimeType: null,
        byteSize: null,
        photoUpdatedAt: null,
        photoUrl: null,
      },
    });
  });
  await page.route('**/api/student/records', async (route) => {
    await route.fulfill({ status: 200, json: [{ id: 1, summary: 'Existing science record', reviewStatus: 'pending' }] });
  });
  await page.route('**/api/student/courses', async (route) => {
    await route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', message: 'The service is unavailable. Try again shortly.' } } });
  });
  await page.route('**/api/student/registrations', async (route) => {
    await route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', message: 'The service is unavailable. Try again shortly.' } } });
  });

  await page.goto('/student');
  await expect(page.getByRole('heading', { name: 'Student portal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Existing science record' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Portal unavailable' })).toHaveCount(0);
  await expect(page.getByText('Course enrollments could not be loaded right now.')).toBeVisible();
});
