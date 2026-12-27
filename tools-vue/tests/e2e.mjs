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
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(baseUrl).origin })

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
assert.equal(await page.title(), 'Markdown 写作台 - 工具箱')
assert.equal(await page.locator('h1').first().textContent(), 'Markdown 写作台')
assert.equal(await page.locator('.draft-count').textContent(), '1')
await previewFrame().locator('h1.article-title').waitFor()
assert.equal(await previewFrame().locator('h1.article-title').textContent(), '开始使用 Markdown 写作台')
assert.equal(await previewFrame().locator('table').count(), 1)
assert.ok(await previewFrame().locator('.hljs-keyword').count() > 0)
await assertNoOverflow(page, 'desktop initial')
await page.screenshot({ path: path.join(artifactDir, 'desktop-starter.png'), fullPage: true })

// Edit metadata and Markdown, including unsafe raw HTML that must be sanitized.
await page.locator('[data-testid="meta-title"]').fill('浏览器验证文章')
await page.locator('[data-testid="meta-slug"]').fill('browser-check')
await page.locator('[data-testid="meta-date"]').fill('2026-12-27')
await page.locator('[data-testid="meta-category"]').fill('技术')
await page.locator('[data-testid="meta-excerpt"]').fill('验证实时预览、草稿保存和独立文章导出。')

const desktopMarkdown = [
  '# 浏览器验证文章',
  '',
  '这是一段用于验证 **实时预览** 与独立导出的正文，包含 *斜体*、`inline` 和 ~~旧内容~~。',
  '',
  '## 功能清单',
  '',
  '- [x] 本地草稿',
  '- [ ] 待发布',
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
await page.keyboard.press('Control+A')
await page.keyboard.insertText(desktopMarkdown)
await previewFrame().locator('h1.article-title').filter({ hasText: '浏览器验证文章' }).waitFor()
assert.equal(await previewFrame().locator('h1.article-title').textContent(), '浏览器验证文章')
assert.equal(await previewFrame().locator('h2').first().textContent(), '浏览器验证文章')
assert.equal(await previewFrame().locator('table').count(), 1)
assert.equal(await previewFrame().locator('.task-list-item').count(), 2)
assert.ok(await previewFrame().locator('pre code.hljs.language-js .hljs-keyword').count() > 0)
assert.equal(await previewFrame().locator('s').textContent(), '旧内容')
const frame = page.frames().find((candidate) => candidate !== page.mainFrame())
assert.equal(await frame.locator('script').count(), 0)
assert.equal(await frame.locator('[onerror]').count(), 0)
assert.equal(await frame.locator('a[href^="javascript"]').count(), 0)
assert.equal(await page.evaluate(() => window.__writerXss), undefined)
assert.ok((await page.locator('.composer-stats').innerText()).includes('字'))
await assertNoOverflow(page, 'desktop content')
await waitSaved(page)

// Theme toggle and persistence across reload.
const initialTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
await page.locator('[data-testid="theme-toggle"]').click()
const nextTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
assert.notEqual(nextTheme, initialTheme)
assert.equal(await page.evaluate(() => localStorage.getItem('theme')), nextTheme)
await page.screenshot({ path: path.join(artifactDir, 'desktop-dark.png'), fullPage: true })
await page.locator('[data-testid="theme-toggle"]').click()
assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), initialTheme)

await page.reload({ waitUntil: 'networkidle' })
await page.locator('[data-testid="markdown-editor"] .cm-content').waitFor()
assert.equal(await page.locator('[data-testid="meta-title"]').inputValue(), '浏览器验证文章')
await page.waitForFunction(
  () => document.querySelector('.cm-content')?.innerText.includes('浏览器验证文章'),
)
await previewFrame().locator('h1.article-title').filter({ hasText: '浏览器验证文章' }).waitFor()
assert.equal(await page.locator('.draft-count').textContent(), '1')
assert.equal(await page.evaluate(() => window.__writerXss), undefined)

// Create another draft, generate its slug, and exercise toolbar formatting.
await page.locator('[data-testid="new-doc"]').click()
await page.waitForFunction(() => document.querySelector('[data-testid="meta-title"]')?.value === '未命名文章')
assert.equal(await page.locator('.draft-count').textContent(), '2')
await page.locator('[data-testid="meta-title"]').fill('Second Post')
await page.locator('.slug-generate').click()
assert.equal(await page.locator('[data-testid="meta-slug"]').inputValue(), 'second-post')
await page.locator('[data-testid="meta-category"]').fill('学习')
await page.locator('[data-testid="meta-excerpt"]').fill('另一篇用于验证工具栏的草稿。')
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

// Import a Markdown file with front matter.
const importedSource = [
  '---',
  'title: 导入的笔记',
  'slug: imported-note',
  "date: '2026-12-26'",
  'category: 学习',
  'excerpt: 从本地文件导入。',
  '---',
  '',
  '## 导入内容',
  '',
  '这段来自 .md 文件，支持 **YAML 文章信息**。',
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
await page.waitForFunction(() => document.querySelector('[data-testid="meta-title"]')?.value === '导入的笔记')
assert.equal(await page.locator('[data-testid="meta-slug"]').inputValue(), 'imported-note')
assert.equal(await page.locator('[data-testid="meta-date"]').inputValue(), '2026-12-26')
assert.equal(await page.locator('[data-testid="meta-category"]').inputValue(), '学习')
assert.equal(await page.locator('.draft-count').textContent(), '3')
await previewFrame().locator('h2').filter({ hasText: '导入内容' }).waitFor()
assert.equal(await previewFrame().locator('li').count(), 2)
await waitSaved(page)

// Download the source Markdown.
const [markdownDownload] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-testid="download-md"]').click(),
])
assert.equal(markdownDownload.suggestedFilename(), 'imported-note.md')
const markdownPath = path.join(artifactDir, 'imported-note.md')
await markdownDownload.saveAs(markdownPath)
const downloadedMarkdown = await readFile(markdownPath, 'utf8')
assert.match(downloadedMarkdown, /^---\ntitle: 导入的笔记/)
assert.match(downloadedMarkdown, /slug: imported-note/)
assert.match(downloadedMarkdown, /支持 \*\*YAML 文章信息\*\*/)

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
const previewImage = previewFrame().locator('img[src^="blob:"]')
await previewImage.waitFor()
await page.waitForFunction(() => {
  const frameElement = document.querySelector('[data-testid="article-preview"]')
  const image = frameElement?.contentDocument?.querySelector('img[src^="blob:"]')
  return Boolean(image && image.complete && image.naturalWidth > 0)
})
await waitSaved(page)

// Publish dialog: copy homepage card, download HTML and ZIP, then render the real export.
await page.locator('[data-testid="open-publish"]').click()
const dialog = page.locator('[data-testid="publish-dialog"]')
await dialog.waitFor()
assert.ok(await dialog.locator('.notice-ready').isVisible())
const displayedSnippet = await page.locator('[data-testid="card-snippet"]').innerText()
assert.ok(displayedSnippet.includes('<a class="post-link" href="articles/imported-note.html">'))
assert.ok(displayedSnippet.includes('<h2 class="post-title">导入的笔记</h2>'))
assert.ok(displayedSnippet.includes('2026-12-26 &middot; 学习'))
assert.ok(displayedSnippet.includes('从本地文件导入。'))
await page.locator('[data-testid="copy-snippet"]').click()
await page.locator('.toast-success').filter({ hasText: '卡片片段已复制' }).waitFor()
const clipboardText = await page.evaluate(() => navigator.clipboard.readText())
assert.equal(clipboardText.replace(/\r\n/g, '\n'), displayedSnippet.replace(/\r\n/g, '\n'))

const [htmlDownload] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-testid="download-html"]').click(),
])
assert.equal(htmlDownload.suggestedFilename(), 'imported-note.html')
const htmlPath = path.join(artifactDir, 'imported-note.html')
await htmlDownload.saveAs(htmlPath)
const exportedHtml = await readFile(htmlPath, 'utf8')
assert.ok(exportedHtml.startsWith('<!DOCTYPE html>'))
assert.ok(exportedHtml.includes('<title>导入的笔记 - 我的博客</title>'))
assert.ok(exportedHtml.includes('<h2>导入内容</h2>'))
assert.ok(exportedHtml.includes('<strong>YAML 文章信息</strong>'))
assert.ok(exportedHtml.includes('src="../assets/posts/imported-note/img-'))
assert.ok(exportedHtml.includes("url('../背景.jpg')"))
assert.ok(exportedHtml.includes('href="../index.html"'))
assert.ok(!exportedHtml.includes('<script'))
assert.ok(!exportedHtml.includes('onerror'))
assert.ok(!exportedHtml.includes('javascript:'))
assert.ok(exportedHtml.includes('.article-card'))
assert.ok(exportedHtml.includes('.task-list-item-checkbox'))

const [zipDownload] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-testid="download-zip"]').click(),
])
assert.equal(zipDownload.suggestedFilename(), 'imported-note.zip')
const zipPath = path.join(artifactDir, 'imported-note.zip')
await zipDownload.saveAs(zipPath)
const zipFiles = unzipSync(new Uint8Array(await readFile(zipPath)))
const imageEntry = Object.keys(zipFiles).find((name) => name.startsWith('assets/posts/imported-note/img-'))
assert.ok(imageEntry, 'Expected an image under assets/posts/imported-note/')
assert.deepEqual(Object.keys(zipFiles).sort(), ['articles/imported-note.html', imageEntry].sort())
const zippedHtml = strFromU8(zipFiles['articles/imported-note.html'])
assert.equal(zippedHtml, exportedHtml)
assert.ok(zippedHtml.includes(`src="../${imageEntry}"`))
assert.deepEqual([...zipFiles[imageEntry]], [...PNG_PIXEL])

const viewer = await context.newPage()
watch(viewer, 'exported article')
await viewer.route('https://exported.test/**', async (route) => {
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname)
  if (pathname === '/articles/imported-note.html') {
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: zippedHtml })
  } else if (pathname === '/背景.jpg') {
    const background = await readFile(path.join(repoRoot, 'blog', '背景.jpg'))
    await route.fulfill({ status: 200, contentType: 'image/jpeg', body: background })
  } else if (`/${imageEntry}` === pathname) {
    await route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(zipFiles[imageEntry]) })
  } else {
    await route.fulfill({ status: 404, body: 'not found' })
  }
})
await viewer.goto('https://exported.test/articles/imported-note.html', { waitUntil: 'networkidle' })
assert.equal(await viewer.locator('h1.article-title').textContent(), '导入的笔记')
assert.equal(await viewer.locator('.article-meta').textContent(), '2026-12-26 · 学习')
assert.equal(await viewer.locator('.article-content img').count(), 1)
assert.equal(await viewer.locator('.article-content img').evaluate((image) => image.complete && image.naturalWidth > 0), true)
assert.equal(await viewer.locator('script').count(), 0)
await viewer.screenshot({ path: path.join(artifactDir, 'exported-article.png'), fullPage: true })
await viewer.close()

// Missing local images must be explained and block only the ZIP download.
await page.locator('[data-testid="close-publish"]').click()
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
assert.equal(await dialog.locator('[data-testid="download-zip"]').isDisabled(), true)
assert.equal(await dialog.locator('[data-testid="download-html"]').isEnabled(), true)
await page.locator('[data-testid="close-publish"]').click()

// Toolbox integration: the new entry is searchable, actually links to the app,
// and the app's nested navigation points back to the right repository pages.
const directory = await context.newPage()
watch(directory, 'directory integration')
await directory.goto(`${baseOrigin}/tools/index.html`, { waitUntil: 'networkidle' })
const writerCard = directory.locator('a.tool-card[href="markdown/index.html"]')
assert.equal(await writerCard.count(), 1)
assert.ok(await writerCard.isVisible())
assert.ok((await writerCard.innerText()).includes('Markdown 写作台'))
assert.ok((await writerCard.locator('.tag').innerText()) === 'Vue')
assert.equal(await directory.locator('.tool-card.disabled', { hasText: 'Vue 工具集' }).count(), 0)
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
assert.equal(await directory.locator('a.brand').getAttribute('href'), '../../index.html')
assert.equal(await directory.locator('.nav-links a').nth(0).getAttribute('href'), '../../index.html')
assert.equal(await directory.locator('.nav-links a').nth(1).getAttribute('href'), '../../blog/index.html')
await Promise.all([
  directory.waitForURL('**/tools/index.html'),
  directory.locator('.nav-links a[href="../index.html"]').click(),
])
await directory.close()

// Mobile layout: drawer, draft creation, edit/preview tabs and publish dialog.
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
assert.equal(await mobile.locator('.editor-pane').isVisible(), true)
assert.equal(await mobile.locator('.preview-pane').isVisible(), false)
await assertNoOverflow(mobile, 'mobile editor')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-editor.png'), fullPage: true })

await mobile.locator('[data-testid="open-sidebar"]').click()
await mobile.locator('.draft-sidebar.open').waitFor()
assert.ok(await mobile.locator('.draft-sidebar').isVisible())
await assertNoOverflow(mobile, 'mobile drawer')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-drafts.png') })
await mobile.locator('[data-testid="new-doc"]').click()
await mobile.waitForFunction(() => document.querySelector('[data-testid="meta-title"]')?.value === '未命名文章')
assert.equal(await mobile.locator('.draft-sidebar').getAttribute('class'), 'draft-sidebar')
await mobile.locator('[data-testid="meta-title"]').fill('Mobile Note')
await mobile.locator('.slug-generate').click()
await mobile.locator('.cm-content').click()
await mobile.keyboard.insertText('## 手机端写作\n\n在窄屏下编辑，在预览标签中查看博客效果。\n\n- 列表一\n- 列表二')
await waitSaved(mobile)
await assertNoOverflow(mobile, 'mobile editing')
await mobile.locator('[data-mode="preview"]').click()
assert.equal(await mobile.locator('.preview-pane').isVisible(), true)
assert.equal(await mobile.locator('.editor-pane').isVisible(), false)
await previewFrameOn(mobile).locator('h2').filter({ hasText: '手机端写作' }).waitFor()
await assertNoOverflow(mobile, 'mobile preview')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-preview.png'), fullPage: true })
await mobile.locator('[data-testid="open-publish"]').click()
const mobileDialog = mobile.locator('[data-testid="publish-dialog"]')
await mobileDialog.waitFor()
const box = await mobileDialog.boundingBox()
assert.ok(box.x >= 0 && box.x + box.width <= 390.5 && box.height <= 844)
await assertNoOverflow(mobile, 'mobile publish dialog')
await mobile.waitForTimeout(350)
assert.equal(await mobileDialog.evaluate((element) => getComputedStyle(element.parentElement).opacity), '1')
await mobile.screenshot({ path: path.join(artifactDir, 'mobile-publish.png') })
await mobile.locator('[data-testid="close-publish"]').click()
await mobileContext.close()

await context.close()
await browser.close()
if (staticServer) await new Promise((resolve) => staticServer.close(resolve))
assert.deepEqual(errors, [], `Browser errors were reported:\n${errors.join('\n')}`)
console.log(`E2E passed. Artifacts: ${artifactDir}`)

function previewFrameOn(target) {
  return target.frameLocator('[data-testid="article-preview"]')
}
