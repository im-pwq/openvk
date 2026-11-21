OpenVK-KB-Heading: Editing notes

OpenVK notes are written in Markdown. The saved source is rendered to HTML and sanitized on the server when the note is displayed; new notes do not accept hand-written HTML. Legacy notes created before the switch to Markdown are still displayed through the legacy HTML sanitizer.

## Supported syntax

* Headings: `#`, `##`, `###`, `####`, `#####`, `######` (`h1`–`h6`)
* Bold `**text**`, italic `*text*`, strikethrough `~~text~~`
* Bullet (`-`, `*`) and ordered (`1.`) lists, including task lists `- [ ]` and `- [x]`
* Links `[text](url)`; plain URLs in the text are linked automatically
* Images `![alt](url)` — only files hosted on this OpenVK instance
* Quotes: lines starting with `>`
* Inline code `` `code` `` and fenced code blocks with triple backticks
* Tables and horizontal rules `---`

Example:

````markdown
## My heading

- [x] Buy milk
- [ ] Write a note

**Important:** [details](https://example.com)
````

Links other than `data:` and `javascript:` are redirected through `/away.php`. External images in `![](...)` are not loaded — upload the picture to the site first.

## Editor

The toolbar buttons insert markup into the text: this is a Markdown source editor, not a WYSIWYG. Shortcuts: `Ctrl/Cmd+B` — bold, `Ctrl/Cmd+I` — italic, `Ctrl/Cmd+K` — link, `Ctrl/Cmd+D` — duplicate line, `Ctrl/Cmd+S` or `Ctrl/Cmd+Enter` — save, `Alt+Up/Down` — move line, `Tab` — indent, `Enter` — continue a list.

The eye icon at the left of the toolbar toggles the preview. It is rendered on demand, not updated while you type: the server renders and sanitizes the Markdown when you open it. An unsaved draft is kept in this browser, and the status bar shows the number of words, characters, lines and the estimated reading time. The Save button is the rightmost item of the status bar; there is no Cancel button.

## Lists and attachments

Note lists show a short plain-text preview from the source; the full note is not rendered. A note attached to a wall post appears as a compact card with an icon, the "Note" label and the title; clicking it opens the preview with comments, and the "Show more" link opens the full page. In the wall post edit form the card shows only the note title.
