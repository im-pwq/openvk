import { test, expect } from '../fixtures.js';
import { loginAsAlice } from '../helpers.js';

test.describe('Notes', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAlice(page);
  });

  test('shows notes page', async ({ page }) => {
    await page.goto('/notes2');
    await expect(page.locator('.page_body')).toHaveScreenshot('notes2.png', { maxDiffPixels: 200 });
  });

  test('shows note view', async ({ page }) => {
    await page.goto('/note2_1');
    await expect(page.locator('.page_body')).toHaveScreenshot('note2-1.png', { maxDiffPixels: 200 });
  });

  test('mounts the markdown editor on the create form', async ({ page }) => {
    await page.goto('/notes/create');

    const editor = page.locator('[data-notes-editor]');
    await expect(editor).toBeVisible();
    await expect(editor).toHaveAttribute('data-view', 'write');
    await expect(editor.locator('textarea[name="md"]')).toBeVisible();
    await expect(editor.locator('[data-notes-preview]')).toBeHidden();

    // Один общий тулбар: 14 действий и одна кнопка-переключатель вида (глаз).
    await expect(editor.locator('[data-notes-action]')).toHaveCount(14);
    await expect(editor.locator('[data-notes-view-toggle]')).toHaveCount(1);
    await expect(editor.locator('[data-notes-view]')).toHaveCount(0);
    await expect(editor.locator('[data-notes-view="split"]')).toHaveCount(0);
    await expect(editor.locator('[data-notes-action="preview-popup"]')).toHaveCount(0);
    await expect(editor.locator('[data-notes-action="fullscreen"]')).toHaveCount(0);
    await expect(editor.locator('kbd')).toHaveCount(0);
    await expect(editor.locator('[data-status="words"]')).toHaveText('0');

    // Переключатель вида — самый левый элемент тулбара, иконка «глаз».
    const strip = editor.locator('.notes-editor-toolbar-buttons');
    const toggle = strip.locator('[data-notes-view-toggle]');
    await expect(toggle).toHaveText(/👁/);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    const toggleBox = await toggle.boundingBox();
    const boldBox = await strip.locator('[data-notes-action="bold"]').boundingBox();
    expect(toggleBox!.x).toBeLessThan(boldBox!.x);

    // Подсказки при наведении остались, но без хоткеев.
    const titles = await editor.locator('.notes-editor-btn[title]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('title') || '')
    );
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.some((title) => /Ctrl|⌘|\^/.test(title))).toBe(false);

    // Save — последний элемент статуса, прижат к правому краю. «Отмены» нет.
    const status = editor.locator('.notes-editor-status');
    await expect(status.locator('button[type="submit"]')).toHaveCount(1);
    await expect(status.locator(':scope > :last-child')).toHaveClass(/button/);
    await expect(page.locator('#noteFactory a.button')).toHaveCount(0);
    const statusBox = await status.boundingBox();
    const saveBox = await status.locator('button[type="submit"]').boundingBox();
    expect(Math.abs(saveBox!.x + saveBox!.width - (statusBox!.x + statusBox!.width))).toBeLessThan(12);

    // Название по умолчанию уже подставлено.

    await expect(page.locator('input[name="name"]')).toHaveValue(/^(Новая заметка|New note)$/);
    const titleBox = await page.locator('input[name="name"]').boundingBox();
    expect(titleBox!.width).toBeGreaterThan(603);

    // Редактор самописный: зависимостей Monaco/requirejs быть не должно.
    const scripts = await page.locator('script[src]').evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLScriptElement).src).join(' ')
    );
    expect(scripts).not.toContain('monaco');
    expect(scripts).not.toContain('requirejs');
  });

  test('loads the stored markdown source into the edit form', async ({ page }) => {
    await page.goto('/note2_1/edit');

    await expect(page.locator('input[name="name"]')).toHaveValue('My First Note');
    await expect(page.locator('textarea[name="md"]')).toContainText(
      'This is the content of my first note on OpenVK'
    );

    const status = page.locator('[data-notes-editor] .notes-editor-status');
    await expect(status.locator('button[type="submit"]')).toHaveCount(1);
    await expect(page.locator('#noteFactory a.button')).toHaveCount(0);
  });

  test('inserts a photo from albums via the toolbar picker', async ({ page }) => {
    await page.goto('/notes/create');
    const md = page.locator('textarea[name="md"]');
    await md.fill('intro\n');
    await md.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });

    await page.locator('[data-notes-action="image"]').click();

    const dialog = page.locator('.ovk-msg-all:has(.notes-editor-photo-picker)');
    await expect(dialog).toBeVisible();

    // «Все фото» плюс альбом Алисы из сид-данных.
    await expect(dialog.locator('[data-notes-photo-album] option')).toHaveCount(2);
    const photo = dialog.locator('.notes-editor-photo').first();
    await expect(photo).toBeVisible();
    await photo.click();

    await expect(dialog).toBeHidden();
    // Ключ доступа в markdown не вставляем: он персональный и может дать доступ к закрытым фото.
    await expect(md).toHaveValue(/^intro\n!\[[^\]]*\]\(https?:\/\/[^)]+\)$/);
    await expect(md).not.toHaveValue(/[?&]key=/);
  });

  test('keeps manual image insertion by URL inside the picker', async ({ page }) => {
    await page.goto('/notes/create');
    const md = page.locator('textarea[name="md"]');
    await md.fill('');
    await md.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(0, 0);
    });

    await page.locator('[data-notes-action="image"]').click();
    const dialog = page.locator('.ovk-msg-all:has(.notes-editor-photo-picker)');
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-notes-photo-by-url]').click();

    await expect(dialog).toBeHidden();
    await expect(md).toHaveValue('![text](https://example.com)');
  });

  test('wraps the selection with markdown via toolbar and shortcut', async ({ page }) => {
    await page.goto('/notes/create');
    const md = page.locator('textarea[name="md"]');

    await md.fill('hello world');
    await md.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 5));
    await page.locator('[data-notes-action="bold"]').click();
    await expect(md).toHaveValue('**hello** world');

    await md.evaluate((el: HTMLTextAreaElement) => {
      const start = el.value.indexOf('world');
      el.focus();
      el.setSelectionRange(start, start + 'world'.length);
    });
    await page.keyboard.press('Control+b');
    await expect(md).toHaveValue('**hello** **world**');
  });

  test('continues bullet and numbered lists on Enter', async ({ page }) => {
    await page.goto('/notes/create');
    const md = page.locator('textarea[name="md"]');

    await md.fill('- first');
    await md.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    await page.keyboard.press('Enter');
    await expect(md).toHaveValue('- first\n- ');

    await md.fill('2. second');
    await md.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    await page.keyboard.press('Enter');
    await expect(md).toHaveValue('2. second\n3. ');
  });

  test('requests preview only on button press and sanitizes the HTML', async ({ page }) => {
    await page.goto('/notes/create');
    const editor = page.locator('[data-notes-editor]');
    const md = editor.locator('textarea[name="md"]');
    const preview = page.locator('[data-notes-preview-content]');
    const previewRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/notes/prerender')) {
        previewRequests.push(request.url());
      }
    });

    await md.fill('**safe** <script>window.__pwned = 1</script> <img src=x onerror=alert(1)>');
    await page.waitForTimeout(700);

    // Печать не должна дергать сервер и показывать превью.
    expect(previewRequests).toHaveLength(0);
    await expect(preview).toBeEmpty();

    const toggle = editor.locator('[data-notes-view-toggle]');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(preview.locator('strong')).toHaveText('safe', { timeout: 15000 });
    await expect(preview.locator('script')).toHaveCount(0);
    await expect(preview.locator('img[onerror]')).toHaveCount(0);
    expect(previewRequests.length).toBeGreaterThan(0);

    // Превью не должно создавать flash-сообщения и съедать лимит записи.
    await expect(page.locator('.msg')).toHaveCount(0);

    // Та же кнопка возвращает в режим редактирования.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(editor).toHaveAttribute('data-view', 'write');
    await expect(md).toBeVisible();
  });

  test('offers to restore an autosaved draft after reload', async ({ page }) => {
    await page.goto('/notes/create');

    await page.locator('input[name="name"]').fill('Draft title');
    await page.locator('textarea[name="md"]').fill('draft body');

    await expect.poll(async () =>
      page.evaluate(() => {
        const user = document.querySelector('[data-notes-editor]')?.getAttribute('data-notes-user');
        const raw = localStorage.getItem(`openvk:notes-editor:draft:${user}:new`);
        return raw ? JSON.parse(raw).md : '';
      })
    ).toBe('draft body');

    await page.reload();
    await expect(page.locator('[data-notes-draft]')).toBeVisible();
    await expect(page.locator('[data-notes-draft-message]')).toHaveText('Unsaved draft found. Restore it?');
    await expect(page.locator('[data-notes-draft-restore]')).toHaveText('Restore');
    await expect(page.locator('[data-notes-draft-discard]')).toHaveText('Discard');
    await page.locator('[data-notes-draft-restore]').click();

    await expect(page.locator('textarea[name="md"]')).toHaveValue('draft body');
    await expect(page.locator('input[name="name"]')).toHaveValue('Draft title');
  });

  test('keeps the textarea tall and the documentation link visible', async ({ page }) => {
    await page.goto('/notes/create');

    const input = await page.locator('textarea[name="md"]').boundingBox();
    expect(input!.height).toBeGreaterThan(400);

    const docLink = page.locator('a[href="/kb/notes"]');
    await expect(docLink).toBeVisible();
    const link = await docLink.boundingBox();
    expect(link!.y + link!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  });

  test('turns the toolbar buttons into a horizontal carousel on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/notes/create');

    const strip = page.locator('.notes-editor-toolbar-buttons');
    const metrics = await strip.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      overflowX: getComputedStyle(el).overflowX
    }));
    expect(metrics.overflowX).toBe('auto');
    expect(metrics.clientWidth).toBeLessThanOrEqual(390);
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);

    // Все кнопки остаются в одной строке, а не в несколько рядов.
    const first = await page.locator('[data-notes-view-toggle]').boundingBox();
    const last = await page.locator('[data-notes-action="ol"]').boundingBox();
    expect(Math.abs(first!.y - last!.y)).toBeLessThan(5);
  });

  test('updates word, line and reading counters as the source changes', async ({ page }) => {
    await page.goto('/notes/create');
    const md = page.locator('textarea[name="md"]');

    await md.fill('one two\nthree');

    await expect(page.locator('[data-status="words"]')).toHaveText('3');
    await expect(page.locator('[data-status="lines"]')).toHaveText('2');
    await expect(page.locator('[data-status="chars"]')).toHaveText('13');
    await expect(page.locator('[data-status="reading"]')).toHaveText('1');
  });

  test('saves an edited note back to the server', async ({ page }) => {
    await page.goto('/note2_1/edit');

    await page.locator('textarea[name="md"]').fill('Updated note body **with markdown**');

    // Нативный submit проверяет серверную часть без зависимости от AJAX-роутера.
    await page.locator('#noteFactory').evaluate((form: HTMLFormElement) => form.submit());

    await expect(page).toHaveURL(/\/note2_1$/, { timeout: 30000 });
    await expect(page.locator('body')).toContainText('Updated note body', { timeout: 30000 });
    await expect(page.locator('body strong')).toContainText('with markdown');
  });

  test('note preview has a single scroll container', async ({ page }) => {
    await page.goto('/note2_1');
    await page.evaluate(() => (window as any).showNotePreview('2_1'));

    const viewer = page.locator('.ovk-note-viewer');
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('#noteViewerContent .note_content')).toBeVisible();

    const styles = await page.evaluate(() => {
      const style = (selector: string) => {
        const css = getComputedStyle(document.querySelector(selector) as HTMLElement);
        return { overflowY: css.overflowY, maxHeight: css.maxHeight };
      };
      return {
        dimmer: style('.ovk-note-viewer-dimmer'),
        body: style('.ovk-note-viewer .photo_viewer_wrapper'),
        comments: style('.ovk-note-viewer .ovk-post-details')
      };
    });

    expect(styles.dimmer.overflowY).toBe('auto');
    expect(styles.body.overflowY).toBe('visible');
    expect(styles.body.maxHeight).toBe('none');
    expect(styles.comments.overflowY).toBe('visible');
    expect(styles.comments.maxHeight).toBe('none');
  });
});
