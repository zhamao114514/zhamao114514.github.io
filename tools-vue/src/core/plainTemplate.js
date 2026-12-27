import { escapeHtml } from './template.js'

export const PLAIN_DOCUMENT_STYLES = `
:root {
  color-scheme: light;
  --doc-bg: #ffffff;
  --doc-text: #24292f;
  --doc-soft: #57606a;
  --doc-faint: #7d8590;
  --doc-rule: #d8dee4;
  --doc-border: #d0d7de;
  --doc-link: #0969da;
  --doc-link-hover: #0550ae;
  --doc-quote-bg: #f6f8fa;
  --doc-quote-border: #d0d7de;
  --doc-inline-bg: #eff1f3;
  --doc-inline-text: #1f2328;
  --doc-pre-bg: #f6f8fa;
  --doc-table-head: #f6f8fa;
  --doc-row-hover: #f6f8fa;
  --doc-kbd-bg: #f6f8fa;
  --doc-mark-bg: #fff8c5;
  --doc-selection: rgba(9, 105, 218, .16);
  --doc-accent: #0969da;
  --doc-hl-comment: #6e7781;
  --doc-hl-keyword: #cf222e;
  --doc-hl-string: #0a3069;
  --doc-hl-number: #0550ae;
  --doc-hl-function: #8250df;
  --doc-hl-property: #953800;
  --doc-hl-tag: #116329;
}

:root[data-doc-theme="dark"] {
  color-scheme: dark;
  --doc-bg: #141518;
  --doc-text: #e6e8eb;
  --doc-soft: #a9b1ba;
  --doc-faint: #838c96;
  --doc-rule: #30353b;
  --doc-border: #373d44;
  --doc-link: #75baff;
  --doc-link-hover: #a5d6ff;
  --doc-quote-bg: #1c1f24;
  --doc-quote-border: #444c56;
  --doc-inline-bg: #252a31;
  --doc-inline-text: #e6edf3;
  --doc-pre-bg: #1b1f24;
  --doc-table-head: #1e2329;
  --doc-row-hover: #1c2025;
  --doc-kbd-bg: #252a31;
  --doc-mark-bg: rgba(210, 153, 34, .28);
  --doc-selection: rgba(56, 139, 253, .34);
  --doc-accent: #58a6ff;
  --doc-hl-comment: #8b949e;
  --doc-hl-keyword: #ff7b72;
  --doc-hl-string: #a5d6ff;
  --doc-hl-number: #79c0ff;
  --doc-hl-function: #d2a8ff;
  --doc-hl-property: #ffa657;
  --doc-hl-tag: #7ee787;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  min-width: 280px;
  min-height: 100%;
  -webkit-text-size-adjust: 100%;
  background: var(--doc-bg);
  scroll-behavior: smooth;
}

body {
  min-height: 100vh;
  margin: 0;
  overflow-x: hidden;
  background: var(--doc-bg);
  color: var(--doc-text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
               "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 16px;
  line-height: 1.8;
  letter-spacing: .006em;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}

::selection { background: var(--doc-selection); }

.plain-page {
  width: min(820px, 100%);
  margin: 0 auto;
  padding: 48px 48px 72px;
  background: var(--doc-bg);
}

.plain-header {
  margin-bottom: 34px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--doc-rule);
}

.plain-title {
  margin: 0 0 10px;
  color: var(--doc-text);
  font-size: 32px;
  font-weight: 700;
  line-height: 1.32;
  letter-spacing: -.022em;
  overflow-wrap: anywhere;
}

.plain-meta {
  color: var(--doc-faint);
  font-size: 13px;
  line-height: 1.6;
  letter-spacing: .025em;
}

.plain-content { overflow-wrap: anywhere; }
.plain-content > :first-child { margin-top: 0; }
.plain-content > :last-child { margin-bottom: 0; }

.plain-content p {
  margin: 0 0 18px;
  color: var(--doc-text);
  font-size: 16px;
  line-height: 1.86;
}

.plain-content h2 {
  margin: 36px 0 15px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--doc-rule);
  color: var(--doc-text);
  font-size: 24px;
  font-weight: 680;
  line-height: 1.42;
  letter-spacing: -.012em;
}

.plain-content h3 {
  margin: 29px 0 12px;
  color: var(--doc-text);
  font-size: 19px;
  font-weight: 660;
  line-height: 1.5;
}

.plain-content h4,
.plain-content h5,
.plain-content h6 {
  margin: 24px 0 10px;
  color: var(--doc-text);
  font-size: 16px;
  font-weight: 660;
  line-height: 1.55;
}

.plain-content strong { font-weight: 680; }
.plain-content em { font-style: italic; }
.plain-content del { color: var(--doc-faint); }

.plain-content a {
  color: var(--doc-link);
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--doc-link) 40%, transparent);
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  transition: color .18s, text-decoration-color .18s;
}

.plain-content a:hover {
  color: var(--doc-link-hover);
  text-decoration-color: currentColor;
}

.plain-content blockquote {
  margin: 22px 0;
  padding: 12px 18px;
  border-left: 3px solid var(--doc-quote-border);
  border-radius: 0 6px 6px 0;
  background: var(--doc-quote-bg);
  color: var(--doc-soft);
}

.plain-content blockquote p {
  margin: 0;
  color: inherit;
  font-size: inherit;
  line-height: inherit;
}

.plain-content blockquote p + p { margin-top: 10px; }

.plain-content code {
  padding: .16em .42em;
  border-radius: 4px;
  background: var(--doc-inline-bg);
  color: var(--doc-inline-text);
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: .88em;
}

.plain-content pre {
  margin: 22px 0;
  padding: 17px 19px;
  overflow-x: auto;
  border: 1px solid var(--doc-rule);
  border-radius: 9px;
  background: var(--doc-pre-bg);
  color: var(--doc-inline-text);
  line-height: 1.7;
  tab-size: 2;
  -webkit-overflow-scrolling: touch;
}

.plain-content pre code {
  display: block;
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 13.5px;
  white-space: pre;
  overflow-wrap: normal;
}

.plain-content ul,
.plain-content ol {
  margin: 0 0 18px 24px;
  padding: 0;
}

.plain-content li {
  margin-bottom: 6px;
  color: var(--doc-text);
  font-size: 16px;
  line-height: 1.84;
}

.plain-content li::marker { color: var(--doc-faint); }
.plain-content li > p { margin-bottom: 8px; }
.plain-content li > ul,
.plain-content li > ol { margin-top: 6px; margin-bottom: 0; }

.plain-content ul.contains-task-list {
  margin-left: 0;
  list-style: none;
}

.plain-content .task-list-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  list-style: none;
}

.plain-content .task-list-item-checkbox {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  margin: 6px 0 0;
  accent-color: var(--doc-accent);
}

.plain-content hr {
  margin: 30px 0;
  border: 0;
  border-top: 1px solid var(--doc-rule);
}

.plain-content img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 22px auto;
  border: 1px solid var(--doc-rule);
  border-radius: 8px;
}

.plain-content .missing-image {
  display: block;
  margin: 20px 0;
  padding: 22px 16px;
  border: 1px dashed var(--doc-border);
  border-radius: 8px;
  background: var(--doc-quote-bg);
  color: var(--doc-faint);
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
}

.plain-content figure { margin: 22px 0; }
.plain-content figure img { margin: 0 auto; }

.plain-content figcaption {
  margin-top: 8px;
  color: var(--doc-faint);
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
}

.plain-content .table-wrap {
  margin: 22px 0;
  overflow-x: auto;
  border: 1px solid var(--doc-border);
  border-radius: 8px;
  -webkit-overflow-scrolling: touch;
}

.plain-content table {
  width: 100%;
  min-width: 420px;
  border-collapse: collapse;
  font-size: 14px;
  line-height: 1.7;
}

.plain-content th,
.plain-content td {
  padding: 9px 13px;
  border-bottom: 1px solid var(--doc-rule);
  color: var(--doc-text);
  text-align: left;
  vertical-align: top;
}

.plain-content th {
  background: var(--doc-table-head);
  font-weight: 640;
  white-space: nowrap;
}

.plain-content tbody tr:last-child td { border-bottom: 0; }
.plain-content tbody tr:hover { background: var(--doc-row-hover); }

.plain-content kbd {
  display: inline-block;
  padding: 1px 6px;
  border: 1px solid var(--doc-border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--doc-kbd-bg);
  color: var(--doc-text);
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.5;
}

.plain-content mark {
  padding: 1px 3px;
  border-radius: 3px;
  background: var(--doc-mark-bg);
  color: var(--doc-text);
}

.plain-content details {
  margin: 20px 0;
  padding: 13px 17px;
  border: 1px solid var(--doc-rule);
  border-radius: 8px;
  background: var(--doc-quote-bg);
}

.plain-content summary {
  cursor: pointer;
  color: var(--doc-text);
  font-weight: 620;
}

.plain-content details[open] summary { margin-bottom: 10px; }

.plain-content abbr[title] { text-decoration: underline dotted; cursor: help; }

.plain-content sub,
.plain-content sup { font-size: .75em; line-height: 0; }

.plain-content .hljs-comment,
.plain-content .hljs-quote {
  color: var(--doc-hl-comment);
  font-style: italic;
}

.plain-content .hljs-keyword,
.plain-content .hljs-selector-tag,
.plain-content .hljs-literal,
.plain-content .hljs-section,
.plain-content .hljs-doctag,
.plain-content .hljs-name { color: var(--doc-hl-keyword); }

.plain-content .hljs-string,
.plain-content .hljs-regexp,
.plain-content .hljs-addition,
.plain-content .hljs-attribute,
.plain-content .hljs-meta .hljs-string { color: var(--doc-hl-string); }

.plain-content .hljs-title,
.plain-content .hljs-title.function_,
.plain-content .hljs-title.class_,
.plain-content .hljs-selector-id { color: var(--doc-hl-function); }

.plain-content .hljs-number,
.plain-content .hljs-built_in,
.plain-content .hljs-type,
.plain-content .hljs-symbol,
.plain-content .hljs-bullet { color: var(--doc-hl-number); }

.plain-content .hljs-attr,
.plain-content .hljs-variable,
.plain-content .hljs-template-variable,
.plain-content .hljs-property,
.plain-content .hljs-params { color: var(--doc-hl-property); }

.plain-content .hljs-tag,
.plain-content .hljs-selector-class,
.plain-content .hljs-deletion { color: var(--doc-hl-tag); }

.plain-content .hljs-meta { color: var(--doc-faint); }
.plain-content .hljs-emphasis { font-style: italic; }
.plain-content .hljs-strong { font-weight: 700; }

@media (max-width: 640px) {
  .plain-page { padding: 30px 20px 48px; }
  .plain-header { margin-bottom: 26px; padding-bottom: 18px; }
  .plain-title { font-size: 26px; }
  .plain-content p,
  .plain-content li { font-size: 15.5px; line-height: 1.82; }
  .plain-content h2 { margin-top: 30px; font-size: 22px; }
  .plain-content h3 { margin-top: 25px; font-size: 18px; }
  .plain-content pre { margin-left: 0; margin-right: 0; padding: 14px 15px; }
  .plain-content pre code { font-size: 13px; }
  .plain-content blockquote { padding: 11px 14px; }
  .plain-content th,
  .plain-content td { padding: 8px 10px; }
}

@media print {
  .plain-page { width: 100%; max-width: none; padding: 0; }
  .plain-content a { color: inherit; text-decoration: underline; }
  .plain-content pre,
  .plain-content blockquote,
  .plain-content table { break-inside: avoid; }
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .plain-content a { transition: none; }
}
`

/**
 * Build a clean, standalone Markdown document. It has no site navigation,
 * background image, theme scripts or other dependencies on the blog.
 */
export function buildPlainDocumentHtml(metadata, contentHtml, options = {}) {
  const mode = options.mode || 'export'
  const theme = mode === 'preview' && options.theme === 'dark' ? 'dark' : 'light'
  const title = String(metadata.title || '').trim() || '未命名文章'
  const date = String(metadata.date || '').trim()
  const category = String(metadata.category || '').trim()
  const excerpt = String(metadata.excerpt || '').trim()
  const metaLine = [date, category].filter(Boolean).map(escapeHtml).join(' &middot; ')
  const description = excerpt
    ? `\n<meta name="description" content="${escapeHtml(excerpt)}">`
    : ''
  const themeAttribute = theme === 'dark' ? ' data-doc-theme="dark"' : ''
  const generator = options.generator
    ? `\n<meta name="generator" content="${escapeHtml(options.generator)}">`
    : ''

  return `<!DOCTYPE html>
<html lang="zh-CN"${themeAttribute}>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="${theme === 'dark' ? 'dark' : 'light'}">
<title>${escapeHtml(title)}</title>${description}${generator}
<style>${PLAIN_DOCUMENT_STYLES}</style>
</head>
<body class="${mode === 'preview' ? 'preview-mode' : 'export-mode'}">
<main class="plain-page">
  <header class="plain-header">
    <h1 class="plain-title">${escapeHtml(title)}</h1>
    ${metaLine ? `<div class="plain-meta">${metaLine}</div>` : ''}
  </header>

  <article class="plain-content markdown-body">
${contentHtml}
  </article>
</main>
</body>
</html>
`
}
