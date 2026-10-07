import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
const user = {
  id: 'test-user',
  name: 'Test Reader',
  email: 'reader@example.com',
  emailVerified: true,
};
const now = new Date().toISOString();
const image = {
  name: 'ui-upload-fixture.png',
  mimeType: 'image/png',
  buffer: readFileSync('public/icon-512.png'),
};
async function mockApi(page: Page) {
  await page.route('**/api/currency/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const value = path.endsWith('/auth/me')
      ? { user }
      : path.endsWith('/history')
        ? { total: 0, history: [] }
        : path.endsWith('/auth/challenge')
          ? {
              purpose: 'login',
              emailHint: 'r***@example.com',
              expiresAt: Date.now() + 300000,
              resendAt: Date.now() - 1000,
            }
          : path.endsWith('/auth/verify')
            ? { user }
            : path.endsWith('/auth/logout')
              ? { ok: true }
              : {
                  challengeId: 'test-challenge',
                  emailHint: 'r***@example.com',
                  expiresInSeconds: 300,
                  resendAvailableInSeconds: 30,
                };
    await route.fulfill({ json: value });
  });
}
async function readyUpload(page: Page) {
  await mockApi(page);
  await page.goto('/scan');
  await page.getByLabel('Upload image or document').setInputFiles(image);
  await expect(page.getByRole('button', { name: 'Analyze note' })).toBeVisible();
}
for (const width of [320, 375, 390, 430, 768, 1440, 1920])
  test('responsive home without overflow at ' + width, async ({ page }) => {
    await mockApi(page);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'CurrencyAI', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    for (const route of ['/login', '/scan', '/history', '/settings/accessibility']) {
      await page.goto(route);
      await expect(page.locator('main')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  });
test('keyboard skip link and mobile navigation', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByText('Skip to content')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await page.getByLabel('Open navigation').click();
  await page
    .getByRole('navigation', { name: 'Mobile navigation' })
    .getByRole('link', { name: 'History', exact: true })
    .click();
  await expect(page).toHaveURL(/history/);
});
test('system reduced motion disables animation and pointer tilt', async ({ page }) => {
  await mockApi(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(
    await page
      .locator('.scan-beam')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none');
});
test('accessibility settings persist and voice can be toggled', async ({ page }) => {
  await mockApi(page);
  await page.goto('/settings/accessibility');
  await page.getByRole('switch', { name: 'Larger Text' }).click();
  await page.getByRole('switch', { name: 'High Contrast' }).click();
  await page.getByRole('switch', { name: 'Reduced Motion' }).click();
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Larger Text' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
  const voiceToggle = page.getByRole('button', { name: 'Voice guidance', exact: true });
  await expect(voiceToggle).toHaveAttribute('aria-pressed', 'true');
  await voiceToggle.click();
  await page.reload();
  await expect(voiceToggle).toHaveAttribute('aria-pressed', 'false');
  await voiceToggle.click();
  await page.reload();
  await expect(voiceToggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('currencyai_session'))).toBeNull();
});
test('signup confirmation and OTP flow', async ({ page }) => {
  await mockApi(page);
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Test Reader');
  await page.getByLabel('Email address').fill('reader@example.com');
  await page.getByLabel('Password', { exact: true }).fill('a-long-password');
  await page.getByLabel('Confirm password', { exact: true }).fill('different');
  await expect(page.getByText('Passwords do not match yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.locator('.error-state[role=alert]')).toContainText('Passwords must match');
  await page.getByLabel('Confirm password', { exact: true }).fill('a-long-password');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page).toHaveURL(/verify/);
  await page.getByLabel('Email verification code').fill('123456');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(page).toHaveURL(/dashboard/);
});
test('login and forgot password are real form paths', async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');
  await page.getByLabel('Email address').fill('reader@example.com');
  await page.getByLabel('Password', { exact: true }).fill('password');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL(/verify/);
  await page.goto('/forgot-password');
  await page.getByLabel('Email address').fill('reader@example.com');
  await page.getByRole('button', { name: 'Send reset code' }).click();
  await expect(page).toHaveURL(/verify/);
});
test('password reset confirms matching passwords', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/currency/auth/password/reset', (route) =>
    route.fulfill({ json: { message: 'Your password has been updated.' } }),
  );
  await page.goto('/reset-password');
  await page.getByLabel('New password', { exact: true }).fill('new-long-password');
  await page.getByLabel('Confirm password', { exact: true }).fill('new-long-password');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByRole('status')).toContainText('Your password has been updated.');
});
for (const status of ['REAL', 'FAKE', 'SPECIMEN', 'UNABLE_TO_VERIFY', 'INVALID'])
  test('scanner maps actual typed ' + status + ' response', async ({ page }) => {
    await readyUpload(page);
    await page.route('**/api/currency/scan', async (route) => {
      const body = route.request().postDataJSON() as {
        scanId: string;
        front: { width: number; height: number };
      };
      expect(body.front.width).toBe(body.front.height);
      await route.fulfill({
        json: {
          scanId: body.scanId,
          denomination: status === 'INVALID' ? null : 500,
          status,
          reasons: ['Complete visible evidence reason.'],
          limitations: [],
          message: status === 'INVALID' ? '₹2000 is unsupported.' : 'Visual assessment.',
        },
      });
    });
    await page.getByRole('button', { name: 'Analyze note' }).click();
    await expect(page.getByRole('article', { name: 'Scan result', exact: true })).toContainText(
      status.replaceAll('_', ' '),
    );
    await expect(page.getByText('Complete visible evidence reason.')).toBeVisible();
    if (status === 'SPECIMEN')
      await expect(
        page.getByRole('article', { name: 'Scan result', exact: true }),
      ).not.toContainText('Why Real');
    await page.getByRole('button', { name: /Scan another note/ }).click();
    await expect(page.getByRole('article', { name: 'Scan result', exact: true })).toHaveCount(0);
  });
for (const lines of [1, 2, 3, 5])
  test('complete ' + lines + '-length reasons wrap at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await readyUpload(page);
    const reason = 'Visible RBI text and denomination placement are described completely. '.repeat(
      lines * 2,
    );
    await page.route('**/api/currency/scan', (route) =>
      route.fulfill({
        json: {
          scanId: (route.request().postDataJSON() as { scanId: string }).scanId,
          denomination: 500,
          status: 'REAL',
          reasons: [reason],
          limitations: [],
          message: 'Visual assessment.',
        },
      }),
    );
    await page.getByRole('button', { name: 'Analyze note' }).click();
    const text = page.locator('.reason-list li span');
    await expect(text).toHaveText(reason.trim());
    expect(
      await text.evaluate(
        (el) =>
          el.scrollHeight === el.clientHeight &&
          getComputedStyle(el).overflow !== 'hidden' &&
          getComputedStyle(el).webkitLineClamp === 'none',
      ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
test('camera permission failure retains photo/upload fallback', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          throw new DOMException('Denied', 'NotAllowedError');
        },
      },
    });
  });
  await mockApi(page);
  await page.goto('/scan');
  await page.getByRole('button', { name: 'Use camera' }).click();
  await expect(page.locator('p[role="alert"]')).toContainText(
    'Camera access is unavailable',
  );
  await expect(page.getByRole('button', { name: 'Take a phone photo' })).toBeVisible();
  await expect(page.locator('input[capture]')).toHaveAttribute('capture', 'environment');
  await expect(page.getByLabel('Upload image or document')).toBeVisible();
});
test('live browser camera and capture path', async ({ page, context }) => {
  await context.grantPermissions(['camera']);
  await mockApi(page);
  await page.goto('/scan');
  await page.getByRole('button', { name: 'Use camera' }).click();
  await expect(page.getByLabel('Live camera preview')).toBeVisible();
  await expect
    .poll(() => page.locator('video').evaluate((el) => (el as HTMLVideoElement).videoWidth))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Capture currency note' }).click();
  await expect(page.getByAltText('Your selected currency note')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Analyze note' })).toBeVisible();
});
test('processing can cancel without a stale result appearing', async ({ page }) => {
  await readyUpload(page);
  await page.route('**/api/currency/scan', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route
      .fulfill({
        json: {
          scanId: (route.request().postDataJSON() as { scanId: string }).scanId,
          denomination: 500,
          status: 'REAL',
          reasons: ['Old response'],
          limitations: [],
          message: 'Visual assessment.',
        },
      })
      .catch(() => {});
  });
  await page.getByRole('button', { name: 'Analyze note' }).click();
  await expect(page.getByRole('status')).toContainText('Analyzing the note');
  await page.getByRole('button', { name: 'Cancel scan' }).click();
  await page.waitForTimeout(1200);
  await expect(page.getByRole('article', { name: 'Scan result', exact: true })).toHaveCount(0);
});
test('offline state does not create a fabricated result', async ({ page, context }) => {
  await readyUpload(page);
  await context.setOffline(true);
  await expect(
    page.getByText('CurrencyAI Web needs an internet connection for analysis.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Analyze note' })).toBeDisabled();
  await context.setOffline(false);
});
test('history uses real supplied records and filters', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/currency/history', (route) =>
    route.fulfill({
      json: {
        total: 2,
        history: [
          {
            id: '1',
            createdAt: now,
            denomination: '500',
            status: 'SPECIMEN',
            reasons: ['SPECIMEN marking detected.'],
            source: 'backend',
          },
          {
            id: '2',
            createdAt: now,
            denomination: '10',
            status: 'FAKE',
            reasons: ['Incorrect issuer text.'],
            source: 'backend',
          },
        ],
      },
    }),
  );
  await page.goto('/history');
  await page.getByRole('combobox', { name: 'Assessment', exact: true }).selectOption('SPECIMEN');
  await expect(page.locator('.history-item')).toHaveCount(1);
  await expect(page.locator('.history-item')).toContainText('₹500');
  await page.goto('/profile');
  await expect(page.getByText('reader@example.com')).toBeVisible();
});
test('PWA manifest and offline shell are honest', async ({ request }) => {
  const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
    display: string;
    icons: unknown[];
  };
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons).toHaveLength(3);
  expect(await (await request.get('/offline.html')).text()).toContain(
    'needs an internet connection',
  );
});
test('BFF rejects cross-origin writes and unknown proxy targets', async ({ request }) => {
  expect(
    (
      await request.post('/api/currency/auth/login', {
        headers: { Origin: 'https://untrusted.example' },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect((await request.get('/api/currency/diagnostics')).status()).toBe(404);
  expect((await request.get('/api/currency/auth/me')).status()).toBe(401);
});
test('home and auth pass automated accessibility checks', async ({ page }) => {
  await mockApi(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((value) => localStorage.setItem('currencyai-theme', value), theme);
    for (const route of ['/', '/signup', '/settings/accessibility']) {
      await page.goto(route);
      const audit = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(audit.violations).toEqual([]);
    }
  }
});
test('Save Result is explicit, idempotent, and unavailable results stay out of history', async ({ page }) => {
  await readyUpload(page);
  let saves = 0;
  await page.route('**/api/currency/scan', (route) => route.fulfill({ json: {
    scanId: (route.request().postDataJSON() as { scanId:string }).scanId,
    denomination: 100, status: 'REAL', reasons: ['Evidence'], limitations: [], message: 'Visual only',
  }}));
  await page.route('**/api/currency/history', (route) => {
    if (route.request().method() === 'POST') { saves++; return route.fulfill({ json: { id: 'saved-result' } }); }
    return route.fulfill({ json: { total: saves, history: [] } });
  });
  await page.getByRole('button', { name: 'Analyze note' }).click();
  await page.getByRole('article', { name: 'Scan result' }).getByRole('button', { name: 'Save Result' }).click();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeDisabled();
  expect(saves).toBe(1);

  await page.getByRole('button', { name: 'Scan another note' }).click();
  await page.getByLabel('Upload image or document').setInputFiles(image);
  await page.route('**/api/currency/scan', (route) => route.fulfill({ json: {
    scanId: (route.request().postDataJSON() as { scanId:string }).scanId,
    denomination: 100, status: 'UNABLE_TO_VERIFY', reasons: ['Unavailable'], limitations: [], message: 'Unable to verify',
  }}));
  await page.getByRole('button', { name: 'Analyze note' }).click();
  await expect(page.getByRole('article', { name: 'Scan result' })).toContainText('UNABLE TO VERIFY');
  await expect(page.getByRole('button', { name: 'Save Result' })).toHaveCount(0);
  expect(saves).toBe(1);
});
test('all requested public pages and signed-out account states are reachable', async ({ page }) => {
  test.setTimeout(90000); // Eighteen sequential routes can include first-use development compilation.
  await page.route('**/api/currency/auth/me', (route) =>
    route.fulfill({ status: 401, json: { code: 'UNAUTHORIZED' } }),
  );
  for (const path of [
    '/',
    '/scan',
    '/login',
    '/signup',
    '/verify',
    '/forgot-password',
    '/reset-password',
    '/dashboard',
    '/history',
    '/profile',
    '/settings',
    '/settings/accessibility',
    '/accessibility',
    '/technology',
    '/wearable',
    '/download',
    '/privacy',
    '/terms',
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
  }
  await page.goto('/dashboard');
  await expect(
    page.locator('main').getByRole('link', { name: 'Log in', exact: true }),
  ).toBeVisible();
});
test('large text and interface remain usable at 320px', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/settings/accessibility');
  await page.getByRole('switch', { name: 'Larger Text' }).click();
  await page.getByRole('switch', { name: 'Larger Interface' }).click();
  await page.getByRole('switch', { name: 'Reduced Motion' }).click();
  for (const path of ['/', '/scan', '/technology', '/wearable', '/settings/accessibility']) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
