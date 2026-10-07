import { test, expect, type Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
declare global {
  interface Window {
    currencyVoiceAllowed: boolean;
    currencyVoiceLog: { action: string; text?: string }[];
  }
}
const user = {
  id: 'voice-reader',
  name: 'Reader',
  email: 'reader@example.com',
  emailVerified: true,
};
async function setup(page: Page, blocked = false) {
  await page.addInitScript(
    ({ blocked }) => {
      window.currencyVoiceAllowed = !blocked;
      window.currencyVoiceLog = [];
      class Utterance {
        text: string;
        lang = '';
        rate = 1;
        voice = null;
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: ((e: { error: string }) => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      }
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        configurable: true,
        value: Utterance,
      });
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          cancel() {
            window.currencyVoiceLog.push({ action: 'cancel' });
          },
          resume() {},
          getVoices() {
            return [{ lang: 'en-IN', name: 'Test English' }];
          },
          speak(utterance: Utterance) {
            window.currencyVoiceLog.push({
              action: window.currencyVoiceAllowed ? 'speak' : 'blocked',
              text: utterance.text,
            });
            if (window.currencyVoiceAllowed) utterance.onstart?.();
            else utterance.onerror?.({ error: 'not-allowed' });
          },
        },
      });
    },
    { blocked },
  );
  await page.route('**/api/currency/**', (route) =>
    route.fulfill({
      json: route.request().url().endsWith('/auth/challenge')
        ? {
            purpose: 'login',
            emailHint: 'r***@example.com',
            expiresAt: Date.now() + 300000,
            resendAt: Date.now() - 1000,
          }
        : { user, total: 0, history: [] },
    }),
  );
}
const spoken = (page: Page) =>
  page.evaluate(() =>
    window.currencyVoiceLog.filter((x) => x.action === 'speak').map((x) => x.text),
  );
test('default ON, intro once, explicit OFF and ON survive reload', async ({ page }) => {
  await setup(page);
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Voice guidance', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() => spoken(page))
    .toEqual([
      'Good evening, Reader. CurrencyAI. AI-powered Indian currency recognition and assistance. Select Scan a Note to begin.',
    ]);
  await page.getByRole('button', { name: 'Voice guidance', exact: true }).click();
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.waitForTimeout(300);
  expect(await spoken(page)).toEqual([]);
  await toggle.click();
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => spoken(page)).toHaveLength(1);
});
test('blocked Home unlocks current Scanner on first navigation without stale Home playback', async ({
  page,
}) => {
  await setup(page, true);
  await page.goto('/');
  await expect(
    page.getByRole('button', {
      name: 'Voice guidance is on. Tap once to enable audio guidance in this browser.',
    }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.currencyVoiceAllowed = true;
  });
  await page.locator('.hero').getByRole('link', { name: 'Scan a note' }).click();
  await expect(page).toHaveURL(/scan/);
  await expect
    .poll(() => spoken(page))
    .toEqual(['CurrencyAI scanner. Take a clear photo of one currency note or upload an image.']);
  await expect(page.locator('.voice-notice')).toHaveCount(0);
});
test('keyboard interaction unlocks current guidance', async ({ page }) => {
  await setup(page, true);
  await page.goto('/login');
  await expect(page.locator('.voice-notice')).toBeVisible();
  await page.evaluate(() => {
    window.currencyVoiceAllowed = true;
  });
  await page.keyboard.press('Enter');
  await expect
    .poll(() => spoken(page))
    .toEqual(['CurrencyAI login. Enter your email and password.']);
});
for (const [status, text] of [
  ['REAL', '500 rupees. Real.'],
  ['FAKE', 'Warning. 500 rupees. Fake.'],
  ['SPECIMEN', '500 rupees. Specimen note. This is not valid circulating currency.'],
  ['UNABLE_TO_VERIFY', '500 rupees. Unable to verify the visible security features.'],
  ['INVALID', 'This is not a supported valid currency note.'],
])
  test(
    'upload, actual processing, ' + status + ' result and scan again speak once',
    async ({ page }) => {
      await setup(page);
      await page.route('**/api/currency/scan', async (route) => {
        const body = route.request().postDataJSON() as { scanId: string };
        await new Promise((resolve) => setTimeout(resolve, 350));
        await route.fulfill({
          json: {
            scanId: body.scanId,
            denomination: 500,
            status,
            reasons: ['Visible test reason.'],
            limitations: [],
            message: 'Test result.',
          },
        });
      });
      await page.goto('/scan');
      await page.getByLabel('Upload image').setInputFiles({
        name: 'fixture.png',
        mimeType: 'image/png',
        buffer: readFileSync('public/icon-512.png'),
      });
      await expect.poll(() => spoken(page)).toContain('Image ready. Choose Analyze note to continue.');
      await page.getByRole('button', { name: 'Analyze note' }).click();
      await expect.poll(() => spoken(page)).toContain('Analyzing the note.');
      await expect(page.getByRole('article', { name: 'Scan result' })).toBeVisible();
      await expect.poll(() => spoken(page)).toContain(text);
      expect((await spoken(page)).filter((x) => x === text)).toHaveLength(1);
      await page.getByRole('button', { name: 'Scan another note' }).click();
      await expect.poll(() => spoken(page)).toContain('Ready for another note.');
    },
  );
test('camera readiness, captured image and understandable analysis error', async ({
  page,
  context,
}) => {
  await setup(page);
  await context.grantPermissions(['camera']);
  await page.goto('/scan');
  await page.getByRole('button', { name: 'Use camera' }).click();
  await expect
    .poll(() => spoken(page))
    .toContain('Camera ready. Position one currency note clearly in view.');
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return !!v?.videoWidth;
  });
  await page.getByRole('button', { name: 'Capture currency note' }).click();
  await expect.poll(() => spoken(page)).toContain('Image captured.');
  await page.route('**/api/currency/scan', (route) =>
    route.fulfill({
      status: 503,
      json: { code: 'INTERNAL_PROVIDER_ERROR', message: 'Gemini model internal HTTP 503' },
    }),
  );
  await page.getByRole('button', { name: 'Analyze note' }).click();
  await expect
    .poll(() => spoken(page))
    .toContain('Currency analysis could not be completed. Please try again.');
  expect((await spoken(page)).join(' ')).not.toContain('HTTP 503');
});
test('important account routes have one concise intro and reduced motion does not suppress voice', async ({
  page,
}) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [route, intro] of [
    ['/login', 'CurrencyAI login. Enter your email and password.'],
    ['/signup', 'Create your CurrencyAI account.'],
    ['/verify', 'Enter the six-digit verification code sent to your email.'],
    ['/forgot-password', 'Enter your email to reset your password.'],
    ['/reset-password', 'Create your new password.'],
    ['/dashboard', 'Good evening, Reader. CurrencyAI dashboard.'],
    ['/history', 'Scan history.'],
    ['/settings', 'CurrencyAI settings.'],
  ]) {
    await page.goto(route!);
    await expect.poll(() => spoken(page)).toEqual([intro]);
  }
});
test('actual APK downloads from page and homepage with correct filename and checksum', async ({
  page,
  request,
}) => {
  await setup(page);
  await page.goto('/download');
  await expect(page.getByText('Version 1.0.1', { exact: false })).toBeVisible();
  await page.getByText('Verify download', { exact: true }).click();
  await expect(
    page.getByText('The Android app reports version 1.0.0.', { exact: false }),
  ).toBeVisible();
  const button = page.getByRole('link', { name: 'Download APK', exact: false });
  await expect(button).toHaveAttribute('href', '/downloads/CurrencyAI-v1.0.1.apk');
  const promise = page.waitForEvent('download');
  await button.click();
  const download = await promise;
  expect(download.suggestedFilename()).toBe('CurrencyAI-v1.0.1.apk');
  const file = await download.path();
  expect(file).not.toBeNull();
  const actual = readFileSync(file!);
  expect(actual.length).toBe(statSync('../release/CurrencyAI-v1.0.1.apk').size);
  const expected = createHash('sha256')
    .update(readFileSync('../release/CurrencyAI-v1.0.1.apk'))
    .digest('hex');
  expect(createHash('sha256').update(actual).digest('hex')).toBe(expected);
  const checksum = await request.get('/downloads/CurrencyAI-v1.0.1.apk.sha256');
  expect(checksum.status()).toBe(200);
  expect(await checksum.text()).toBe(expected + '  CurrencyAI-v1.0.1.apk\n');
  await page.goto('/');
  await expect(
    page.locator('.hero').getByRole('link', { name: 'Download for Android' }),
  ).toHaveAttribute('href', '/downloads/CurrencyAI-v1.0.1.apk');
});
test('iPhone prioritizes web, Android prioritizes real APK', async ({ browser }) => {
  for (const [userAgent, device, label] of [
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'ios', 'Use CurrencyAI Web'],
    ['Mozilla/5.0 (Linux; Android 15)', 'android', 'Download CurrencyAI APK'],
  ]) {
    const context = await browser.newContext({ userAgent });
    const page = await context.newPage();
    await setup(page);
    await page.goto('/');
    await expect(page.locator('.hero .button-row:visible')).toHaveAttribute('data-device', device!);
    await expect(page.locator('.hero a.primary:visible')).toContainText(label!);
    if (device === 'ios') await expect(page.locator('.hero a[download]:visible')).toHaveCount(0);
    else
      await expect(page.locator('.hero a[download]:visible')).toHaveAttribute(
        'href',
        '/downloads/CurrencyAI-v1.0.1.apk',
      );
    await context.close();
  }
});
