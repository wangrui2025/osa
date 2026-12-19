import { expect, test } from '@playwright/test';

test('paper action links and BibTeX remain readable and keyboard accessible', async ({ page }) => {
  await page.goto('en/');
  await page.evaluate(async () => { await document.fonts.ready; });
  const pre = page.locator('pre:has(#bibtex-content)');
  await expect(pre).toHaveAttribute('tabindex', '0');
  await pre.focus();
  await expect(pre).toBeFocused();
  const controls = page.locator('[data-paper-action], .copy-btn, [data-ab-development-footer]');

  for (const dark of [false, true, false]) {
    const readings = await controls.evaluateAll(async (nodes, dark) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d')!;

      function paint(color: string) {
        // An unrecognized CSS color leaves fillStyle unchanged. Two seeds make
        // that failure distinguishable from a legitimately matching color.
        ctx.fillStyle = '#010203';
        ctx.fillStyle = color;
        const first = ctx.fillStyle;
        ctx.fillStyle = '#fdfcfb';
        ctx.fillStyle = color;
        const accepted = ctx.fillStyle === first;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillRect(0, 0, 1, 1);
        const pixel = Array.from(ctx.getImageData(0, 0, 1, 1).data);
        return { color, accepted, pixel };
      }

      function luminance(pixel: number[]) {
        return pixel.slice(0, 3).map(c => c / 255)
          .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      }

      function capture(phase: number | 'settled') {
        return nodes.filter(node => node.getClientRects().length > 0).map(node => {
          const style = getComputedStyle(node);
          let owner = node;
          let background = style.backgroundColor;
          while ((background === 'rgba(0, 0, 0, 0)' || background === 'transparent') && owner.parentElement) {
            owner = owner.parentElement;
            background = getComputedStyle(owner).backgroundColor;
          }
          const foregroundPaint = paint(style.color);
          const backgroundPaint = paint(background);
          const a = luminance(foregroundPaint.pixel);
          const b = luminance(backgroundPaint.pixel);
          return {
            label: node.textContent?.trim(), dark, phase, opacity: style.opacity,
            foreground: foregroundPaint, background: backgroundPaint,
            contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          };
        });
      }

      const painted = [paint('#000'), paint('#fff'), paint('not-a-css-color')];
      const nextPaint = () => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      document.documentElement.classList.toggle('dark', dark);
      await nextPaint();
      const transitions = document.getAnimations().filter(
        (animation): animation is CSSTransition =>
          animation instanceof CSSTransition && ['color', 'background-color'].includes(animation.transitionProperty),
      );
      for (const animation of transitions) animation.pause();
      const samples = [0, .025, .125, .25, .375, .5, .625, .75, .875, 1].flatMap(progress => {
        for (const animation of transitions) {
          animation.currentTime = Number(animation.effect!.getComputedTiming().duration) * progress;
        }
        return capture(progress);
      });
      for (const animation of transitions) animation.finish();
      await Promise.allSettled(transitions.map(animation => animation.finished));
      await nextPaint();
      return { painted, samples, settled: capture('settled') };
    }, dark);

    expect(readings.painted).toMatchObject([
      { accepted: true, pixel: [0, 0, 0, 255] },
      { accepted: true, pixel: [255, 255, 255, 255] },
      { accepted: false },
    ]);
    expect(readings.settled.length).toBeGreaterThan(1);
    for (const result of [...readings.samples, ...readings.settled]) {
      const diagnosis = JSON.stringify(result);
      expect(result.foreground.accepted && result.background.accepted, diagnosis).toBe(true);
      expect(result.opacity, diagnosis).toBe('1');
      expect(result.contrast, diagnosis).toBeGreaterThanOrEqual(4.5);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2)).toBe(true);
  }
});

test('the BibTeX block copies both paper citations in order, with OSA first', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => { document.body.dataset.copiedText = value; } },
    });
  });
  const groups = [
    { id: 'bibtex-content', headers: ['@InProceedings{Wang_CVPR26_OSA,', '@InProceedings{Wang_ICCV25_GDKVM,'] },
  ];
  for (const lang of ['en', 'zh']) {
    await page.goto(`${lang}/`);
    const entries = page.locator('#bibtex article');
    await expect(entries).toHaveCount(1);
    await expect(page.locator('#bibtex pre')).toHaveCount(1);
    await expect(page.locator('#bibtex-websites')).toHaveCount(0);
    await expect(page.locator('#bibtex')).not.toContainText('@misc');
    for (const [i, { id, headers }] of groups.entries()) {
      const entry = entries.nth(i);
      const value = await entry.locator(`pre code#${id}`).innerText();
      expect(value.split('\n\n').map(item => item.split('\n')[0])).toEqual(headers);
      const button = entry.getByRole('button');
      await button.press('Enter');
      await expect(page.locator('body')).toHaveAttribute('data-copied-text', value);
      await expect(button).toHaveAttribute('data-copied', '');
    }
  }
});

for (const lang of ['en', 'zh']) {
  test(`Tab and Enter reach the visible paper title in ${lang}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(lang + '/');
    await page.evaluate(() => document.fonts.ready);
    await page.keyboard.press('Tab');
    await expect(page.locator('a[href="#main-content"]').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main-content')).toBeFocused();
    const heading = page.locator('main h1').first();
    await expect(heading).toBeInViewport();
    await expect.poll(() => heading.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= 0 && el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
  });
}
