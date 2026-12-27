import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import {
  buildBlogPreviewHtml,
  buildExportHtml,
  buildPreviewHtml,
  buildPublishZip,
} from '../src/core/export.js'
import { createDocument } from '../src/core/article.js'

function sampleDoc(overrides = {}) {
  return createDocument({
    title: '测试 <文章> & "引号"',
    slug: 'export-check',
    date: '2026-12-27',
    category: '技术',
    excerpt: '摘要 <script>alert(1)</script>',
    markdown: '## 小标题\n\n正文 **重点**。\n\n```js\nconst a = 1\n```\n',
    ...overrides,
  })
}

describe('independent static document export', () => {
  it('produces a clean white standalone document with no blog integration', () => {
    const { html } = buildExportHtml(sampleDoc())
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('<html lang="zh-CN">')
    expect(html).toContain('<title>测试 &lt;文章&gt; &amp; &quot;引号&quot;</title>')
    expect(html).toContain('<h1 class="plain-title">测试 &lt;文章&gt; &amp; &quot;引号&quot;</h1>')
    expect(html).toContain('<div class="plain-meta">2026-12-27 &middot; 技术</div>')
    expect(html).toContain('<meta name="description" content="摘要 &lt;script&gt;alert(1)&lt;/script&gt;">')
    expect(html).toContain('<body class="export-mode">')
    expect(html).toContain('<article class="plain-content markdown-body">')
    expect(html).toContain('--doc-bg: #ffffff')
    expect(html).toContain('background: var(--doc-bg)')
    expect(html).toContain('<h2>小标题</h2>')
    expect(html).toContain('class="hljs language-js"')
    expect(html).toContain('.hljs-keyword')
    expect(html).toContain('color: var(--doc-hl-keyword)')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<link ')
    expect(html).not.toContain('我的博客')
    expect(html).not.toContain('博客')
    expect(html).not.toContain('背景.jpg')
    expect(html).not.toContain('article-card')
    expect(html).not.toContain('返回首页')
    expect(html).not.toContain('blog/')
    expect(html).not.toContain('preview-bg')
  })

  it('previews as plain white Markdown by default and follows an explicit dark theme', () => {
    const doc = sampleDoc()
    const light = buildPreviewHtml(doc)
    expect(light.html).toContain('<html lang="zh-CN">')
    expect(light.html).toContain('<body class="preview-mode">')
    expect(light.html).toContain('<meta name="color-scheme" content="light">')
    expect(light.html).toContain('--doc-bg: #ffffff')
    expect(light.html).toContain('<h1 class="plain-title">测试 &lt;文章&gt; &amp; &quot;引号&quot;</h1>')
    expect(light.html).toContain('<h2>小标题</h2>')
    expect(light.html).toContain('class="hljs language-js"')
    expect(light.html).toContain('<html lang="zh-CN">')
    expect(light.html).not.toContain('<html lang="zh-CN" data-doc-theme')
    expect(light.html).not.toContain('article-card')
    expect(light.html).not.toContain('背景.jpg')
    expect(light.html).not.toContain('preview-bg')
    expect(light.html).not.toContain('href="#preview"')
    expect(light.html).not.toContain('<script')
    expect(light.html).not.toContain('sourceMappingURL')

    const dark = buildPreviewHtml(doc, { theme: 'dark' })
    expect(dark.html).toContain('<html lang="zh-CN" data-doc-theme="dark">')
    expect(dark.html).toContain('<meta name="color-scheme" content="dark">')
    expect(dark.html).toContain('--doc-bg: #141518')
    expect(dark.html).not.toContain('article-card')
  })

  it('keeps the blog-linked preview strictly as an opt-in easter egg style', () => {
    const doc = sampleDoc()
    const { html } = buildBlogPreviewHtml(doc, { background: 'http://127.0.0.1/preview-bg.jpg' })
    expect(html).toContain('class="preview-mode"')
    expect(html).toContain("url('http://127.0.0.1/preview-bg.jpg')")
    expect(html).toContain('class="article-card"')
    expect(html).toContain('href="#preview"')
    expect(html).toContain('返回首页')
    expect(html).not.toContain('plain-page')
  })

  it('places images beside the HTML in an independent package', () => {
    const doc = sampleDoc({
      markdown: '![截图](images/img-one.png)\n\n![第二张](images/img-two.png)',
      assets: [
        { id: 'asset-one', name: 'img-one.png', type: 'image/png', size: 3 },
        { id: 'asset-two', name: 'img-two.png', type: 'image/png', size: 3 },
        { id: 'asset-three', name: 'unused.png', type: 'image/png', size: 3 },
      ],
    })
    const { html, usedAssets } = buildExportHtml(doc)
    expect(html).toContain('src="./export-check.assets/img-one.png"')
    expect(html).toContain('src="./export-check.assets/img-two.png"')
    expect(html).not.toContain('assets/posts')
    expect(usedAssets).toEqual(['img-one.png', 'img-two.png'])

    const zipped = buildPublishZip(doc, new Map([
      ['img-one.png', new Uint8Array([1, 2, 3])],
      ['img-two.png', new Uint8Array([4, 5, 6])],
      ['unused.png', new Uint8Array([7, 8, 9])],
    ]))
    const files = unzipSync(zipped.bytes)
    expect(Object.keys(files).sort()).toEqual([
      'export-check.assets/img-one.png',
      'export-check.assets/img-two.png',
      'export-check.html',
    ])
    expect(strFromU8(files['export-check.html'])).toContain('./export-check.assets/img-one.png')
    expect(zipped.missingImages).toEqual([])
    expect(zipped.filename).toBe('export-check.zip')
  })

  it('reports missing local images in the independent package', () => {
    const doc = sampleDoc({ markdown: '![missing](images/absent.png)', assets: [] })
    const zipped = buildPublishZip(doc, new Map())
    expect(zipped.missingImages).toEqual(['absent.png'])
    expect(Object.keys(unzipSync(zipped.bytes))).toEqual(['export-check.html'])
  })
})
