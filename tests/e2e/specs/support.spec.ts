import { test, expect } from '../fixtures.js';
import { loginAsAlice } from '../helpers.js';

test.describe('Support', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAlice(page);
  });

  test('shows support index with faq', async ({ page }) => {
    await page.goto('/support');
    await expect(page.locator('.page_body')).toHaveScreenshot('support-index.png', { maxDiffPixels: 200 });
  });

  test('kb/notes documents the Markdown editor', async ({ page }) => {
    await page.goto('/kb/notes');

    const article = page.locator('.knowledgeBaseArticle');
    await expect(article).toHaveClass(/note_content/);
    await expect(page.locator('.page_yellowheader')).toContainText('Editing notes');
    await expect(article).toContainText('Markdown');
    await expect(article).toContainText('Supported syntax');
    await expect(article).toContainText('Ctrl/Cmd+B');
    await expect(article).toContainText('Images');
    await expect(article).toContainText('post edit form');
    await expect(article).not.toContainText('XHTML1.0');
  });
});
