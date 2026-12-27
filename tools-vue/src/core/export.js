import { strToU8, zipSync } from 'fflate'
import { renderMarkdown } from './markdown.js'
import {
  buildArticleHtml,
  DEFAULT_EXPORT_CONFIG,
  escapeHtml,
} from './template.js'

export const GENERATOR = 'Moyouqian Markdown Writer'

export function buildPreviewHtml(doc, { background, assetUrls = new Map() } = {}) {
  const rendered = renderMarkdown(doc.markdown || '', {
    mode: 'preview',
    slug: doc.slug || '',
    assetUrls,
  })
  const html = buildArticleHtml(doc, rendered.html, {
    mode: 'preview',
    siteTitle: DEFAULT_EXPORT_CONFIG.siteTitle,
    background: background || DEFAULT_EXPORT_CONFIG.background,
    backHref: '#preview',
  })
  return { ...rendered, html }
}

export function buildExportHtml(doc) {
  const assetNames = new Set((doc.assets || []).map((asset) => asset.name))
  const rendered = renderMarkdown(doc.markdown || '', {
    mode: 'export',
    slug: doc.slug,
    assetUrls: assetNames,
  })
  const html = buildArticleHtml(doc, rendered.html, {
    mode: 'export',
    ...DEFAULT_EXPORT_CONFIG,
    generator: GENERATOR,
  })
  return { ...rendered, html }
}

/**
 * Build a blog-ready ZIP:
 *   articles/<slug>.html
 *   assets/posts/<slug>/<image files>
 * Extracting it at the blog/ directory produces the relative paths in the HTML.
 */
export function buildPublishZip(doc, assetBlobs = new Map()) {
  const rendered = buildExportHtml(doc)
  const files = {
    [`articles/${doc.slug}.html`]: strToU8(rendered.html),
  }
  for (const name of rendered.usedAssets) {
    const bytes = assetBlobs.get(name)
    if (bytes instanceof Uint8Array) {
      files[`assets/posts/${doc.slug}/${name}`] = bytes
    }
  }
  const zipped = zipSync(files, { level: 6 })
  return {
    bytes: zipped,
    html: rendered.html,
    usedAssets: rendered.usedAssets,
    missingImages: rendered.missingImages,
    filename: `${doc.slug}.zip`,
  }
}

export function buildPostCardSnippet(doc) {
  const title = escapeHtml(doc.title?.trim() || '未命名文章')
  const href = `articles/${escapeHtml(doc.slug)}.html`
  const meta = [doc.date, doc.category].filter(Boolean).map(escapeHtml).join(' &middot; ')
  const excerpt = escapeHtml(doc.excerpt?.trim() || '在这里填写文章摘要。')
  return `<a class="post-link" href="${href}">
  <article class="post-card">
    <h2 class="post-title">${title}</h2>
    <div class="post-meta">${meta}</div>
    <p class="post-excerpt">${excerpt}</p>
  </article>
</a>`
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function downloadArticleHtml(doc) {
  const { html } = buildExportHtml(doc)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const filename = `${doc.slug}.html`
  downloadBlob(blob, filename)
  return { filename, html }
}

export function downloadPublishZip(doc, assetBlobs) {
  const { bytes, filename, missingImages } = buildPublishZip(doc, assetBlobs)
  const blob = new Blob([bytes], { type: 'application/zip' })
  downloadBlob(blob, filename)
  return { filename, missingImages }
}
