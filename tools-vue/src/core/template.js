export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function cssUrl(value) {
  return String(value).replace(/\\/g, '%5C').replace(/'/g, '%27').replace(/[\r\n]/g, '')
}

export const ARTICLE_STYLES = `
* { margin: 0; padding: 0; box-sizing: border-box; }

html {
  -webkit-text-size-adjust: 100%;
  scroll-behavior: smooth;
}

body {
  min-height: 100vh;
  overflow-x: hidden;
  background: #08080a;
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
               "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}

::selection { background: rgba(255, 255, 255, .2); }

.background {
  position: fixed;
  inset: 0;
  z-index: -2;
  background-color: #14131a;
  background-image: url('__ARTICLE_BACKGROUND__');
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  background-attachment: fixed;
}

.background::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, .35) 0%, rgba(0, 0, 0, .62) 100%);
}

.article-wrap {
  max-width: 780px;
  margin: 0 auto;
  padding: 48px 24px 60px;
}

.back-btn {
  display: inline-block;
  margin-bottom: 28px;
  padding: 8px 20px;
  background: rgba(255, 255, 255, .1);
  border: 1px solid rgba(255, 255, 255, .2);
  border-radius: 20px;
  color: #fff;
  text-decoration: none;
  font-size: 14px;
  line-height: 1.5;
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  transition: background .3s, transform .3s;
}

.back-btn:hover {
  background: rgba(255, 255, 255, .2);
  transform: translateX(-4px);
}

.article-card {
  padding: 44px 48px;
  background: rgba(255, 255, 255, .08);
  border: 1px solid rgba(255, 255, 255, .15);
  border-radius: 16px;
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  animation: fadeInUp .8s ease both;
}

.preview-mode .article-card { animation: none; }

.article-title {
  margin-bottom: 14px;
  font-size: 30px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.article-meta {
  margin-bottom: 32px;
  padding-bottom: 20px;
  border-bottom: 1px solid rgba(255, 255, 255, .12);
  color: rgba(255, 255, 255, .55);
  font-size: 13px;
  letter-spacing: .02em;
}

.article-content { overflow-wrap: anywhere; }

.article-content > :first-child { margin-top: 0; }
.article-content > :last-child { margin-bottom: 0; }

.article-content p {
  margin-bottom: 20px;
  color: rgba(255, 255, 255, .88);
  font-size: 16px;
  line-height: 1.9;
}

.article-content h2 {
  margin: 38px 0 16px;
  padding-left: 12px;
  border-left: 4px solid rgba(255, 255, 255, .5);
  color: #fff;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.5;
}

.article-content h3 {
  margin: 32px 0 14px;
  color: rgba(255, 255, 255, .96);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.55;
}

.article-content h4,
.article-content h5,
.article-content h6 {
  margin: 26px 0 12px;
  color: rgba(255, 255, 255, .9);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.55;
}

.article-content strong { color: #fff; font-weight: 700; }
.article-content em { color: rgba(255, 255, 255, .92); }
.article-content del { color: rgba(255, 255, 255, .5); }

.article-content a {
  color: #b9efd5;
  text-decoration: underline;
  text-decoration-color: rgba(185, 239, 213, .45);
  text-underline-offset: 3px;
  transition: color .2s, text-decoration-color .2s;
}

.article-content a:hover {
  color: #e2fff1;
  text-decoration-color: currentColor;
}

.article-content blockquote {
  margin: 24px 0;
  padding: 16px 24px;
  background: rgba(255, 255, 255, .06);
  border-left: 3px solid rgba(255, 255, 255, .35);
  border-radius: 0 8px 8px 0;
  color: rgba(255, 255, 255, .75);
  font-style: italic;
}

.article-content blockquote p {
  margin: 0;
  color: inherit;
  font-size: inherit;
  line-height: inherit;
}

.article-content blockquote p + p { margin-top: 12px; }

.article-content code {
  padding: 2px 7px;
  background: rgba(0, 0, 0, .35);
  border-radius: 4px;
  color: #e9f4ef;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Monaco, monospace;
  font-size: .88em;
}

.article-content pre {
  margin: 24px 0;
  padding: 18px 20px;
  overflow-x: auto;
  background: rgba(0, 0, 0, .38);
  border: 1px solid rgba(255, 255, 255, .1);
  border-radius: 12px;
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  line-height: 1.72;
  tab-size: 2;
}

.article-content pre code {
  display: block;
  padding: 0;
  background: transparent;
  border-radius: 0;
  color: #e6edf3;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Monaco, monospace;
  font-size: 14px;
  white-space: pre;
  overflow-wrap: normal;
}

.article-content ul,
.article-content ol {
  margin: 0 0 20px 24px;
}

.article-content li {
  margin-bottom: 8px;
  color: rgba(255, 255, 255, .88);
  font-size: 16px;
  line-height: 1.9;
}

.article-content li > p { margin-bottom: 10px; }
.article-content li > ul,
.article-content li > ol { margin-top: 8px; margin-bottom: 0; }
.article-content li::marker { color: rgba(255, 255, 255, .6); }

.article-content ul.contains-task-list {
  margin-left: 0;
  list-style: none;
}

.article-content .task-list-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  list-style: none;
}

.article-content .task-list-item-checkbox {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  margin: 6px 0 0;
  accent-color: #7bdbb0;
}

.article-content hr {
  margin: 32px 0;
  border: 0;
  border-top: 1px solid rgba(255, 255, 255, .16);
}

.article-content img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 24px auto;
  border: 1px solid rgba(255, 255, 255, .1);
  border-radius: 10px;
}

.article-content .missing-image {
  display: block;
  margin: 20px 0;
  padding: 22px 16px;
  border: 1px dashed rgba(255, 255, 255, .25);
  border-radius: 10px;
  color: rgba(255, 255, 255, .55);
  font-size: 13px;
  text-align: center;
}

.article-content figure { margin: 24px 0; }
.article-content figcaption {
  margin-top: 8px;
  color: rgba(255, 255, 255, .55);
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
}

.article-content .table-wrap {
  margin: 24px 0;
  overflow-x: auto;
  border: 1px solid rgba(255, 255, 255, .12);
  border-radius: 10px;
  -webkit-overflow-scrolling: touch;
}

.article-content table {
  width: 100%;
  min-width: 440px;
  border-collapse: collapse;
  font-size: 14px;
  line-height: 1.75;
}

.article-content th,
.article-content td {
  padding: 11px 15px;
  border-bottom: 1px solid rgba(255, 255, 255, .1);
  color: rgba(255, 255, 255, .84);
  text-align: left;
  vertical-align: top;
}

.article-content th {
  background: rgba(255, 255, 255, .09);
  color: #fff;
  font-weight: 600;
  white-space: nowrap;
}

.article-content tbody tr:last-child td { border-bottom: 0; }
.article-content tbody tr:hover { background: rgba(255, 255, 255, .035); }

.article-content kbd {
  display: inline-block;
  padding: 1px 6px;
  background: rgba(255, 255, 255, .1);
  border: 1px solid rgba(255, 255, 255, .2);
  border-radius: 4px;
  color: #fff;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.5;
}

.article-content mark {
  padding: 1px 3px;
  background: rgba(255, 224, 130, .24);
  border-radius: 3px;
  color: #fff;
}

.article-content details {
  margin: 20px 0;
  padding: 14px 18px;
  background: rgba(255, 255, 255, .045);
  border: 1px solid rgba(255, 255, 255, .1);
  border-radius: 10px;
}

.article-content summary { cursor: pointer; color: #fff; font-weight: 600; }
.article-content details[open] summary { margin-bottom: 10px; }

/* highlight.js token colors, bundled so exported articles have no external CSS. */
.hljs-comment,
.hljs-quote { color: #929ca9; font-style: italic; }
.hljs-keyword,
.hljs-selector-tag,
.hljs-literal,
.hljs-section,
.hljs-doctag,
.hljs-name { color: #ff8fa3; }
.hljs-string,
.hljs-regexp,
.hljs-addition,
.hljs-attribute,
.hljs-meta .hljs-string { color: #a8d8ff; }
.hljs-title,
.hljs-title.function_,
.hljs-title.class_,
.hljs-selector-id { color: #d9b5ff; }
.hljs-number,
.hljs-built_in,
.hljs-type,
.hljs-symbol,
.hljs-bullet { color: #8bd5ff; }
.hljs-attr,
.hljs-variable,
.hljs-template-variable,
.hljs-property,
.hljs-params { color: #ffc58a; }
.hljs-tag,
.hljs-selector-class,
.hljs-deletion { color: #8ee6b4; }
.hljs-meta { color: #9fb7cf; }
.hljs-emphasis { font-style: italic; }
.hljs-strong { font-weight: 700; }

@keyframes fadeInUp {
  from { opacity: 0; transform: translateY(24px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 640px) {
  .article-wrap { padding: 28px 14px 40px; }
  .back-btn { margin-bottom: 20px; padding: 7px 16px; }
  .article-card { padding: 26px 20px; border-radius: 14px; }
  .article-title { font-size: 24px; }
  .article-meta { margin-bottom: 26px; }
  .article-content p,
  .article-content li { font-size: 15px; }
  .article-content pre { padding: 14px 15px; margin-left: -2px; margin-right: -2px; }
  .article-content pre code { font-size: 13px; }
  .article-content blockquote { padding: 14px 16px; }
  .article-content th,
  .article-content td { padding: 9px 12px; }
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .article-card { animation: none; }
  .back-btn { transition: none; }
}
`

export const DEFAULT_EXPORT_CONFIG = {
  siteTitle: '我的博客',
  background: '../背景.jpg',
  backHref: '../index.html',
}

/**
 * Wrap rendered article HTML in the blog's standalone article document.
 * The result has no external requests other than its configured images.
 */
export function buildArticleHtml(metadata, contentHtml, options = {}) {
  const mode = options.mode || 'export'
  const config = { ...DEFAULT_EXPORT_CONFIG, ...options }
  const title = String(metadata.title || '').trim() || '未命名文章'
  const date = String(metadata.date || '').trim()
  const category = String(metadata.category || '').trim()
  const excerpt = String(metadata.excerpt || '').trim()
  const pageTitle = `${title} - ${config.siteTitle}`
  const metaParts = [date, category].filter(Boolean).map(escapeHtml)
  const metaLine = metaParts.join(' &middot; ')
  const description = excerpt
    ? `\n<meta name="description" content="${escapeHtml(excerpt)}">`
    : ''
  const styles = ARTICLE_STYLES.replace('__ARTICLE_BACKGROUND__', cssUrl(config.background))

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>${escapeHtml(pageTitle)}</title>${description}${options.generator ? `\n<meta name="generator" content="${escapeHtml(options.generator)}">` : ''}
<style>${styles}</style>
</head>
<body class="${mode === 'preview' ? 'preview-mode' : 'article-page'}">

<div class="background"></div>

<div class="article-wrap">
  <a class="back-btn" href="${escapeHtml(config.backHref)}">← 返回首页</a>

  <article class="article-card">
    <h1 class="article-title">${escapeHtml(title)}</h1>
    <div class="article-meta">${metaLine}</div>

    <div class="article-content">
${contentHtml}
    </div>
  </article>
</div>

</body>
</html>
`
}
