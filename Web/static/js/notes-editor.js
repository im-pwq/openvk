/*
 * Самописный Markdown-редактор заметок OpenVK.
 *
 * Без зависимостей и без сборки. <textarea name="md"> остаётся единственным
 * источником правды: все кнопки и горячие клавиши меняют именно его значение.
 * Превью приходит с сервера (/notes/prerender), где работает Parsedown →
 * HTMLPurifier → SecurityFilter. Клиент не очищает HTML самостоятельно.
 */
(function () {
    'use strict';

    var PREVIEW_URL = '/notes/prerender';
    var DRAFT_DELAY = 800;
    var DRAFT_TTL = 30 * 24 * 60 * 60 * 1000;
    var DRAFT_PREFIX = 'openvk:notes-editor:draft:';

    function label(editor, key, fallback) {
        return editor.root.getAttribute('data-i18n-' + key) || fallback;
    }

    /* --- Работа с выделением ------------------------------------------- */

    function insertText(input, start, end, text, selStart, selEnd) {
        input.focus();
        input.setSelectionRange(start, end);

        var inserted = false;
        if (typeof document.execCommand === 'function') {
            try {
                // insertText сохраняет нативный undo-стек (Ctrl+Z).
                inserted = document.execCommand('insertText', false, text);
            } catch (e) {
                inserted = false;
            }
        }

        if (!inserted) {
            if (typeof input.setRangeText === 'function') {
                input.setRangeText(text, start, end, 'end');
            } else {
                var value = input.value;
                input.value = value.slice(0, start) + text + value.slice(end);
            }
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }

        if (typeof selStart === 'number') {
            var a = start + selStart;
            var b = typeof selEnd === 'number' ? start + selEnd : a;
            input.setSelectionRange(a, b);
        }
    }

    function wrapSelection(editor, before, after) {
        var input = editor.input;
        var start = input.selectionStart;
        var end = input.selectionEnd;
        var value = input.value;
        var selected = value.slice(start, end);

        // Повторное нажатие снимает обрамление, если выделение уже в нём.
        if (start >= before.length &&
            value.slice(start - before.length, start) === before &&
            value.slice(end, end + after.length) === after) {
            insertText(input, start - before.length, end + after.length, selected, 0, selected.length);
            return;
        }

        var body = selected || label(editor, 'ph-text', 'text');
        insertText(input, start, end, before + body + after,
            before.length, before.length + body.length);
    }

    function prefixLines(editor, prefix, pattern) {
        var input = editor.input;
        var value = input.value;
        var start = input.selectionStart;
        var end = input.selectionEnd;
        var lineStart = value.lastIndexOf('\n', start - 1) + 1;
        var nextBreak = value.indexOf('\n', end);
        var lineEnd = nextBreak === -1 ? value.length : nextBreak;
        var lines = value.slice(lineStart, lineEnd).split('\n');
        var regex = pattern ? new RegExp(pattern) : null;

        function matches(line) {
            return regex ? regex.test(line) : line.indexOf(prefix) === 0;
        }

        var allMatch = lines.length > 0 && lines.every(matches);
        var result = lines.map(function (line) {
            if (allMatch) {
                return regex ? line.replace(regex, '') : line.slice(prefix.length);
            }
            if (line.length === 0 || matches(line)) {
                return line;
            }
            return prefix + line;
        }).join('\n');

        insertText(input, lineStart, lineEnd, result, 0, result.length);
    }

    function snippet(editor, text, selStart, selEnd) {
        var input = editor.input;
        insertText(input, input.selectionStart, input.selectionEnd, text, selStart, selEnd);
    }

    /* --- Действия тулбара ---------------------------------------------- */

    var actions = {
        bold: function (editor) { wrapSelection(editor, '**', '**'); },
        italic: function (editor) { wrapSelection(editor, '*', '*'); },
        strike: function (editor) { wrapSelection(editor, '~~', '~~'); },
        code: function (editor) { wrapSelection(editor, '`', '`'); },

        link: function (editor) {
            var input = editor.input;
            var text = input.value.slice(input.selectionStart, input.selectionEnd) ||
                label(editor, 'ph-text', 'text');
            var url = label(editor, 'ph-url', 'https://');
            var urlStart = text.length + 3; // '[' + text + ']('
            snippet(editor, '[' + text + '](' + url + ')', urlStart, urlStart + url.length);
        },

        image: function (editor) {
            var alt = label(editor, 'ph-text', 'text');
            var url = label(editor, 'ph-url', 'https://');
            var urlStart = alt.length + 5; // '![' + alt + ']('
            snippet(editor, '![' + alt + '](' + url + ')', urlStart, urlStart + url.length);
        },

        h2: function (editor) { prefixLines(editor, '## ', '^#{1,6}\\s'); },
        quote: function (editor) { prefixLines(editor, '> ', '^>\\s?'); },
        ul: function (editor) { prefixLines(editor, '- ', '^[-*+]\\s'); },
        ol: function (editor) { prefixLines(editor, '1. ', '^\\d+\\.\\s'); },
        task: function (editor) { prefixLines(editor, '- [ ] ', '^-\\s\\[[ xX]\\]\\s'); },

        codeblock: function (editor) {
            var input = editor.input;
            var selected = input.value.slice(input.selectionStart, input.selectionEnd);
            snippet(editor, '```\n' + selected + '\n```', 4, 4 + selected.length);
        },

        table: function (editor) {
            var cell = label(editor, 'ph-text', 'text');
            snippet(editor, '\n| ' + cell + ' | ' + cell + ' | ' + cell + ' |\n|---|---|---|\n|   |   |   |\n');
        },

        hr: function (editor) {
            var input = editor.input;
            var caret = input.selectionStart;
            var lineStart = input.value.lastIndexOf('\n', caret - 1) + 1;
            var before = input.value.slice(lineStart, caret);
            insertText(input, caret, caret, (before.trim() ? '\n' : '') + '---\n');
        }
    };

    /* --- Продолжение списков, отступы, движение строк ------------------ */

    function continueList(editor, event) {
        var input = editor.input;
        var value = input.value;
        var caret = input.selectionStart;

        if (caret !== input.selectionEnd) {
            return false;
        }
        var nextChar = value.charAt(caret);
        if (nextChar !== '' && nextChar !== '\n') {
            return false;
        }

        var lineStart = value.lastIndexOf('\n', caret - 1) + 1;
        var line = value.slice(lineStart, caret);
        var match = line.match(/^(\s*)([-*+] \[[ xX]\]|[-*+]|\d+\.)\s+/);
        if (!match) {
            return false;
        }

        event.preventDefault();
        var indent = match[1];
        var marker = match[2];

        if (line.trim() === marker) {
            insertText(input, lineStart, caret, indent);
            return true;
        }

        var next;
        if (marker.indexOf('[') !== -1) {
            next = indent + '- [ ] ';
        } else if (/^\d+\.$/.test(marker)) {
            next = indent + (parseInt(marker, 10) + 1) + '. ';
        } else {
            next = indent + marker + ' ';
        }

        insertText(input, caret, caret, '\n' + next, next.length + 1, next.length + 1);
        return true;
    }

    function indentLines(editor, event, outdent) {
        var input = editor.input;
        var value = input.value;
        var start = input.selectionStart;
        var end = input.selectionEnd;
        var lineStart = value.lastIndexOf('\n', start - 1) + 1;
        var nextBreak = value.indexOf('\n', end);
        var lineEnd = nextBreak === -1 ? value.length : nextBreak;
        var block = value.slice(lineStart, lineEnd);

        if (start === end && block.trim() === '') {
            event.preventDefault();
            if (!outdent) {
                insertText(input, start, end, '  ');
            }
            return;
        }

        event.preventDefault();
        var lines = block.split('\n').map(function (line) {
            return outdent ? line.replace(/^ {1,2}/, '') : '  ' + line;
        });
        var text = lines.join('\n');
        insertText(input, lineStart, lineEnd, text, 0, text.length);
    }

    function moveLine(editor, event, direction) {
        var input = editor.input;
        var value = input.value;
        var caret = input.selectionStart;
        var lineStart = value.lastIndexOf('\n', caret - 1) + 1;
        var breakAfter = value.indexOf('\n', lineStart);
        var lineEnd = breakAfter === -1 ? value.length : breakAfter;
        var line = value.slice(lineStart, lineEnd);
        var column = caret - lineStart;
        var text;
        var newCaret;

        if (direction < 0) {
            if (lineStart === 0) {
                return;
            }
            var prevStart = value.lastIndexOf('\n', lineStart - 2) + 1;
            var previous = value.slice(prevStart, lineStart - 1);
            text = line + '\n' + previous;
            insertText(input, prevStart, lineEnd, text);
            newCaret = prevStart + column;
        } else {
            if (lineEnd === value.length) {
                return;
            }
            var afterStart = lineEnd + 1;
            var afterBreak = value.indexOf('\n', afterStart);
            var afterEnd = afterBreak === -1 ? value.length : afterBreak;
            var next = value.slice(afterStart, afterEnd);
            text = next + '\n' + line;
            insertText(input, lineStart, afterEnd, text);
            newCaret = lineStart + next.length + 1 + column;
        }

        event.preventDefault();
        input.setSelectionRange(newCaret, newCaret);
    }

    function duplicateLine(editor, event) {
        var input = editor.input;
        var value = input.value;
        var caret = input.selectionStart;
        var lineStart = value.lastIndexOf('\n', caret - 1) + 1;
        var breakAfter = value.indexOf('\n', lineStart);
        var lineEnd = breakAfter === -1 ? value.length : breakAfter;
        event.preventDefault();
        insertText(input, lineEnd, lineEnd, '\n' + value.slice(lineStart, lineEnd));
    }

    function onKeyDown(editor, event) {
        var input = editor.input;
        var mod = event.ctrlKey || event.metaKey;
        var key = event.key.toLowerCase();

        if (mod && key === 'b') { event.preventDefault(); actions.bold(editor); return; }
        if (mod && key === 'i') { event.preventDefault(); actions.italic(editor); return; }
        if (mod && key === 'k') { event.preventDefault(); actions.link(editor); return; }
        if (mod && key === 'd') { event.preventDefault(); duplicateLine(editor, event); return; }
        if (mod && (key === 's' || event.key === 'Enter')) {
            event.preventDefault();
            if (typeof editor.form.requestSubmit === 'function') {
                editor.form.requestSubmit();
            } else {
                editor.form.submit();
            }
            return;
        }

        if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            moveLine(editor, event, event.key === 'ArrowUp' ? -1 : 1);
            return;
        }

        if (event.key === 'Tab') {
            indentLines(editor, event, event.shiftKey);
            return;
        }

        if (event.key === 'Enter') {
            continueList(editor, event);
        }
    }

    /* --- Статусбар и черновики ----------------------------------------- */

    function updateStatus(editor) {
        var value = editor.input.value;
        var words = value.trim() ? value.trim().split(/\s+/).length : 0;
        var reading = words ? Math.max(1, Math.ceil(words / 200)) : 0;
        var fields = {
            words: words,
            chars: value.length,
            lines: value.split('\n').length,
            reading: reading
        };
        Object.keys(fields).forEach(function (name) {
            var node = editor.root.querySelector('[data-status="' + name + '"]');
            if (node) {
                node.textContent = String(fields[name]);
            }
        });
    }

    function draftKey(editor) {
        return DRAFT_PREFIX +
            (editor.root.getAttribute('data-notes-user') || '0') + ':' +
            (editor.form.getAttribute('data-notes-note-id') || 'new');
    }

    function clearDraft(editor) {
        try {
            localStorage.removeItem(draftKey(editor));
        } catch (e) {
            // Приватный режим / переполненное хранилище — не мешаем печатать.
        }
    }

    function saveDraft(editor) {
        try {
            localStorage.setItem(draftKey(editor), JSON.stringify({
                md: editor.input.value,
                title: editor.title.value,
                ts: Date.now()
            }));
        } catch (e) {
            // см. clearDraft
        }
    }

    function checkDraft(editor) {
        if (!editor.draft) {
            return;
        }
        var raw;
        try {
            raw = localStorage.getItem(draftKey(editor));
        } catch (e) {
            return;
        }
        if (!raw) {
            return;
        }

        var draft;
        try {
            draft = JSON.parse(raw);
        } catch (e) {
            clearDraft(editor);
            return;
        }
        if (!draft || typeof draft.md !== 'string' || Date.now() - (draft.ts || 0) > DRAFT_TTL) {
            clearDraft(editor);
            return;
        }
        if (draft.md === editor.input.value && (draft.title || '') === editor.title.value) {
            return;
        }

        editor.draftText = draft;
        editor.draftMessage.textContent = label(editor, 'draft', 'Unsaved draft found.');
        editor.draftRestore.textContent = label(editor, 'restore', 'Restore');
        editor.draftDiscard.textContent = label(editor, 'discard', 'Discard');
        editor.draft.hidden = false;
    }

    /* --- Превью по запросу --------------------------------------------- */

    function schedule(editor, name, delay, fn) {
        if (editor.timers[name]) {
            clearTimeout(editor.timers[name]);
        }
        editor.timers[name] = setTimeout(fn, delay);
    }

    function runPreview(editor) {
        var markdown = editor.input.value;
        if (!markdown.trim()) {
            editor.sequence++;
            editor.previewContent.innerHTML = '';
            return;
        }

        if (editor.request) {
            editor.request.abort();
        }
        var controller = typeof AbortController === 'function' ? new AbortController() : null;
        editor.request = controller;
        var sequence = ++editor.sequence;

        var body = new FormData();
        body.append('md', markdown);
        body.append('title', editor.title.value);
        body.append('hash', editor.hash ? editor.hash.value : '');
        body.append('format', 'json');

        var options = {
            method: 'POST',
            body: body,
            credentials: 'same-origin'
        };
        if (controller) {
            options.signal = controller.signal;
        }

        fetch(PREVIEW_URL, options)
            .then(function (response) {
                if (!response.ok) {
                    throw new Error('Preview HTTP ' + response.status);
                }
                return response.json();
            })
            .then(function (data) {
                if (sequence !== editor.sequence) {
                    return;
                }
                // HTML уже очищен на сервере (Parsedown → HTMLPurifier → SecurityFilter).
                editor.previewContent.innerHTML = data.html || '';
            })
            .catch(function (error) {
                if (error && error.name === 'AbortError') {
                    return;
                }
                if (sequence !== editor.sequence) {
                    return;
                }
                editor.previewContent.textContent = label(editor, 'preview-error', 'Preview unavailable.');
            });
    }

    /* --- Виды и инициализация ------------------------------------------ */

    function setView(editor, view) {
        if (view !== 'write' && view !== 'preview') {
            view = 'write';
        }
        editor.root.setAttribute('data-view', view);
        editor.preview.hidden = view === 'write';

        if (editor.viewToggle) {
            editor.viewToggle.setAttribute('aria-pressed', view === 'preview' ? 'true' : 'false');
        }

        if (view !== 'write') {
            runPreview(editor);
        }
    }

    function init(form) {
        var root = form.querySelector('[data-notes-editor]');
        if (!root || root.getAttribute('data-notes-ready') === '1') {
            return;
        }
        root.setAttribute('data-notes-ready', '1');

        var editor = {
            form: form,
            root: root,
            input: form.querySelector('[data-notes-input]'),
            preview: form.querySelector('[data-notes-preview]'),
            title: form.querySelector('[data-notes-title]') || form.querySelector('input[name=name]'),
            hash: form.querySelector('input[name=hash]'),
            draft: form.querySelector('[data-notes-draft]'),
            viewToggle: form.querySelector('[data-notes-view-toggle]'),
            timers: {},
            sequence: 0,
            request: null
        };
        editor.previewContent = editor.preview.querySelector('[data-notes-preview-content]') || editor.preview;

        if (editor.draft) {
            editor.draftMessage = editor.draft.querySelector('[data-notes-draft-message]');
            editor.draftRestore = editor.draft.querySelector('[data-notes-draft-restore]');
            editor.draftDiscard = editor.draft.querySelector('[data-notes-draft-discard]');
        }

        editor.input.addEventListener('input', function () {
            updateStatus(editor);
            schedule(editor, 'draft', DRAFT_DELAY, function () { saveDraft(editor); });
        });

        editor.input.addEventListener('keydown', function (event) {
            onKeyDown(editor, event);
        });

        if (editor.title) {
            editor.title.addEventListener('input', function () {
                schedule(editor, 'draft', DRAFT_DELAY, function () { saveDraft(editor); });
            });
        }

        root.addEventListener('click', function (event) {
            var target = event.target.closest
                ? event.target.closest('[data-notes-action], [data-notes-view-toggle], [data-notes-draft-restore], [data-notes-draft-discard]')
                : null;
            if (!target) {
                return;
            }

            var action = target.getAttribute('data-notes-action');
            if (action && actions[action]) {
                actions[action](editor);
                return;
            }

            if (target.hasAttribute('data-notes-view-toggle')) {
                setView(editor, editor.root.getAttribute('data-view') === 'preview' ? 'write' : 'preview');
                return;
            }

            if (target.hasAttribute('data-notes-draft-restore') && editor.draftText) {
                editor.input.value = editor.draftText.md;
                if (editor.title) {
                    editor.title.value = editor.draftText.title || '';
                }
                editor.draft.hidden = true;
                editor.input.dispatchEvent(new Event('input', { bubbles: true }));
                return;
            }

            if (target.hasAttribute('data-notes-draft-discard')) {
                editor.draft.hidden = true;
                clearDraft(editor);
            }
        });

        form.addEventListener('submit', function () {
            clearDraft(editor);
        });

        updateStatus(editor);
        setView(editor, root.getAttribute('data-view') || 'write');
        checkDraft(editor);
    }

    function boot() {
        var forms = document.querySelectorAll('[data-notes-form]');
        for (var i = 0; i < forms.length; i++) {
            init(forms[i]);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
