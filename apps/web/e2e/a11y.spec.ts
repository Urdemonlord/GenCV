import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// WCAG 2.1 AA regression guard: the 18 Dec 2026 audit found contrast and
// label failures that unit tests cannot see. Keep this list to public pages
// that render without a session.
const PAGES = ['/', '/lowongan', '/masuk', '/lupa-password'];

for (const path of PAGES) {
  test(`no WCAG AA violations on ${path}`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    // Deterministic readiness: the page heading is rendered. networkidle is
    // flaky here because background feed fetches keep the network busy.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const detail = results.violations
      .map((v) =>
        [
          `${v.id} (${v.impact ?? 'unknown impact'}): ${v.help}`,
          ...v.nodes.map(
            (n) => `  ${n.target.join(' ')} :: ${n.html.slice(0, 200)}`,
          ),
        ].join('\n'),
      )
      .join('\n');
    expect(results.violations, detail || 'no violations').toEqual([]);
  });
}
