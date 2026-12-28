import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, stat } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { strFromU8, unzipSync } from 'fflate'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
}

let staticServer = null
let baseOrigin = process.env.E2E_BASE_URL ? new URL(process.env.E2E_BASE_URL).origin : ''
let baseUrl = process.env.E2E_BASE_URL || ''
if (!baseUrl) {
  staticServer = http.createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      let filePath = path.resolve(repoRoot, pathname.replace(/^\/+/, ''))
      if (filePath !== repoRoot && !filePath.startsWith(repoRoot + path.sep)) throw new Error('outside root')
      if ((await stat(filePath)).isDirectory()) filePath = path.join(filePath, 'index.html')
      const body = await readFile(filePath)
      response.writeHead(200, {
        'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      })
      response.end(body)
    } catch {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('Not found')
    }
  })
  await new Promise((resolve, reject) => {
    staticServer.once('error', reject)
    staticServer.listen(0, '127.0.0.1', resolve)
  })
  staticServer.unref()
  baseOrigin = `http://127.0.0.1:${staticServer.address().port}`
  baseUrl = `${baseOrigin}/tools/markdown/index.html`
}

const artifactDir = process.env.E2E_ARTIFACT_DIR || path.join(os.tmpdir(), 'markdown-writer-e2e')
await mkdir(artifactDir, { recursive: true })

const browserCandidates = [
  process.env.E2E_BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean)
const executablePath = browserCandidates.find((candidate) => existsSync(candidate))
assert.ok(executablePath, 'Set E2E_BROWSER_PATH to an installed Edge or Chrome executable')

const PNG_PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

const browser = await chromium.launch({ executablePath, headless: true })
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
  locale: 'zh-CN',
})

const errors = []
function watch(page, label) {
  page.on('pageerror', (error) => errors.push(`${label} pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${label} console: ${message.text()}`)
  })
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${label} HTTP ${response.status()}: ${response.url()}`)
  })
  page.on('requestfailed', (request) => {
    errors.push(`${label} request failed: ${request.url()} ${request.failure()?.errorText || ''}`)
  })
}

async function waitSaved(page) {
  await page.waitForFunction(
    () => document.querySelector('[data-testid="save-status"]')?.textContent.trim() === '已保存',
    null,
    { timeout: 8000 },
  )
}

async function waitScrollRatio(read, expected, tolerance, label) {
  let last
  for (let attempt = 0; attempt < 70; attempt += 1) {
    try { last = await read() } catch (error) { last = { error: error.message } }
    if (last && !last.error && Math.abs(last.ratio - expected) <= tolerance) return last
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error(`${label}: expected ratio ${expected}, last ${JSON.stringify(last)}`)
}

async function assertNoOverflow(page, label) {
  const widths = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }))
  assert.ok(
    widths.document <= widths.viewport + 1 && widths.body <= widths.viewport + 1,
    `${label} has horizontal overflow: ${JSON.stringify(widths)}`,
  )
}

const page = await context.newPage()
watch(page, 'desktop')
await page.goto(baseUrl, { waitUntil: 'networkidle' })
await page.locator('[data-testid="markdown-editor"] .cm-content').waitFor()

const previewFrame = () => page.frameLocator('[data-testid="article-preview"]')
const previewDocument = () => page.frames().find((candidate) => candidate !== page.mainFrame())
const frameElement = '[data-testid="article-preview"]'

// First visit: no tutorial article, no metadata form, no external theme.
assert.equal(await page.title(), 'Markdown 写作台 - 工具箱')
assert.equal(await page.locator('h1').first().textContent(), 'Markdown 写作台')
assert.equal(await page.locator('.draft-count').textContent(), '1')
assert.equal(await page.locator('[data-testid="doc-title"]').inputValue(), '未命名文章')
assert.equal(await page.locator('[data-testid="doc-title"]').count(), 1)
assert.equal(await page.locator('.meta-grid, .meta-card, [data-testid="meta-slug"], [data-testid="meta-date"], [data-testid="meta-category"], [data-testid="meta-excerpt"]').count(), 0)
assert.equal(await page.locator('.cm-content .cm-placeholder').innerText(), '从这里开始写 Markdown…')
await previewFrame().locator('h1.plain-title').waitFor()
assert.equal(await previewFrame().locator('h1.plain-title').textContent(), '未命名文章')
assert.equal(await previewFrame().locator('.plain-content *').count(), 0)
assert.equal(await previewFrame().locator('.plain-meta').count(), 0)
assert.equal(await previewFrame().locator('.article-card').count(), 0)
assert.equal(await previewFrame().locator('.background').count(), 0)
assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light')
const initialUi = await page.locator('body').innerText()
assert.ok(initialUi.includes('实时预览'))
assert.ok(!initialUi.includes('发布预览'))
for (const removed of ['开始使用 Markdown 写作台', '示例草稿', 'Slug', '摘要', '标题同时用于', '博客', '彩蛋', '博客联动']) {
  assert.ok(!initialUi.includes(removed), `Removed UI copy is still visible: ${removed}`)
}
assert.equal(await page.locator('.nav-links').count(), 0)
assert.equal(await page.locator('a[href*="blog"]').count(), 0)
assert.equal(await page.locator('.editor-host').evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(255, 255, 255)')
assert.equal(await page.locator('.preview-body').evaluate((element) => getComputedStyle(element).backgroundColor), 'rgb(255, 255, 255)')
const initialPreviewColors = await previewDocument().evaluate(() => ({
  html: getComputedStyle(document.documentElement).backgroundColor,
  body: getComputedStyle(document.body).backgroundColor,
  page: getComputedStyle(document.querySelector('.plain-page')).backgroundColor,
}))
assert.deepEqual(initialPreviewColors, {
  html: 'rgb(255, 255, 255)',
  body: 'rgb(255, 255, 255)',
  page: 'rgb(255, 255, 255)',
})
await assertNoOverflow(page, 'desktop initial')
await page.screenshot({ path: path.join(artifactDir, 'desktop-plain-white.png'), fullPage: true })

// Edit the simple title and Markdown, including unsafe raw HTML that must be sanitized.
await page.locator('[data-testid="doc-title"]').fill('浏览器验证文档')
const desktopMarkdown = [
  '# 浏览器验证文档',
  '',
  '这是一段用于验证 **实时预览** 与独立导出的正文，包含 *斜体*、`inline` 和 ~~旧内容~~。',
  '',
  '## 功能清单',
  '',
  '- [x] 本地草稿',
  '- [ ] 待导出',
  '',
  '| 项目 | 状态 |',
  '| --- | --- |',
  '| 表格 | 正常 |',
  '',
  '```js',
  'const safe = true',
  '```',
  '',
  '> 引用里的内容。',
  '',
  '<script>window.__writerXss = true</script>',
  '<img alt="raw" onerror="window.__writerXss = true">',
  '[bad](javascript:alert(1))',
].join('\n')

await page.locator('.cm-content').click()
await page.keyboard.insertText(desktopMarkdown)
await previewFrame().locator('h1.plain-title').filter({ hasText: '浏览器验证文档' }).waitFor()
assert.equal(await previewFrame().locator('h1.plain-title').textContent(), '浏览器验证文档')
assert.equal(await previewFrame().locator('h2').first().textContent(), '浏览器验证文档')
assert.equal(await previewFrame().locator('table').count(), 1)
assert.equal(await previewFrame().locator('.task-list-item').count(), 2)
assert.ok(await previewFrame().locator('pre code.hljs.language-js .hljs-keyword').count() > 0)
assert.equal(await previewFrame().locator('s').textContent(), '旧内容')
const initialFrame = page.frames().find((candidate) => candidate !== page.mainFrame())
assert.equal(await initialFrame.locator('script').count(), 0)
assert.equal(await initialFrame.locator('[onerror]').count(), 0)
assert.equal(await initialFrame.locator('a[href^="javascript"]').count(), 0)
assert.equal(await page.evaluate(() => window.__writerXss), undefined)
assert.ok((await page.locator('.composer-stats').innerText()).includes('字'))
await assertNoOverflow(page, 'desktop content')
await waitSaved(page)

// Theme toggle syncs source and plain preview; persisted title survives reload.
assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light')
await page.locator('[data-testid="theme-toggle"]').click()
assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark')
assert.equal(await page.evaluate(() => localStorage.getItem('theme')), 'dark')
await previewFrame().locator('html[data-doc-theme="dark"]').waitFor()
assert.equal(await previewDocument().evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(20, 21, 24)')
assert.equal(await previewFrame().locator('.article-card').count(), 0)
await page.screenshot({ path: path.join(artifactDir, 'desktop-dark.png'), fullPage: true })
await page.locator('[data-testid="theme-toggle"]').click()
await previewFrame().locator('.plain-title').waitFor()
assert.equal(await previewDocument().evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)')

await page.reload({ waitUntil: 'networkidle' })
await page.locator('[data-testid="markdown-editor"] .cm-content').waitFor()
assert.equal(await page.locator('[data-testid="doc-title"]').inputValue(), '浏览器验证文档')
await page.waitForFunction(() => document.querySelector('.cm-content')?.innerText.includes('浏览器验证文档'))
await previewFrame().locator('h1.plain-title').filter({ hasText: '浏览器验证文档' }).waitFor()
assert.equal(await page.locator('.draft-count').textContent(), '1')
assert.equal(await page.evaluate(() => window.__writerXss), undefined)

// The old five-click easter egg is gone: clicking the heading changes nothing.
for (let click = 0; click < 5; click += 1) await page.locator('[data-testid="writer-title"]').click()
await page.waitForTimeout(160)
assert.equal(await previewFrame().locator('.plain-page').count(), 1)
assert.equal(await previewFrame().locator('.article-card').count(), 0)
assert.equal(await previewDocument().locator('.background').count(), 0)
assert.equal(await page.locator('.toast-success').filter({ hasText: '彩蛋' }).count(), 0)
assert.equal(await page.locator('[data-testid="writer-title"]').getAttribute('title'), null)

// Maximize: the editing area fills the viewport and restores by button or Escape.
const composer = page.locator('.composer')
const beforeMaximize = await composer.boundingBox()
assert.ok(beforeMaximize.x > 50 && beforeMaximize.width < 1440 && beforeMaximize.y > 0)
const maximizeButton = page.locator('[data-testid="toggle-maximize"]')
assert.equal(await maximizeButton.getAttribute('aria-pressed'), 'false')
assert.ok((await maximizeButton.innerText()).includes('最大化'))
await maximizeButton.click()
await page.waitForFunction(() => document.querySelector('.composer').classList.contains('maximized'))
await page.waitForTimeout(120)
const maximizedBox = await composer.boundingBox()
assert.ok(Math.abs(maximizedBox.x) <= 0.5 && Math.abs(maximizedBox.y) <= 0.5)
assert.ok(Math.abs(maximizedBox.width - 1440) <= 0.5 && Math.abs(maximizedBox.height - 1000) <= 0.5)
assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden')
assert.equal(await maximizeButton.getAttribute('aria-pressed'), 'true')
assert.ok((await maximizeButton.innerText()).includes('还原'))
assert.equal(await page.locator('.editor-pane').isVisible(), true)
assert.equal(await page.locator('.preview-pane').isVisible(), true)
await page.screenshot({ path: path.join(artifactDir, 'desktop-maximized.png') })
await maximizeButton.click()
await page.waitForFunction(() => !document.querySelector('.composer').classList.contains('maximized'))
assert.equal(await page.evaluate(() => document.body.style.overflow), '')
const restoredBox = await composer.boundingBox()
assert.ok(restoredBox.x > 50 && restoredBox.width < 1440)
await maximizeButton.click()
await page.waitForFunction(() => document.querySelector('.composer').classList.contains('maximized'))
await page.keyboard.press('Escape')
await page.waitForFunction(() => !document.querySelector('.composer').classList.contains('maximized'))
assert.equal(await page.evaluate(() => document.body.style.overflow), '')
await page.waitForTimeout(100)

// Build a long document so both panes have real scrollable height.
await page.locator('.cm-content').click()
await page.keyboard.press('Control+End')
const longTail = Array.from({ length: 64 }, (_, index) => `\n\n段落 ${index + 1}：这是用于验证双向同步滚动与编辑行高亮的补充内容。`).join('')
await page.keyboard.insertText(longTail)
await previewFrame().locator('p').filter({ hasText: '段落 64' }).waitFor()
await waitSaved(page)

const syncToggle = page.locator('[data-testid="sync-scroll-toggle"]')
const highlightToggle = page.locator('[data-testid="highlight-toggle"]')
assert.equal(await syncToggle.getAttribute('role'), 'switch')
assert.equal(await syncToggle.getAttribute('aria-checked'), 'true')
assert.equal(await highlightToggle.getAttribute('role'), 'switch')
assert.equal(await highlightToggle.getAttribute('aria-checked'), 'false')
assert.ok((await syncToggle.innerText()).includes('同步滚动'))
assert.ok((await highlightToggle.innerText()).includes('高亮编辑行'))

const editorMetrics = () => page.locator('.cm-scroller').evaluate((element) => {
  const max = Math.max(0, element.scrollHeight - element.clientHeight)
  return { max, top: element.scrollTop, ratio: max > 0 ? element.scrollTop / max : 0 }
})
const previewMetrics = () => previewDocument().evaluate(() => {
  const element = document.scrollingElement || document.documentElement
  const max = Math.max(0, element.scrollHeight - element.clientHeight)
  return { max, top: element.scrollTop, ratio: max > 0 ? element.scrollTop / max : 0 }
})
const editorRanges = await editorMetrics()
const previewRanges = await previewMetrics()
assert.ok(editorRanges.max > 200, `editor is not scrollable: ${JSON.stringify(editorRanges)}`)
assert.ok(previewRanges.max > 200, `preview is not scrollable: ${JSON.stringify(previewRanges)}`)

// Sync ON: scrolling either pane moves the other pane in both directions.
await page.locator('.cm-scroller').evaluate((element) => { element.scrollTop = 0 })
await waitScrollRatio(previewMetrics, 0, 0.015, 'editor to preview top')
await page.locator('.cm-scroller').evaluate((element) => {
  element.scrollTop = Math.round((element.scrollHeight - element.clientHeight) * 0.58)
})
const previewAt58 = await waitScrollRatio(previewMetrics, 0.58, 0.045, 'editor to preview 58%')
assert.ok(previewAt58.top > 100)
await previewDocument().evaluate(() => {
  const element = document.scrollingElement || document.documentElement
  element.scrollTop = Math.round((element.scrollHeight - element.clientHeight) * 0.24)
})
const editorAt24 = await waitScrollRatio(editorMetrics, 0.24, 0.04, 'preview to editor 24%')
assert.ok(editorAt24.top > 20)

// Sync OFF: each pane can move independently.
await syncToggle.click()
assert.equal(await syncToggle.getAttribute('aria-checked'), 'false')
await page.locator('.cm-scroller').evaluate((element) => {
  element.scrollTop = Math.round((element.scrollHeight - element.clientHeight) * 0.72)
})
await page.waitForTimeout(280)
const previewWhileOff = await previewMetrics()
const editorWhileOff = await editorMetrics()
assert.ok(Math.abs(previewWhileOff.ratio - 0.24) < 0.04, `preview moved while sync was off: ${JSON.stringify(previewWhileOff)}`)
assert.ok(Math.abs(editorWhileOff.ratio - 0.72) < 0.035, `editor did not move independently: ${JSON.stringify(editorWhileOff)}`)
await previewDocument().evaluate(() => {
  const element = document.scrollingElement || document.documentElement
  element.scrollTop = Math.round((element.scrollHeight - element.clientHeight) * 0.82)
})
await page.waitForTimeout(280)
const editorAfterPreviewOff = await editorMetrics()
assert.ok(Math.abs(editorAfterPreviewOff.ratio - editorWhileOff.ratio) < 0.02, 'editor followed preview while sync was off')

// Sync ON again: it immediately aligns preview with the editor's current position.
await syncToggle.click()
assert.equal(await syncToggle.getAttribute('aria-checked'), 'true')
const alignedAfterOn = await waitScrollRatio(previewMetrics, editorAfterPreviewOff.ratio, 0.045, 'sync re-enabled alignment')
assert.ok(Math.abs(alignedAfterOn.ratio - editorAfterPreviewOff.ratio) < 0.045)

// Highlight OFF by default. Turning it ON outlines the rendered block of the current editor line.
await previewFrame().locator('.source-line-highlight').waitFor({ state: 'detached' })
await highlightToggle.click()
assert.equal(await highlightToggle.getAttribute('aria-checked'), 'true')
await previewFrame().locator('p.source-line-highlight').filter({ hasText: '段落 64' }).waitFor()
assert.equal(await previewDocument().locator('.source-line-highlight').count(), 1)
assert.ok(Number(await previewDocument().locator('p.source-line-highlight').getAttribute('source-start')) > 40)
await page.screenshot({ path: path.join(artifactDir, 'desktop-highlight-paragraph.png') })

// Move to the first source line: the matching preview heading is outlined.
await page.locator('.cm-content').click()
await page.keyboard.press('Control+Home')
await page.waitForFunction(() => document.querySelector('.statusbar')?.innerText.includes('第 1 行'))
await previewFrame().locator('h2.source-line-highlight').filter({ hasText: '浏览器验证文档' }).waitFor()
assert.equal(await previewDocument().locator('.source-line-highlight').count(), 1)
const outlineStyle = await previewDocument().locator('h2.source-line-highlight').evaluate((element) => ({
  style: getComputedStyle(element).outlineStyle,
  width: getComputedStyle(element).outlineWidth,
}))
assert.equal(outlineStyle.style, 'solid')
assert.notEqual(outlineStyle.width, '0px')

// Move to a table source line: the whole rendered table wrapper is outlined.
await page.locator('.cm-line').filter({ hasText: '| 项目 | 状态 |' }).first().click()
await page.waitForFunction(() => document.querySelector('.statusbar')?.innerText.includes('第 10 行'))
await previewFrame().locator('.table-wrap.source-line-highlight').waitFor()
assert.equal(await previewDocument().locator('.source-line-highlight').count(), 1)
assert.equal(await previewDocument().locator('.source-line-highlight table').count(), 1)
await page.screenshot({ path: path.join(artifactDir, 'desktop-highlight-table.png') })

// OFF clears the outline immediately.
await highlightToggle.click()
assert.equal(await highlightToggle.getAttribute('aria-checked'), 'false')
await previewFrame().locator('.source-line-highlight').waitFor({ state: 'detached' })

// Both switches belong to split mode; leaving split hides them.
await page.locator('[data-mode="edit"]').click()
assert.equal(await page.locator('[data-testid="sync-scroll-toggle"]').count(), 0)
assert.equal(await page.locator('[data-testid="highlight-toggle"]').count(), 0)
await page.locator('[data-mode="split"]').click()
assert.equal(await syncToggle.getAttribute('aria-checked'), 'true')
assert.equal(await highlightToggle.getAttribute('aria-checked'), 'false')
await previewFrame().locator('.source-line-highlight').waitFor({ state: 'detached' })

// Create another blank draft and exercise toolbar formatting.
await page.locator('[data-testid="new-doc"]').click()
await page.waitForFunction(() => document.querySelector('.draft-count')?.textContent.trim() === '2')
await page.locator('[data-testid="doc-title"]').fill('Second Post')
await page.locator('.cm-content').click()
await page.keyboard.insertText('## 新草稿\n\n正文内容')
await page.keyboard.press('Control+End')
await page.locator('[data-tool="bold"]').click()
await page.keyboard.insertText('重点')
await page.keyboard.press('Control+End')
await page.keyboard.press('Control+i')
await page.keyboard.insertText('斜体')
await previewFrame().locator('strong').filter({ hasText: '重点' }).waitFor()
assert.equal(await previewFrame().locator('strong').textContent(), '重点')
assert.equal(await previewFrame().locator('em').textContent(), '斜体')
await page.keyboard.press('Control+s')
await page.locator('.toast-success').filter({ hasText: '草稿已保存' }).waitFor()
await waitSaved(page)

// Import plain Markdown: filename becomes the title; source has no YAML front matter.
const importedSource = [
  '## 导入内容',
  '',
  '这段来自 .md 文件，支持 **原始 Markdown** 导入。',
  '',
  '- 第一项',
  '- 第二项',
  '',
].join('\n')
await page.locator('[data-testid="import-input"]').setInputFiles({
  name: 'imported-note.md',
  mimeType: 'text/markdown',
  buffer: Buffer.from(importedSource, 'utf8'),
})
await page.waitForFunction(() => document.querySelector('[data-testid="doc-title"]')?.value === 'imported-note')
assert.equal(await page.locator('.draft-count').textContent(), '3')
await previewFrame().locator('h2').filter({ hasText: '导入内容' }).waitFor()
assert.equal(await previewFrame().locator('li').count(), 2)
await waitSaved(page)

const [markdownDownload] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-testid="download-md"]').click(),
])
assert.equal(markdownDownload.suggestedFilename(), 'imported-note.md')
const markdownPath = path.join(artifactDir, 'imported-note.md')
await markdownDownload.saveAs(markdownPath)
const downloadedMarkdown = await readFile(markdownPath, 'utf8')
assert.equal(downloadedMarkdown, importedSource)
assert.ok(!downloadedMarkdown.startsWith('---'))

// Insert a local image through the real file input.
await page.locator('.cm-content').click()
await page.keyboard.press('Control+End')
await page.locator('.editor-shell input[type="file"]').setInputFiles({
  name: 'pixel.png',
  mimeType: 'image/png',
  buffer: PNG_PIXEL,
})
await page.locator('.toast-success').filter({ hasText: '已插入 1 张图片' }).waitFor()
await page.waitForFunction(() => document.querySelector('.cm-content')?.innerText.includes('images/img-'))
await previewFrame().locator('img[src^="blob:"]').waitFor()
await page.waitForFunction(() => {
  const image = document.querySelector('[data-testid="article-preview"]')?.contentDocument?.querySelector('img[src^="blob:"]')
  return Boolean(image && image.complete && image.naturalWidth > 0)
})
await waitSaved(page)

// Export dialog: Markdown / HTML / PDF and three local-image modes.
await page.locator('[data-testid="open-publish"]').click()
const dialog = page.locator('[data-testid="publish-dialog"]')
await dialog.waitFor()
const dialogText = await dialog.innerText()
assert.ok(dialogText.includes('导出文档'))
assert.ok(dialogText.includes('1 张本地图片'))
for (const format of ['markdown', 'html', 'pdf']) {
  assert.equal(await dialog.locator(`[data-testid="format-${format}"]`).getAttribute('role'), 'radio')
}
for (const mode of ['none', 'embed', 'zip']) {
  assert.equal(await dialog.locator(`[data-testid="image-mode-${mode}"]`).getAttribute('role'), 'radio')
}
assert.equal(await dialog.locator('[data-testid="format-html"]').getAttribute('aria-checked'), 'true')
assert.equal(await dialog.locator('[data-testid="image-mode-embed"]').getAttribute('aria-checked'), 'true')
assert.equal((await dialog.locator('[data-testid="export-filename"]').innerText()).trim(), 'imported-note.html')
assert.ok((await dialog.locator('[data-testid="confirm-export"]').innerText()).includes('导出 HTML 文件'))
for (const removed of ['博客', '彩蛋', 'Slug', '摘要', '文章信息', 'card-snippet']) {
  assert.ok(!dialogText.includes(removed), `Export dialog still mentions: ${removed}`)
}

const downloadFromDialog = async (filename, timeout = 30000) => {
  await page.waitForFunction(() => document.querySelector('[data-testid="confirm-export"]')?.disabled === false)
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout }),
    dialog.locator('[data-testid="confirm-export"]').click(),
  ])
  assert.equal(download.suggestedFilename(), filename)
  return download
}
const base64Png = PNG_PIXEL.toString('base64')
const inlinePng = `data:image/png;base64,${base64Png}`

// HTML + embedded Base64 (default when local images exist).
const htmlEmbedDownload = await downloadFromDialog('imported-note.html')
const htmlEmbedPath = path.join(artifactDir, 'imported-note-embed.html')
await htmlEmbedDownload.saveAs(htmlEmbedPath)
const htmlEmbed = await readFile(htmlEmbedPath, 'utf8')
assert.ok(htmlEmbed.startsWith('<!DOCTYPE html>'))
assert.ok(htmlEmbed.includes('<html lang="zh-CN">'))
assert.ok(htmlEmbed.includes('<title>imported-note</title>'))
assert.ok(htmlEmbed.includes('<body class="export-mode">'))
assert.ok(htmlEmbed.includes('<h1 class="plain-title">imported-note</h1>'))
assert.ok(htmlEmbed.includes('<h2>导入内容</h2>'))
assert.ok(htmlEmbed.includes('<strong>原始 Markdown</strong>'))
assert.ok(htmlEmbed.includes('--doc-bg: #ffffff'))
assert.ok(htmlEmbed.includes(`src="${inlinePng}"`))
assert.equal((htmlEmbed.match(/<img\b/g) || []).length, 1)
for (const forbidden of ['<script', 'onerror', 'javascript:', 'plain-meta', '博客', 'article-card', '背景.jpg', '../index.html', 'assets/posts', '2026-12', 'source-start', './imported-note.assets']) {
  assert.ok(!htmlEmbed.includes(forbidden), `Embedded HTML contains removed data: ${forbidden}`)
}
assert.ok(htmlEmbed.includes('.task-list-item-checkbox'))
assert.ok(htmlEmbed.includes('--doc-hl-keyword'))
await page.locator('.toast-success').filter({ hasText: 'imported-note.html 已导出' }).waitFor()

// HTML without images: remove the image completely, keep surrounding text.
await dialog.locator('[data-testid="image-mode-none"]').click()
assert.equal(await dialog.locator('[data-testid="image-mode-none"]').getAttribute('aria-checked'), 'true')
assert.equal((await dialog.locator('[data-testid="export-filename"]').innerText()).trim(), 'imported-note.html')
const htmlNoneDownload = await downloadFromDialog('imported-note.html')
const htmlNonePath = path.join(artifactDir, 'imported-note-no-images.html')
await htmlNoneDownload.saveAs(htmlNonePath)
const htmlNoImages = await readFile(htmlNonePath, 'utf8')
assert.ok(!htmlNoImages.includes('<img'))
assert.ok(!htmlNoImages.includes('data:image'))
assert.ok(!htmlNoImages.includes('images/img-'))
assert.ok(htmlNoImages.includes('<h2>导入内容</h2>'))
assert.ok(htmlNoImages.includes('<strong>原始 Markdown</strong>'))
assert.ok(htmlNoImages.includes('第一项'))

// HTML archive: HTML plus matching .assets folder; references stay relative.
await dialog.locator('[data-testid="image-mode-zip"]').click()
assert.equal(await dialog.locator('[data-testid="image-mode-zip"]').getAttribute('aria-checked'), 'true')
assert.equal((await dialog.locator('[data-testid="export-filename"]').innerText()).trim(), 'imported-note.zip')
assert.ok((await dialog.locator('[data-testid="confirm-export"]').innerText()).includes('导出 ZIP 压缩包'))
const zipDownload = await downloadFromDialog('imported-note.zip')
const zipPath = path.join(artifactDir, 'imported-note-html-package.zip')
await zipDownload.saveAs(zipPath)
const zipFiles = unzipSync(new Uint8Array(await readFile(zipPath)))
const imageEntry = Object.keys(zipFiles).find((name) => name.startsWith('imported-note.assets/img-'))
assert.ok(imageEntry, 'Expected an image under imported-note.assets/')
assert.deepEqual(Object.keys(zipFiles).sort(), ['imported-note.html', imageEntry].sort())
const zippedHtml = strFromU8(zipFiles['imported-note.html'])
assert.ok(zippedHtml.includes(`src="./${imageEntry}"`))
assert.ok(!zippedHtml.includes('data:image/png;base64'))
assert.ok(zippedHtml.includes('<h2>导入内容</h2>'))
assert.equal((zippedHtml.match(/<img\b/g) || []).length, 1)
assert.deepEqual([...zipFiles[imageEntry]], [...PNG_PIXEL])

const viewer = await context.newPage()
watch(viewer, 'exported document')
await viewer.route('https://exported.test/**', async (route) => {
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname)
  if (pathname === '/imported-note.html') {
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: zippedHtml })
  } else if (`/${imageEntry}` === pathname) {
    await route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(zipFiles[imageEntry]) })
  } else {
    await route.fulfill({ status: 404, body: 'not found' })
  }
})
await viewer.goto('https://exported.test/imported-note.html', { waitUntil: 'networkidle' })
assert.equal(await viewer.locator('h1.plain-title').textContent(), 'imported-note')
assert.equal(await viewer.locator('.plain-meta').count(), 0)
assert.equal(await viewer.locator('.plain-content img').count(), 1)
assert.equal(await viewer.locator('.plain-content img').evaluate((image) => image.complete && image.naturalWidth > 0), true)
assert.equal(await viewer.locator('.article-card').count(), 0)
assert.equal(await viewer.locator('.background').count(), 0)
assert.equal(await viewer.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)')
assert.equal(await viewer.locator('script').count(), 0)
await viewer.screenshot({ path: path.join(artifactDir, 'exported-document.png'), fullPage: true })
await viewer.close()

// Markdown + embedded Base64.
await dialog.locator('[data-testid="format-markdown"]').click()
assert.equal(await dialog.locator('[data-testid="format-markdown"]').getAttribute('aria-checked'), 'true')
await dialog.locator('[data-testid="image-mode-embed"]').click()
assert.equal((await dialog.locator('[data-testid="export-filename"]').innerText()).trim(), 'imported-note.md')
assert.ok((await dialog.locator('[data-testid="confirm-export"]').innerText()).includes('导出 MD 文件'))
const mdEmbedDownload = await downloadFromDialog('imported-note.md')
const mdEmbedPath = path.join(artifactDir, 'imported-note-embed.md')
await mdEmbedDownload.saveAs(mdEmbedPath)
const mdEmbed = await readFile(mdEmbedPath, 'utf8')
assert.ok(mdEmbed.includes('## 导入内容'))
assert.ok(mdEmbed.includes('支持 **原始 Markdown** 导入'))
assert.ok(mdEmbed.includes(`![pixel](${inlinePng})`))
assert.ok(!mdEmbed.includes('](images/img-'))
assert.ok(!mdEmbed.startsWith('---'))
assert.ok(!mdEmbed.includes('<script'))
await page.locator('.toast-success').filter({ hasText: 'imported-note.md 已导出，本地图片已用 Base64 内嵌' }).waitFor()

// Markdown without images.
await dialog.locator('[data-testid="image-mode-none"]').click()
const mdNoneDownload = await downloadFromDialog('imported-note.md')
const mdNonePath = path.join(artifactDir, 'imported-note-no-images.md')
await mdNoneDownload.saveAs(mdNonePath)
const mdNoImages = await readFile(mdNonePath, 'utf8')
assert.ok(!mdNoImages.includes('!['))
assert.ok(!mdNoImages.includes('pixel'))
assert.ok(!mdNoImages.includes('data:image'))
assert.ok(!mdNoImages.includes('images/img-'))
assert.ok(mdNoImages.includes('## 导入内容'))
assert.ok(mdNoImages.includes('- 第一项'))

// Markdown archive: .md plus images/ directory preserving relative references.
await dialog.locator('[data-testid="image-mode-zip"]').click()
assert.equal((await dialog.locator('[data-testid="export-filename"]').innerText()).trim(), 'imported-note.zip')
const mdZipDownload = await downloadFromDialog('imported-note.zip')
const mdZipPath = path.join(artifactDir, 'imported-note-md-package.zip')
await mdZipDownload.saveAs(mdZipPath)
const mdZipFiles = unzipSync(new Uint8Array(await readFile(mdZipPath)))
const mdImageEntry = Object.keys(mdZipFiles).find((name) => name.startsWith('images/img-'))
assert.ok(mdImageEntry, 'Expected an image under images/ in Markdown archive')
assert.deepEqual(Object.keys(mdZipFiles).sort(), ['imported-note.md', mdImageEntry].sort())
const mdZipped = strFromU8(mdZipFiles['imported-note.md'])
assert.ok(mdZipped.includes(`![pixel](${mdImageEntry})`))
assert.deepEqual([...mdZipFiles[mdImageEntry]], [...PNG_PIXEL])
assert.ok(!mdZipped.includes('data:image/png;base64'))
assert.ok(!mdZipped.includes('images/pixel.png'))

// PDF: generated locally from the clean standalone layout; A4 pages download.
// Add enough paragraphs to span multiple PDF pages before reopening the dialog.
await page.locator('[data-testid="close-publish"]').click()
await page.locator('.cm-content').click()
await page.keyboard.press('Control+End')
const pdfParagraphs = Array.from(
  { length: 90 },
  (_, index) => `\n\nPDF 段落 ${index + 1}：验证白底 A4 自动分页、中文排版以及图片随文档一起写入 PDF。`,
).join('')
await page.keyboard.insertText(pdfParagraphs)
await previewFrame().locator('p').filter({ hasText: 'PDF 段落 90' }).waitFor()
await waitSaved(page)
await page.locator('[data-testid="open-publish"]').click()
await dialog.waitFor()
await dialog.locator('[data-testid="format-pdf"]').click()
assert.equal(await dialog.locator('[data-testid="format-pdf"]').getAttribute('aria-checked'), 'true')
assert.equal(await dialog.locator('[data-testid="image-mode-none"]').count(), 0)
assert.equal(await dialog.locator('[data-testid="image-mode-embed"]').count(), 0)
assert.equal((await dialog.locator('[data-testid="export-filename"]').innerText()).trim(), 'imported-note.pdf')
assert.ok((await dialog.locator('[data-testid="confirm-export"]').innerText()).includes('导出 PDF 文件'))
const pdfDownload = await downloadFromDialog('imported-note.pdf', 30000)
const pdfPath = path.join(artifactDir, 'imported-note.pdf')
await pdfDownload.saveAs(pdfPath)
const pdfBytes = await readFile(pdfPath)
assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-')
assert.ok(pdfBytes.length > 5000, `PDF is unexpectedly small: ${pdfBytes.length}`)
const pdfText = pdfBytes.toString('latin1')
const pdfPageCount = (pdfText.match(/\/Type\s*\/Page\b/g) || []).length
assert.ok(pdfPageCount >= 2, `Expected a multi-page PDF, got ${pdfPageCount} pages`)
assert.ok(pdfText.includes('/Image'))
await page.screenshot({ path: path.join(artifactDir, 'desktop-export-pdf.png') })
await page.locator('[data-testid="close-publish"]').click()

// Missing local images: no-image/PDF remain possible; Base64/ZIP require the image.
await page.locator('.cm-content').click()
await page.keyboard.press('Control+End')
await page.keyboard.insertText('\n\n![不存在的图](images/absent.png)\n')
await previewFrame().locator('.missing-image').waitFor()
assert.ok((await previewFrame().locator('.missing-image').innerText()).includes('absent.png'))
await page.locator('[data-testid="open-publish"]').click()
await dialog.waitFor()
const warning = dialog.locator('.notice-warning')
await warning.waitFor()
assert.ok((await warning.innerText()).includes('absent.png'))
assert.equal(await dialog.locator('[data-testid="format-html"]').getAttribute('aria-checked'), 'true')
assert.equal(await dialog.locator('[data-testid="image-mode-embed"]').getAttribute('aria-checked'), 'true')
assert.equal(await dialog.locator('[data-testid="confirm-export"]').isDisabled(), true)
await dialog.locator('[data-testid="image-mode-none"]').click()
assert.equal(await dialog.locator('[data-testid="confirm-export"]').isEnabled(), true)
await dialog.locator('[data-testid="format-pdf"]').click()
assert.equal(await dialog.locator('[data-testid="confirm-export"]').isEnabled(), true)
await dialog.locator('[data-testid="format-markdown"]').click()
await dialog.locator('[data-testid="image-mode-zip"]').click()
assert.equal(await dialog.locator('[data-testid="confirm-export"]').isDisabled(), true)
await page.screenshot({ path: path.join(artifactDir, 'desktop-export-dialog.png') })
await page.locator('[data-testid="close-publish"]').click()

// Toolbox integration: searchable entry opens the independent editor and only returns to toolbox.
const directory = await context.newPage()
watch(directory, 'directory integration')
await directory.goto(`${baseOrigin}/tools/index.html`, { waitUntil: 'networkidle' })
const writerCard = directory.locator('a.tool-card[href="markdown/index.html"]')
assert.equal(await writerCard.count(), 1)
assert.ok(await writerCard.isVisible())
assert.ok((await writerCard.innerText()).includes('Markdown 写作台'))
assert.ok(!(await writerCard.innerText()).includes('博客'))
assert.ok((await writerCard.locator('.tag').innerText()) === 'Vue')
await directory.locator('.cat-btn[data-cat="vue"]').click()
await directory.locator('#search-input').fill('Markdown')
assert.ok(await writerCard.isVisible())
assert.equal(await directory.locator('a.tool-card[href="pomodoro/index.html"]').isVisible(), false)
await directory.locator('.cat-btn[data-cat="vue"]').click()
await directory.locator('#search-input').fill('')
await Promise.all([
  directory.waitForURL('**/tools/markdown/index.html'),
  writerCard.click(),
])
await directory.locator('[data-testid="markdown-editor"] .cm-content').waitFor()
assert.equal(await directory.locator('a.brand').getAttribute('href'), '../index.html')
assert.equal(await directory.locator('.nav-links').count(), 0)
assert.equal(await directory.locator('a[href*="blog"]').count(), 0)
assert.equal(await directory.locator('a[href="../../index.html"]').count(), 0)
assert.equal(await directory.locator('[data-testid="writer-title"]').getAttribute('title'), null)
await Promise.all([
  directory.waitForURL('**/tools/index.html'),
  directory.locator('a.brand').click(),
])
await directory.close()

// Existing browser data: untouched samples are removed while the user's draft stays.
const migrationContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' })
const migrationPage = await migrationContext.newPage()
watch(migrationPage, 'sample migration')
await migrationPage.goto(`${baseOrigin}/tools/index.html`, { waitUntil: 'domcontentloaded' })
const seededDocs = [
  {
    id: 'sample-first-release',
    title: '开始使用 Markdown 写作台',
    slug: 'markdown-writing-guide',
    date: '2026-12-27',
    category: '工具',
    excerpt: '旧示例。',
    markdown: '> 这是一篇示例草稿，用来展示写作台的排版效果。可以直接修改。\n\n左侧写 Markdown，右侧会套用你博客的**真实文章模板**实时预览。',
    assets: [],
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'sample-current-release',
    title: '开始使用 Markdown 写作台',
    slug: 'markdown-writing-guide',
    date: '2026-12-27',
    category: '工具',
    excerpt: '白底示例。',
    markdown: '> 这是一篇示例草稿，用来展示写作台的排版效果。可以直接修改。\n\n默认采用**简洁的纯白样式**，不会加载博客主题或背景。',
    assets: [],
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z',
  },
  {
    id: 'user-real-draft',
    title: '我的真实草稿',
    slug: 'legacy-user-slug',
    date: '2020-01-01',
    category: '旧分类',
    excerpt: '旧摘要不应显示。',
    markdown: '## 我的正文\n\n这段内容必须保留。',
    assets: [],
    createdAt: '2026-12-27T08:00:00.000Z',
    updatedAt: '2026-12-27T10:00:00.000Z',
  },
]
await migrationPage.evaluate(async (docs) => {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('moyouqian-markdown-writer', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('assets')) {
        const assets = db.createObjectStore('assets', { keyPath: 'id' })
        assets.createIndex('docId', 'docId', { unique: false })
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const transaction = db.transaction('docs', 'readwrite')
      for (const doc of docs) transaction.objectStore('docs').put(doc)
      transaction.oncomplete = () => { db.close(); resolve() }
      transaction.onerror = () => reject(transaction.error)
    }
  })
  localStorage.setItem('moyouqian-md-active-doc', 'sample-current-release')
}, seededDocs)
await migrationPage.goto(baseUrl, { waitUntil: 'networkidle' })
await migrationPage.locator('[data-testid="markdown-editor"] .cm-content').waitFor()
await migrationPage.waitForFunction(() => document.querySelector('[data-testid="doc-title"]')?.value === '我的真实草稿')
assert.equal(await migrationPage.locator('.draft-count').textContent(), '1')
assert.ok((await migrationPage.locator('.draft-item.active .draft-title').innerText()).includes('我的真实草稿'))
await migrationPage.frameLocator(frameElement).locator('h2').filter({ hasText: '我的正文' }).waitFor()
assert.equal(await migrationPage.frameLocator(frameElement).locator('.plain-content p').innerText(), '这段内容必须保留。')
const migrationUi = await migrationPage.locator('body').innerText()
for (const removed of ['旧分类', '旧摘要不应显示', '2020-01-01', 'legacy-user-slug']) {
  assert.ok(!migrationUi.includes(removed), `Legacy metadata should not be rendered: ${removed}`)
}
const storedIds = await migrationPage.evaluate(async () => {
  return await new Promise((resolve, reject) => {
    const request = indexedDB.open('moyouqian-markdown-writer')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const getAll = db.transaction('docs').objectStore('docs').getAll()
      getAll.onerror = () => reject(getAll.error)
      getAll.onsuccess = () => { db.close(); resolve(getAll.result.map((doc) => doc.id)) }
    }
  })
})
assert.deepEqual(storedIds, ['user-real-draft'])
await migrationContext.close()

// Mobile layout: default light/white even on a dark OS preference, drawer, tabs and export dialog.
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: 'zh-CN',
  colorScheme: 'dark',
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
})
const mobile = await mobileContext.newPage()
watch(mobile, 'mobile')
await mobile.goto(baseUrl, { waitUntil: 'networkidle' })
await mobile.locator('[data-testid="markdown-editor"] .cm-content').waitFor()
assert.equal(await mobile.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light')
assert.equal(await mobile.locator('[data-testid="doc-title"]').inputValue(), '未命名文章')
assert.equal(await mobile.locator('.editor-pane').isVisible(), true)
assert.equal(await mobile.locator('.preview-pane').isVisible(), false)
await assertNoOverflow(mobile, 'mobile editor')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-editor.png'), fullPage: true })

await mobile.locator('[data-testid="open-sidebar"]').click()
await mobile.locator('.draft-sidebar.open').waitFor()
assert.ok(await mobile.locator('.draft-sidebar').isVisible())
await assertNoOverflow(mobile, 'mobile drawer')
await mobile.locator('[data-testid="new-doc"]').click()
await mobile.waitForFunction(() => document.querySelector('.draft-count')?.textContent.trim() === '2')
assert.equal(await mobile.locator('.draft-sidebar').getAttribute('class'), 'draft-sidebar')
await mobile.locator('[data-testid="doc-title"]').fill('Mobile Note')
assert.equal(await mobile.locator('.slug-generate').count(), 0)
await mobile.locator('.cm-content').click()
await mobile.keyboard.insertText('## 手机端写作\n\n在实时预览标签中查看纯白 Markdown 效果。\n\n- 列表一\n- 列表二')
await waitSaved(mobile)
await assertNoOverflow(mobile, 'mobile editing')
await mobile.locator('[data-mode="preview"]').click()
assert.equal(await mobile.locator('.preview-pane').isVisible(), true)
assert.equal(await mobile.locator('.editor-pane').isVisible(), false)
const mobilePreview = mobile.frameLocator(frameElement)
await mobilePreview.locator('h1.plain-title').filter({ hasText: 'Mobile Note' }).waitFor()
await mobilePreview.locator('h2').filter({ hasText: '手机端写作' }).waitFor()
assert.equal(await mobilePreview.locator('.article-card').count(), 0)
const mobilePreviewFrame = mobile.frames().find((candidate) => candidate !== mobile.mainFrame())
assert.equal(await mobilePreviewFrame.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)')
await assertNoOverflow(mobile, 'mobile preview')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-preview.png'), fullPage: true })
await mobile.locator('[data-testid="open-publish"]').click()
const mobileDialog = mobile.locator('[data-testid="publish-dialog"]')
await mobileDialog.waitFor()
assert.ok((await mobileDialog.innerText()).includes('导出文档'))
assert.ok((await mobileDialog.innerText()).includes('mobile-note.html'))
await mobile.waitForTimeout(350)
const box = await mobileDialog.boundingBox()
assert.ok(box.x >= 0 && box.x + box.width <= 390.5 && box.height <= 844)
await assertNoOverflow(mobile, 'mobile export dialog')
assert.equal(await mobileDialog.evaluate((element) => getComputedStyle(element.parentElement).opacity), '1')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-publish.png') })
await mobile.locator('[data-testid="close-publish"]').click()
await mobileContext.close()

await context.close()
await browser.close()
if (staticServer) await new Promise((resolve) => staticServer.close(resolve))
assert.deepEqual(errors, [], `Browser errors were reported:\n${errors.join('\n')}`)
console.log(`E2E passed. Artifacts: ${artifactDir}`)
