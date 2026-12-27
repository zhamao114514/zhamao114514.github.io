import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { buildExportHtml, buildPreviewHtml, buildPublishZip } from '../src/core/export.js'
import { createDocument } from '../src/core/article.js'

function sampleDoc(overrides = {}) {
  return createDocument({
    title: 'Export <Guide> & "Notes"',
    markdown: '## 小标题\n\n正文 **重点**。\n\n```js\nconst a = 1\n```\n',
    ...overrides,
  })
}

describe('lightweight standalone document export', () => {
  it('exports a plain white standalone document with only title and content', () => {
    const { html, baseName } = buildExportHtml(sampleDoc())
    expect(baseName).toBe('export-guide-notes')
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('<html lang="zh-CN">')
    expect(html).toContain('<title>Export &lt;Guide&gt; &amp; &quot;Notes&quot;</title>')
    expect(html).toContain('<h1 class="plain-title">Export &lt;Guide&gt; &amp; &quot;Notes&quot;</h1>')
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
    expect(html).not.toContain('plain-meta')
    expect(html).not.toContain('meta name="description"')
    expect(html).not.toContain('background.jpg')
    expect(html).not.toContain('article-card')
    expect(html).not.toContain('返回首页')
    expect(html).not.toContain('博客')
    expect(html).not.toContain('markdown-writing-guide')
  })

  it('previews as plain white Markdown by default and follows an explicit dark theme', () => {
    const doc = sampleDoc()
    const light = buildPreviewHtml(doc)
    expect(light.html).toContain('<html lang="zh-CN">')
    expect(light.html).toContain('<body class="preview-mode">')
    expect(light.html).toContain('<meta name="color-scheme" content="light">')
    expect(light.html).toContain('--doc-bg: #ffffff')
    expect(light.html).toContain('<h1 class="plain-title">Export &lt;Guide&gt; &amp; &quot;Notes&quot;</h1>')
    expect(light.html).toMatch(/<h2[^>]*>小标题<\/h2>/)
    expect(light.html).toContain('class="hljs language-js"')
    expect(light.html).toContain('<html lang="zh-CN">')
    expect(light.html).not.toContain('<html lang="zh-CN" data-doc-theme')
    expect(light.html).not.toContain('plain-meta')
    expect(light.html).not.toContain('article-card')
    expect(light.html).not.toContain('<script')
    expect(light.html).not.toContain('sourceMappingURL')

    const dark = buildPreviewHtml(doc, { theme: 'dark' })
    expect(dark.html).toContain('<html lang="zh-CN" data-doc-theme="dark">')
    expect(dark.html).toContain('<meta name="color-scheme" content="dark">')
    expect(dark.html).toContain('--doc-bg: #141518')
  })

  it('places images beside the HTML using the friendly document name', () => {
    const doc = sampleDoc({
      title: '我的 导出：测试',
      markdown: '![截图](images/img-one.png)\n\n![第二张](images/img-two.png)',
      assets: [
        { id: 'asset-one', name: 'img-one.png', type: 'image/png', size: 3 },
        { id: 'asset-two', name: 'img-two.png', type: 'image/png', size: 3 },
        { id: 'asset-three', name: 'unused.png', type: 'image/png', size: 3 },
      ],
    })
    const { html, usedAssets, baseName } = buildExportHtml(doc)
    expect(baseName).toBe('我的-导出-测试')
    expect(html).toContain('src="./我的-导出-测试.assets/img-one.png"')
    expect(html).toContain('src="./我的-导出-测试.assets/img-two.png"')
    expect(usedAssets).toEqual(['img-one.png', 'img-two.png'])

    const zipped = buildPublishZip(doc, new Map([
      ['img-one.png', new Uint8Array([1, 2, 3])],
      ['img-two.png', new Uint8Array([4, 5, 6])],
      ['unused.png', new Uint8Array([7, 8, 9])],
    ]))
    const files = unzipSync(zipped.bytes)
    expect(Object.keys(files).sort()).toEqual([
      '我的-导出-测试.assets/img-one.png',
      '我的-导出-测试.assets/img-two.png',
      '我的-导出-测试.html',
    ])
    expect(strFromU8(files['我的-导出-测试.html'])).toContain('./我的-导出-测试.assets/img-one.png')
    expect(zipped.missingImages).toEqual([])
    expect(zipped.filename).toBe('我的-导出-测试.zip')
  })

  it('uses a safe fallback filename and reports missing local images', () => {
    const doc = sampleDoc({
      title: '***',
      markdown: '![missing](images/absent.png)',
      assets: [],
    })
    const zipped = buildPublishZip(doc, new Map())
    expect(zipped.missingImages).toEqual(['absent.png'])
    expect(zipped.filename).toBe('markdown-document.zip')
    expect(Object.keys(unzipSync(zipped.bytes))).toEqual(['markdown-document.html'])
  })
})
