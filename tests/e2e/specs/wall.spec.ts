import { test, expect, executeSql } from '../fixtures.js';
import { loginAsAlice } from '../helpers.js';

test.describe('Wall', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAlice(page);
  });

  test('shows global feed', async ({ page }) => {
    await page.goto('/feed/all');
    await expect(page.locator('.page_body')).toHaveScreenshot('feed-all.png', { maxDiffPixels: 200 });
  });

  test('feed shows posts from friends', async ({ page }) => {
    await page.goto('/feed');
    await expect(page.locator('text=Hello world! This is my very first post on OpenVK')).toBeVisible();
    await expect(page.locator('.page_body')).toHaveScreenshot('feed-friends.png', { maxDiffPixels: 200 });
  });

  test('user wall shows all posts', async ({ page }) => {
    await page.goto('/wall2');
    await expect(page.locator('text=Pinned announcement: I am now accepting friend requests!')).toBeVisible();
    await expect(page.locator('.page_body')).toHaveScreenshot('wall-posts.png', { maxDiffPixels: 200 });
  });

  test('note attachment in the post edit form shows only the title', async ({ page }) => {
    const noteType = "CONCAT('openvk', CHAR(92), 'Web', CHAR(92), 'Models', CHAR(92), 'Entities', CHAR(92), 'Note')";
    const postType = "CONCAT('openvk', CHAR(92), 'Web', CHAR(92), 'Models', CHAR(92), 'Entities', CHAR(92), 'Post')";
    executeSql(`INSERT INTO attachments (attachable_type, attachable_id, target_type, target_id, \`index\`) VALUES (${noteType}, 1, ${postType}, 1, 0);`);
    // The seeded post is older than the one-week edit window, so refresh it.
    executeSql('UPDATE posts SET created = UNIX_TIMESTAMP() WHERE id = 1;');

    await page.goto('/wall2');
    const card = page.locator('div[data-att_type="note"][data-att_id="2_1"]');
    await expect(card).toContainText('My First Note');
    await expect(card.locator('.attachment_note_preview')).toHaveCount(0);

    await page.locator('table.post[data-id="2_1"] a#editPost').click();
    const form = page.locator('table.post[data-id="2_1"] .post-edit form#write');
    await expect(form).toBeVisible();
    const attached = form.locator('.post-vertical .upload-item[data-type="note"]');
    await expect(attached).toContainText('My First Note');
    await expect(attached.locator('.attachment_note_preview')).toHaveCount(0);
    expect(await attached.textContent()).not.toContain('This is the content');

    // Компактная карточка не должна перекрывать кнопки формы.
    const attachmentBox = await attached.boundingBox();
    const buttonsBox = await form.locator('.edit_menu_buttons').boundingBox();
    expect(attachmentBox!.y + attachmentBox!.height).toBeLessThanOrEqual(buttonsBox!.y);
  });
});
