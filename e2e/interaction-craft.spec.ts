import { expect, test } from '@playwright/test';

test('project navigation and view controls work across repeated locale and route changes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 956 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('en/');
  const header = page.locator('.osa-site-header');
  const current = header.locator('[aria-current="page"]');
  const poster = header.getByRole('link', { name: 'Poster' });
  const toggle = header.getByRole('button', { name: 'Dark mode' });
  await expect(current).toHaveText('Paper');
  await expect(current).toHaveCSS('text-decoration-line', 'underline');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(current).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(poster).toBeFocused();
  await expect(poster).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await poster.click();
  await expect(current).toHaveText('Poster');
  const posterZoom = page.locator('#zoomLevel');
  await expect(posterZoom).not.toHaveText('100%');
  const fittedZoom = await posterZoom.textContent();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(posterZoom).not.toHaveText(fittedZoom!);
  await page.locator('[data-action="fit-screen"]').click();
  await expect(posterZoom).toHaveText(fittedZoom!);

  await header.getByRole('link', { name: 'Slides' }).click();
  await expect(current).toHaveText('Slides');
  await expect(page.frameLocator('#slides-iframe').locator('.slide')).toHaveCount(12);
  const zoomIn = page.locator('#zoom-in');
  const fit = page.locator('#zoom-fit');
  await expect(fit).toHaveAttribute('aria-pressed', 'true');
  await zoomIn.click();
  await expect(page.locator('#zoom-level')).toHaveText('20%');
  await expect(fit).toHaveAttribute('aria-pressed', 'false');
  for (let step = 0; step < 6; step++) await zoomIn.click();
  await expect(zoomIn).toBeDisabled();
  await expect(page.locator('#zoom-level')).toHaveText('200%');
  await fit.click();
  await expect(zoomIn).toBeEnabled();

  await header.getByRole('link', { name: '简体中文' }).click();
  await expect(page).toHaveURL(/\/zh\/slides\/$/);
  await expect(current).toHaveText('幻灯片');
  await expect(header.getByRole('button', { name: '深色模式' })).toHaveAttribute('aria-pressed', 'true');
  await zoomIn.click();
  await expect(page.locator('#zoom-level')).toHaveText('20%');
  await header.getByRole('link', { name: '海报' }).click();
  await expect(posterZoom).toHaveText(fittedZoom!);
  await page.emulateMedia({ media: 'print' });
  await expect(header).toBeHidden();
});

test('preview controls initialize when browser navigation uses full page loads', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'startViewTransition', { value: undefined }));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('en/poster/');
  await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#zoomLevel')).not.toHaveText('100%');
  await page.locator('.osa-site-nav').getByRole('link', { name: 'Slides' }).click();
  await page.locator('#zoom-in').click();
  await expect(page.locator('#zoom-level')).toHaveText('20%');
});

test('hover and press emphasize a research action without moving the target', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 956 });
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('en/');
    await page.mouse.move(0, 0);
    const action = page.getByRole('link', { name: 'arXiv' });
    const geometry = await action.boundingBox();
    const fill = await action.evaluate(element => getComputedStyle(element).backgroundColor);
    await action.hover();
    await expect(action).not.toHaveCSS('background-color', fill);
    expect(await action.boundingBox()).toEqual(geometry);
    await page.mouse.down();
    await expect(action).not.toHaveCSS('box-shadow', 'none');
    expect(await action.boundingBox()).toEqual(geometry);
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
});

test('project and preview navigation fit transition widths in both languages', async ({ page }) => {
  for (const lang of ['en', 'zh']) {
    for (const [route, selector] of [['', '.osa-site-header'], ['explore/network-first/', '.study-topbar']]) {
      await page.goto(lang + '/' + route);
      const targets = page.locator(selector).locator('a, button');
      await expect(targets.first()).toBeVisible();
      for (const width of [440, 560, 600, 601, 768, 1024, 1280]) {
        await page.setViewportSize({ width, height: 956 });
        const boxes = await targets.evaluateAll(elements => elements.map(element => {
          const { left, right, width, height } = element.getBoundingClientRect();
          return { left, right, width, height };
        }));
        for (const box of boxes) {
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(width);
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
        }
      }
    }
  }
});

test.describe('touch controls with reduced motion', () => {
  test.use({ viewport: { width: 440, height: 956 }, hasTouch: true, isMobile: true });

  test('the quiet preview path retains usable selections and single-frame stepping', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('en/');
    await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
    await page.locator('[data-ab-development-footer]').tap();
    await expect(page).toHaveURL(/\/en\/explore\/$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    await page.getByRole('link', { name: /Explore version B/ }).tap();
    await expect(page.locator('.study-topnav [aria-current="page"]')).toHaveText(/^B/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');

    const node = page.locator('[data-study-node="osu"]');
    await node.tap();
    await expect(node).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-study-panel="osu"]')).toBeVisible();
    const step = page.getByRole('button', { name: 'Next frame' });
    await expect(step).toHaveCSS('transition-duration', '0s');
    await step.tap();
    await expect(page.locator('[data-frame-output]')).toHaveText('01 / 30');
    await page.locator('[data-study-reset]').tap();
    await expect(step).toHaveAccessibleName('Next frame');

    const preset = page.locator('[data-study-preset="90"]');
    await expect(preset).toHaveAttribute('aria-pressed', 'false');
    await preset.tap();
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
    const angle = page.locator('[data-study-angle]');
    expect((await angle.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await angle.press('ArrowLeft');
    await expect(preset).toHaveAttribute('aria-pressed', 'false');

    await page.locator('.study-topnav').getByRole('link', { name: '简体中文' }).tap();
    await expect(page).toHaveURL(/\/zh\/explore\/network-first\/$/);
    await expect(page.locator('.study-topnav [aria-current="page"]')).toHaveText(/^B/);
  });
});
