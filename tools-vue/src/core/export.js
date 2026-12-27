import { strToU8, zipSync } from 'fflate'
import { exportBaseName } from './article.js'
import { renderMarkdown } from './markdown.js'
import { buildPlainDocumentHtml } from './plainTemplate.js'

export const GENERATOR = 'Moyouqian Markdown Writer'

export function buildPreviewHtml(doc, { theme = 'light', assetUrls = new Map() } = {}) {
  const rendered = renderMarkdown(doc.markdown || '', {
    mode: 'preview',
    assetUrls,
  })
  const html = buildPlainDocumentHtml(doc, rendered.html, { mode: 'preview', theme })
  return { ...rendered, html }
}

export function buildExportHtml(doc) {
  const baseName = exportBaseName(doc.title)
  const assetNames = new Set((doc.assets || []).map((asset) => asset.name))
  const rendered = renderMarkdown(doc.markdown || '', {
    mode: 'export',
    assetUrls: assetNames,
    assetDirectory: `${baseName}.assets`,
  })
  const html = buildPlainDocumentHtml(doc, rendered.html, {
    mode: 'export',
    theme: 'light',
    generator: GENERATOR,
  })
  return { ...rendered, html, baseName }
}

/** A ZIP containing <title>.html and its referenced <title>.assets/ images. */
export function buildPublishZip(doc, assetBlobs = new Map()) {
  const rendered = buildExportHtml(doc)
  const files = {
    [`${rendered.baseName}.html`]: strToU8(rendered.html),
  }
  for (const name of rendered.usedAssets) {
    const bytes = assetBlobs.get(name)
    if (bytes instanceof Uint8Array) files[`${rendered.baseName}.assets/${name}`] = bytes
  }
  return {
    bytes: zipSync(files, { level: 6 }),
    html: rendered.html,
    usedAssets: rendered.usedAssets,
    missingImages: rendered.missingImages,
    filename: `${rendered.baseName}.zip`,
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
  const { html, baseName } = buildExportHtml(doc)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const filename = `${baseName}.html`
  downloadBlob(blob, filename)
  return { filename, html }
}

export function downloadPublishZip(doc, assetBlobs) {
  const { bytes, filename, missingImages } = buildPublishZip(doc, assetBlobs)
  const blob = new Blob([bytes], { type: 'application/zip' })
  downloadBlob(blob, filename)
  return { filename, missingImages }
}
