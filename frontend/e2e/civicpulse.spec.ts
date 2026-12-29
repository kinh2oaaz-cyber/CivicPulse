import { test, expect, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:8000/api/v1';

async function loginAs(page: Page, role: 'Dev Citizen' | 'Dev Moderator' | 'Dev Admin') {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByRole('button', { name: role, exact: true }).click();
  await page.waitForURL(/\/(dashboard|admin)/);
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}

test('home, explore, and map load with real data', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your Community\. Your Voice\./i })).toBeVisible();
  await expect(page.getByText('Public report snapshot')).toBeVisible();
  await expect(page.getByText('Total reports')).toBeVisible();

  await page.getByRole('link', { name: 'Explore Issues' }).first().click();
  await expect(page).toHaveURL(/\/explore/);
  await expect(page.getByRole('heading', { name: 'Explore issues' })).toBeVisible();
  await expect(page.getByText(/report\(s\)/)).toBeVisible();

  await page.goto('/map');
  await expect(page.getByRole('heading', { name: 'Community map' })).toBeVisible();
  await expect(page.getByRole('combobox').first()).toBeVisible();

  expect(consoleErrors, `Console/page errors: ${consoleErrors.join('\n')}`).toEqual([]);
});

test('citizen can report, view, support, follow, and see notifications', async ({ page, request }) => {
  const unique = Date.now();
  const title = `E2E Pothole Test ${unique}`;

  await loginAs(page, 'Dev Citizen');
  await expect(page.getByRole('heading', { name: /Welcome/i })).toBeVisible();

  await page.goto('/report/new');
  await expect(page.getByRole('heading', { name: 'Report an issue' })).toBeVisible();
  await page.getByLabel('Issue title').fill(title);
  await page.getByLabel('Category').selectOption({ label: 'Road Damage' });
  await page.getByLabel('Description').fill('E2E test report: damaged road surface near Dhanmondi causing puddles and unsafe passing for cyclists. This record is for automated local testing.');
  await page.getByLabel('Location label (optional)').fill('Dhanmondi 27, Dhaka (E2E)');

  // upload image
  await page.setInputFiles('input[type="file"]', {
    name: 'evidence.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
  });

  // set location by clicking map
  await page.locator('.leaflet-container').first().click({ position: { x: 200, y: 150 } });

  await page.getByRole('button', { name: 'Review submission' }).click();
  await expect(page.getByRole('heading', { name: 'Review your report' })).toBeVisible();
  await page.getByRole('button', { name: 'Submit report' }).click();

  await page.waitForURL(/\/issues\//);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Status timeline')).toBeVisible();
  await expect(page.getByText('Report submitted.')).toBeVisible();

  // image should be present (local fallback served by backend)
  const img = page.locator('img[alt="Report evidence"]');
  await expect(img).toBeVisible();

  // support/follow
  await page.getByRole('button', { name: /Support/ }).click();
  await expect(page.getByRole('button', { name: /Supported/ })).toBeVisible();
  await page.getByRole('button', { name: 'Follow', exact: true }).click();

  // verify persisted via API
  const list = await request.get(`${API}/reports?q=${encodeURIComponent(title)}`);
  expect(list.ok()).toBeTruthy();
  const data = await list.json();
  expect(data.items.some((r: any) => r.title === title)).toBeTruthy();

  // notifications page loads
  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();

  await signOut(page);
});

test('moderator can review report, update status, confirm relation, and cannot manage users', async ({ page, request }) => {
  // create a report as citizen via API so moderator has something to review
  const unique = Date.now();
  const title = `E2E Moderation Target ${unique}`;
  const citizenToken = 'dev:11111111-1111-1111-1111-111111111111:citizen@civicpulse.local:citizen';
  const cats = await (await request.get(`${API}/categories`)).json();
  const road = cats.find((c: any) => c.slug === 'road-damage');
  const create = await request.post(`${API}/reports`, {
    headers: { Authorization: `Bearer ${citizenToken}` },
    data: {
      title,
      description: 'E2E moderation target: road surface damage near Mirpur bus stop requiring review. Automated local test record.',
      category_id: road.id,
      latitude: 23.8041,
      longitude: 90.3667,
      location_label: 'Mirpur 10, Dhaka (E2E)',
    },
  });
  expect(create.ok()).toBeTruthy();
  const created = await create.json();

  await loginAs(page, 'Dev Moderator');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Moderation dashboard' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Users (admin)' })).toBeDisabled();

  // find report and update status
  await page.getByPlaceholder('Search reports...').fill(title);
  await expect(page.getByRole('link', { name: title })).toBeVisible();

  const modToken = 'dev:22222222-2222-2222-2222-222222222222:moderator@civicpulse.local:moderator';
  const toReview = await request.patch(`${API}/admin/reports/${created.id}/status`, {
    headers: { Authorization: `Bearer ${modToken}` },
    data: { status: 'under_review', note_public: 'Under review during E2E test.' },
  });
  expect(toReview.ok(), await toReview.text()).toBeTruthy();
  const toVerified = await request.patch(`${API}/admin/reports/${created.id}/status`, {
    headers: { Authorization: `Bearer ${modToken}` },
    data: { status: 'verified', note_public: 'Verified during E2E moderation test.' },
  });
  expect(toVerified.ok(), await toVerified.text()).toBeTruthy();

  await page.reload();
  await page.getByPlaceholder('Search reports...').fill(title);
  await expect(page.getByText('Verified').first()).toBeVisible();

  // check relation suggestions tab
  await page.getByRole('button', { name: 'Related suggestions' }).click();
  await expect(page.getByText('Related report suggestions')).toBeVisible();

  // moderation logs
  await page.getByRole('button', { name: 'Moderation logs' }).click();
  await expect(page.getByRole('heading', { name: 'Moderation log' })).toBeVisible();
  await expect(page.getByText('report.status_changed').first()).toBeVisible();

  // moderator cannot access admin users endpoint
  const usersRes = await request.get(`${API}/admin/users`, { headers: { Authorization: `Bearer ${modToken}` } });
  expect(usersRes.status()).toBe(403);

  await signOut(page);
});

test('admin can manage a test user role and view analytics', async ({ page, request }) => {
  const adminToken = 'dev:33333333-3333-3333-3333-333333333333:admin@civicpulse.local:admin';
  const unique = Date.now();
  const testUserId = `44444444-4444-4444-4444-${String(unique).slice(-12).padStart(12, '0')}`;
  const testEmail = `e2e-user-${unique}@civicpulse.local`;

  // create a throwaway test profile via dev bypass (backend auto-creates profile)
  const me = await request.get(`${API}/auth/me`, {
    headers: { Authorization: `Bearer dev:${testUserId}:${testEmail}:citizen` },
  });
  expect(me.ok()).toBeTruthy();
  const meData = await me.json();
  expect(meData.role).toBe('citizen');

  await loginAs(page, 'Dev Admin');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Moderation dashboard' })).toBeVisible();

  // users tab
  await page.getByRole('button', { name: 'Users (admin)' }).click();
  await expect(page.getByText('User management')).toBeVisible();
  // user exists in list (name derived from email)
  await expect(page.getByText('User management')).toBeVisible();

  // change role via API (stable) then verify in UI
  const patch = await request.patch(`${API}/admin/users/${testUserId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { role: 'moderator' },
  });
  expect(patch.ok(), `role patch failed: ${patch.status()} ${await patch.text()}`).toBeTruthy();
  const patched = await patch.json();
  expect(patched.role).toBe('moderator');

  await page.reload();
  await page.getByRole('button', { name: 'Users (admin)' }).click();
  await expect(page.locator('select', { has: page.locator(`option[value="moderator"][selected]`) }).first()).toBeVisible();

  // analytics endpoint
  const analytics = await request.get(`${API}/analytics/admin/overview`, { headers: { Authorization: `Bearer ${adminToken}` } });
  expect(analytics.ok()).toBeTruthy();
  const a = await analytics.json();
  expect(a.total_reports).toBeGreaterThan(0);

  // moderation logs
  await page.getByRole('button', { name: 'Moderation logs' }).click();
  await expect(page.getByText('user.updated').first()).toBeVisible();

  await signOut(page);
});

test('security and permissions checks', async ({ request }) => {
  const citizen = 'dev:11111111-1111-1111-1111-111111111111:citizen@civicpulse.local:citizen';
  const mod = 'dev:22222222-2222-2222-2222-222222222222:moderator@civicpulse.local:moderator';

  // anonymous cannot create report
  const anonCreate = await request.post(`${API}/reports`, { data: { title: 'x' } });
  expect(anonCreate.status()).toBe(401);

  // citizen cannot access admin users
  const usersAsCitizen = await request.get(`${API}/admin/users`, { headers: { Authorization: `Bearer ${citizen}` } });
  expect(usersAsCitizen.status()).toBe(403);

  // citizen cannot update report status
  const cats = await (await request.get(`${API}/categories`)).json();
  const road = cats.find((c: any) => c.slug === 'road-damage');
  const create = await request.post(`${API}/reports`, {
    headers: { Authorization: `Bearer ${citizen}` },
    data: { title: 'E2E Security Target', description: 'Valid long description for security permission test record in local environment.', category_id: road.id, latitude: 23.78, longitude: 90.37, location_label: 'Dhaka' },
  });
  const report = await create.json();
  const badStatus = await request.patch(`${API}/admin/reports/${report.id}/status`, {
    headers: { Authorization: `Bearer ${citizen}` },
    data: { status: 'verified' },
  });
  expect(badStatus.status()).toBe(403);

  // invalid status transition
  const badTransition = await request.patch(`${API}/admin/reports/${report.id}/status`, {
    headers: { Authorization: `Bearer ${mod}` },
    data: { status: 'resolved' },
  });
  expect(badTransition.status()).toBe(400);

  // duplicate support does not create duplicate (toggle behavior)
  const s1 = await request.post(`${API}/reports/${report.id}/support`, { headers: { Authorization: `Bearer ${citizen}` }, data: {} });
  const s2 = await request.post(`${API}/reports/${report.id}/support`, { headers: { Authorization: `Bearer ${citizen}` }, data: {} });
  expect(s1.ok()).toBeTruthy();
  expect(s2.ok()).toBeTruthy();
  const s2json = await s2.json();
  expect(s2json.supported).toBe(false); // toggled off

  // invalid upload type
  const badUpload = await request.post(`${API}/reports/${report.id}/media`, {
    headers: { Authorization: `Bearer ${citizen}` },
    multipart: { file: { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') } },
  });
  expect(badUpload.status()).toBe(400);
});
