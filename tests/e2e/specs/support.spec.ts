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
    await expect(page.locator('.page_yellowheader')).toContainText('Справка по редактированию заметок');
    await expect(article).toContainText('Markdown');
    await expect(article).toContainText('Поддерживаемый синтаксис');
    await expect(article).toContainText('Ctrl/Cmd+B');
    await expect(article).toContainText('Изображения');
    await expect(article).toContainText('форме редактирования записи');
    await expect(article).not.toContainText('XHTML1.0');
  });
});
