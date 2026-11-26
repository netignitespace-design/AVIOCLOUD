import { expect, test } from '@playwright/test';

test.describe('AVIO CLOUD public application smoke tests', () => {
  test('loads the application shell', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.ok()).toBeTruthy();
    await expect(page).toHaveTitle(/AVIO CLOUD/i);
    await expect(page.locator('body')).not.toBeEmpty();
  });

  test('renders at a mobile viewport without horizontal page overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page).toHaveTitle(/AVIO CLOUD/i);

    const dimensions = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
    }));

    expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  });

  test('protects the Website Studio route behind portal authentication', async ({ page }) => {
    await page.goto('/portal/website/studio');
    await expect(page).toHaveURL(/\\/login\\?redirect=/);
    await expect(page.locator('body')).not.toBeEmpty();
  });
});
