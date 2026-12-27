import { strToU8, zipSync } from 'fflate'
import { renderMarkdown } from './markdown.js'
import { buildPlainDocumentHtml } from './plainTemplate.js'
import {
  buildArticleHtml,
  DEFAULT_EXPORT_CONFIG,
} from './template.js'

export const GENERATOR = 'Moyouqian Markdown Writer'

/**
 * Default real-time preview: a clean white Markdown document that follows the
 * workspace's light/dark choice but has no template or assets from the blog.
 */
export function buildPreviewHtml(doc, { theme = 'light', assetUrls = new Map() } = {}) {
  const rendered = renderMarkdown(doc.markdown || '', {
    mode: 'preview',
    slug: doc.slug || '',
    assetUrls,
  })
  const html = buildPlainDocumentHtml(doc, rendered.html, {
    mode: 'preview',
    theme,
  })
  return { ...rendered, html }
}

/**
 * Easter-egg preview style only. This never replaces the default preview or
 * the generic, independent HTML export.
 */
export function buildBlogPreviewHtml(doc, { background, assetUrls = new Map() } = {}) {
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
    assetDirectory: `${doc.slug}.assets`,
  })
  const html = buildPlainDocumentHtml(doc, rendered.html, {
    mode: 'export',
    theme: 'light',
    generator: GENERATOR,
  })
  return { ...rendered, html }
}

/**
 * Build a self-contained distribution ZIP:
 *   <slug>.html
 *   <slug>.assets/<referenced image files>
 * Extracting it anywhere keeps the relative links inside the HTML valid.
 */
export function buildPublishZip(doc, assetBlobs = new Map()) {
  const rendered = buildExportHtml(doc)
  const files = {
    [`${doc.slug}.html`]: strToU8(rendered.html),
  }
  for (const name of rendered.usedAssets) {
    const bytes = assetBlobs.get(name)
    if (bytes instanceof Uint8Array) {
      files[`${doc.slug}.assets/${name}`] = bytes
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
