import { strToU8, zipSync } from 'fflate'
import { exportBaseName } from './article.js'
import { imageRefFromSource, renderMarkdown } from './markdown.js'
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

/**
 * Build standalone HTML.
 * imageMode: external (default, linked asset folder), embed (Base64 data URIs)
 * or omit (remove every image from the exported document).
 */
export function buildExportHtml(doc, { imageMode = 'external', assetDataUrls = new Map() } = {}) {
  const baseName = exportBaseName(doc.title)
  let rendered
  if (imageMode === 'omit') {
    rendered = renderMarkdown(doc.markdown || '', { mode: 'omit' })
  } else if (imageMode === 'embed') {
    rendered = renderMarkdown(doc.markdown || '', { mode: 'embed', assetDataUrls })
  } else {
    const assetNames = new Set((doc.assets || []).map((asset) => asset.name))
    rendered = renderMarkdown(doc.markdown || '', {
      mode: 'export',
      assetUrls: assetNames,
      assetDirectory: `${baseName}.assets`,
    })
  }
  const html = buildPlainDocumentHtml(doc, rendered.html, {
    mode: 'export',
    theme: 'light',
    generator: GENERATOR,
  })
  return { ...rendered, html, baseName, imageMode }
}

/** A ZIP containing <title>.html and its referenced <title>.assets/ images. */
export function buildPublishZip(doc, assetBlobs = new Map()) {
  const rendered = buildExportHtml(doc, { imageMode: 'external' })
  const files = {
    [`${rendered.baseName}.html`]: strToU8(rendered.html),
  }
  const missingImages = [...rendered.missingImages]
  for (const name of rendered.usedAssets) {
    const bytes = assetBlobs.get(name)
    if (bytes instanceof Uint8Array) files[`${rendered.baseName}.assets/${name}`] = bytes
    else if (!missingImages.includes(name)) missingImages.push(name)
  }
  return {
    bytes: zipSync(files, { level: 6 }),
    html: rendered.html,
    usedAssets: rendered.usedAssets,
    missingImages,
    filename: `${rendered.baseName}.zip`,
  }
}

function closingBackticks(text, from, runLength) {
  let index = from
  while (index < text.length) {
    if (text[index] !== '`') {
      index += 1
      continue
    }
    let length = 1
    while (text[index + length] === '`') length += 1
    if (length === runLength) return index
    index += length
  }
  return -1
}

/**
 * Rewrite inline Markdown images only in prose. Fenced code blocks and inline
 * code spans are left untouched, so examples inside code stay intact.
 */
export function mapMarkdownImages(source, onImage) {
  const usedAssets = new Set()
  const missingImages = new Set()
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n')

  function rewriteSegment(segment) {
    return segment.replace(/(?<!\\)!\[([^\]]*)\]\(([^)\n]+)\)/g, (raw, alt, destination) => {
      let target = destination.trim()
      if (target.startsWith('<')) {
        const end = target.indexOf('>')
        if (end !== -1) target = target.slice(1, end)
      } else {
        target = target.split(/\s+/)[0]
      }
      const result = onImage({ raw, alt, destination: target, managedName: imageRefFromSource(target) })
      if (typeof result === 'string') return result
      if (result?.usedAsset) usedAssets.add(result.usedAsset)
      if (result?.missingAsset) missingImages.add(result.missingAsset)
      return result?.text ?? raw
    })
  }

  function rewriteInline(line) {
    let output = ''
    let plainStart = 0
    let index = 0
    while (index < line.length) {
      if (line[index] !== '`') {
        index += 1
        continue
      }
      let run = 1
      while (line[index + run] === '`') run += 1
      const close = closingBackticks(line, index + run, run)
      if (close === -1) {
        index += run
        continue
      }
      output += rewriteSegment(line.slice(plainStart, index))
      output += line.slice(index, close + run)
      index = close + run
      plainStart = index
    }
    return output + rewriteSegment(line.slice(plainStart))
  }

  let fence = null
  const output = []
  for (const line of lines) {
    if (fence) {
      output.push(line)
      const closing = new RegExp(`^ {0,3}${fence.char}{${fence.length},}[ \\t]*$`)
      if (closing.test(line)) fence = null
      continue
    }
    const opening = line.match(/^ {0,3}(`{3,}|~{3,})/)
    if (opening) {
      fence = { char: opening[1][0], length: opening[1].length }
      output.push(line)
      continue
    }
    output.push(rewriteInline(line))
  }

  return {
    markdown: output.join('\n'),
    usedAssets: [...usedAssets],
    missingImages: [...missingImages],
  }
}

/**
 * Markdown export modes:
 * external -> original Markdown with images/<name> references;
 * omit     -> all inline images removed;
 * embed    -> referenced local images replaced by Base64 data URIs.
 */
export function buildMarkdownExport(doc, { imageMode = 'external', assetDataUrls = new Map() } = {}) {
  const baseName = exportBaseName(doc.title)
  let result
  if (imageMode === 'omit') {
    result = mapMarkdownImages(doc.markdown || '', () => '')
  } else if (imageMode === 'embed') {
    result = mapMarkdownImages(doc.markdown || '', (image) => {
      if (!image.managedName) return image.raw
      const dataUrl = assetDataUrls.get?.(image.managedName)
      if (!dataUrl) return { text: image.raw, missingAsset: image.managedName }
      return { text: `![${image.alt}](${dataUrl})`, usedAsset: image.managedName }
    })
  } else {
    result = mapMarkdownImages(doc.markdown || '', (image) => (
      image.managedName ? { text: image.raw, usedAsset: image.managedName } : image.raw
    ))
  }
  return {
    content: result.markdown,
    filename: `${baseName}.md`,
    usedAssets: result.usedAssets,
    missingImages: result.missingImages,
    imageMode,
  }
}

/** A ZIP containing <title>.md and its referenced images/ files. */
export function buildMarkdownZip(doc, assetBlobs = new Map()) {
  const result = buildMarkdownExport(doc, { imageMode: 'external' })
  const baseName = exportBaseName(doc.title)
  const files = { [`${baseName}.md`]: strToU8(result.content) }
  const missingImages = []
  for (const name of result.usedAssets) {
    const bytes = assetBlobs.get(name)
    if (bytes instanceof Uint8Array) files[`images/${name}`] = bytes
    else if (!missingImages.includes(name)) missingImages.push(name)
  }
  return {
    bytes: zipSync(files, { level: 6 }),
    markdown: result.content,
    usedAssets: result.usedAssets,
    missingImages,
    filename: `${baseName}.zip`,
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

export function downloadArticleHtml(doc, options = {}) {
  const { html, baseName } = buildExportHtml(doc, options)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const filename = `${baseName}.html`
  downloadBlob(blob, filename)
  return { filename, html }
}

export function downloadMarkdownExport(doc, options = {}) {
  const result = buildMarkdownExport(doc, options)
  downloadBlob(new Blob([result.content], { type: 'text/markdown;charset=utf-8' }), result.filename)
  return result
}

export function downloadMarkdownZip(doc, assetBlobs) {
  const { bytes, filename, missingImages } = buildMarkdownZip(doc, assetBlobs)
  downloadBlob(new Blob([bytes], { type: 'application/zip' }), filename)
  return { filename, missingImages }
}

export function downloadPublishZip(doc, assetBlobs) {
  const { bytes, filename, missingImages } = buildPublishZip(doc, assetBlobs)
  downloadBlob(new Blob([bytes], { type: 'application/zip' }), filename)
  return { filename, missingImages }
}
