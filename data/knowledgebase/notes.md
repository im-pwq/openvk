OpenVK-KB-Heading: Editing notes

OpenVK notes are written in Markdown. The text you type is stored as Markdown; when a note is displayed, it is rendered to HTML through the usual sanitizer. Legacy notes created as raw HTML keep working through the legacy sanitizer until they are re-saved.

Supported syntax:
* Headers: `#`, `##`, `###`, `####`, `#####`, `######` (rendered as `h1`–`h6`)
* Emphasis: `**bold**` and `*italic*` (rendered as `strong`/`em`)
* Lists: `-` and `*` for bullets, `1.` for ordered lists
* Code: inline `code` and fenced code blocks (triple backticks)
* Links: `[text](url)`
* Images: `![alt text](url)` — images must be hosted on this OpenVK instance; this restriction does not apply to links
* Quotes: lines starting with `>` (rendered as blockquotes)
* Horizontal rule: `---`

Notes:
* Raw HTML is not supported in new notes — use the Markdown syntax above; it is converted to `p`, `h1`–`h6`, `strong`, `em`, `a`, `img` and other elements when rendered.
* Links can point to everything except `data:` and `javascript:` pseudoprotocols; they are derefered through `/away.php` as before.
* Plain URLs in the text are linked automatically.
