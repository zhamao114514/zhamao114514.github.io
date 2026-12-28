import { exportBaseName } from './article.js'
import { GENERATOR, buildExportHtml } from './export.js'

const PDF_RENDER_WIDTH = 794 // A4 width in CSS pixels at 96 DPI

function scopeStyles(css) {
  return css
    .replace(/:root/g, ':host')
    .replace(/(^|\n)html\s*\{/g, '$1:host {')
    .replace(/(^|\n)body\s*\{/g, '$1.pdf-render-body {')
}

async function waitForImages(root, timeout = 6000) {
  const pending = Array.from(root.querySelectorAll('img')).map((image) => {
    if (image.complete) return image.decode?.().catch(() => {}) || Promise.resolve()
    return new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true })
      image.addEventListener('error', resolve, { once: true })
    })
  })
  if (pending.length === 0) return
  await Promise.race([
    Promise.all(pending),
    new Promise((resolve) => setTimeout(resolve, timeout)),
  ])
}

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}

/**
 * Lazily load jsPDF + html2canvas-pro, mount the clean export HTML in an
 * isolated shadow root and rasterize it into a multi-page A4 PDF. The PDF
 * libraries are split into lazy chunks so the editor itself stays lightweight.
 */
export async function createDocumentPdf(doc, { assetDataUrls = new Map(), scale = 2 } = {}) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas-pro'),
  ])
  const { html } = buildExportHtml(doc, { imageMode: 'embed', assetDataUrls })
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const css = parsed.querySelector('style')?.textContent || ''
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${PDF_RENDER_WIDTH}px;background:#ffffff;pointer-events:none;`
  const shadow = host.attachShadow({ mode: 'open' })
  shadow.innerHTML = `<style>${scopeStyles(css)}</style><div class="pdf-render-body export-mode">${parsed.body.innerHTML}</div>`

  try {
    document.body.appendChild(host)
    await document.fonts?.ready
    await waitForImages(shadow)
    await nextPaint()

    const pageElement = shadow.querySelector('.plain-page') || shadow.firstElementChild
    if (!pageElement) throw new Error('PDF 渲染内容为空')
    const canvas = await html2canvas(pageElement, {
      backgroundColor: '#ffffff',
      scale,
      useCORS: true,
      logging: false,
      width: PDF_RENDER_WIDTH,
      height: pageElement.scrollHeight,
      windowWidth: document.documentElement.clientWidth,
      windowHeight: document.documentElement.clientHeight,
      scrollX: 0,
      scrollY: 0,
    })
    if (!canvas.width || !canvas.height) throw new Error('PDF 渲染结果为空')

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true })
    pdf.setProperties({ title: doc.title || '未命名文章', creator: GENERATOR })
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const imageWidth = pageWidth
    const imageHeight = (canvas.height * imageWidth) / canvas.width
    const pages = Math.max(1, Math.ceil(imageHeight / pageHeight))
    const imageData = canvas.toDataURL('image/jpeg', 0.94)
    for (let page = 0; page < pages; page += 1) {
      if (page > 0) pdf.addPage()
      pdf.addImage(imageData, 'JPEG', 0, -(page * pageHeight), imageWidth, imageHeight, undefined, 'FAST')
    }
    const filename = `${exportBaseName(doc.title)}.pdf`
    return { blob: pdf.output('blob'), filename, pages }
  } finally {
    host.remove()
  }
}
