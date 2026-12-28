import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import {
  buildExportHtml,
  buildMarkdownExport,
  buildMarkdownZip,
  buildPreviewHtml,
  buildPublishZip,
} from '../src/core/export.js'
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

  it('exports HTML without images or with Base64 embedded local images', () => {
    const doc = sampleDoc({
      title: 'Image Modes',
      markdown: [
        '# 标题',
        '',
        '![图一](images/img-one.png)',
        '',
        '![图二](images/img-two.png)',
        '',
        '正文保留，远程图也保留。',
        '',
        '![远程](https://example.com/remote.png)',
      ].join('\n'),
      assets: [
        { id: 'one', name: 'img-one.png', type: 'image/png', size: 3 },
        { id: 'two', name: 'img-two.png', type: 'image/png', size: 4 },
      ],
    })
    const dataOne = 'data:image/png;base64,AQID'
    const dataTwo = 'data:image/png;base64,BAUG'

    const omitted = buildExportHtml(doc, { imageMode: 'omit' })
    expect(omitted.html).not.toContain('<img')
    expect(omitted.html).not.toContain('img-one')
    expect(omitted.html).not.toContain('img-two')
    expect(omitted.html).not.toContain('remote.png')
    expect(omitted.html).toContain('正文保留，远程图也保留。')
    expect(omitted.html).not.toContain('<p></p>')
    expect(omitted.usedAssets).toEqual([])
    expect(omitted.missingImages).toEqual([])
    expect(omitted.html).not.toContain('source-start')

    const embedded = buildExportHtml(doc, {
      imageMode: 'embed',
      assetDataUrls: new Map([['img-one.png', dataOne], ['img-two.png', dataTwo]]),
    })
    expect(embedded.html).toContain(`src="${dataOne}"`)
    expect(embedded.html).toContain(`src="${dataTwo}"`)
    expect(embedded.html).toContain('src="https://example.com/remote.png"')
    expect(embedded.usedAssets).toEqual(['img-one.png', 'img-two.png'])
    expect(embedded.missingImages).toEqual([])
    expect(embedded.html).not.toContain('Image Modes.assets')
    expect(embedded.html).not.toContain('source-start')

    const partial = buildExportHtml(doc, {
      imageMode: 'embed',
      assetDataUrls: new Map([['img-one.png', dataOne]]),
    })
    expect(partial.html).toContain(`src="${dataOne}"`)
    expect(partial.html).not.toContain('img-two.png')
    expect(partial.usedAssets).toEqual(['img-one.png'])
    expect(partial.missingImages).toEqual(['img-two.png'])
  })

  it('exports Markdown in original, image-free and Base64 modes without touching code', () => {
    const markdown = [
      '# 标题',
      '',
      '![图一](images/img-one.png "图片标题")',
      '',
      '行内示例 `![代码内](images/img-one.png)` 应保留。',
      '',
      '```md',
      '![围栏代码](images/img-one.png)',
      '```',
      '',
      '![远程](https://example.com/remote.png)',
      '',
      '![未使用的缺图](images/missing.png)',
    ].join('\n')
    const doc = sampleDoc({
      title: 'Markdown 导出测试',
      markdown,
      assets: [
        { id: 'one', name: 'img-one.png', type: 'image/png', size: 3 },
        { id: 'unused', name: 'unused.png', type: 'image/png', size: 3 },
      ],
    })

    const original = buildMarkdownExport(doc)
    expect(original.filename).toBe('markdown-导出测试.md')
    expect(original.content).toBe(markdown)
    expect(original.usedAssets).toEqual(['img-one.png', 'missing.png'])
    expect(original.missingImages).toEqual([])

    const omitted = buildMarkdownExport(doc, { imageMode: 'omit' })
    expect(omitted.content).not.toContain('![图一]')
    expect(omitted.content).not.toContain('https://example.com/remote.png')
    expect(omitted.content).not.toContain('![未使用的缺图]')
    expect(omitted.content).toContain('`![代码内](images/img-one.png)`')
    expect(omitted.content).toContain('```md\n![围栏代码](images/img-one.png)\n```')
    expect(omitted.usedAssets).toEqual([])
    expect(omitted.missingImages).toEqual([])

    const embedded = buildMarkdownExport(doc, {
      imageMode: 'embed',
      assetDataUrls: new Map([['img-one.png', 'data:image/png;base64,AQID']]),
    })
    expect(embedded.content).toContain('![图一](data:image/png;base64,AQID)')
    expect(embedded.content).toContain('![远程](https://example.com/remote.png)')
    expect(embedded.content).toContain('`![代码内](images/img-one.png)`')
    expect(embedded.content).toContain('![围栏代码](images/img-one.png)')
    expect(embedded.content).toContain('![未使用的缺图](images/missing.png)')
    expect(embedded.usedAssets).toEqual(['img-one.png'])
    expect(embedded.missingImages).toEqual(['missing.png'])
  })

  it('packs Markdown with only its referenced images and reports missing blobs', () => {
    const doc = sampleDoc({
      title: 'Markdown Pack',
      markdown: '正文\n\n![一](images/img-one.png)\n\n![二](images/img-two.png)',
      assets: [
        { id: 'one', name: 'img-one.png', type: 'image/png', size: 3 },
        { id: 'two', name: 'img-two.png', type: 'image/png', size: 3 },
        { id: 'unused', name: 'unused.png', type: 'image/png', size: 3 },
      ],
    })
    const packed = buildMarkdownZip(doc, new Map([
      ['img-one.png', new Uint8Array([1, 2, 3])],
      ['img-two.png', new Uint8Array([4, 5, 6])],
      ['unused.png', new Uint8Array([7, 8, 9])],
    ]))
    const files = unzipSync(packed.bytes)
    expect(packed.filename).toBe('markdown-pack.zip')
    expect(Object.keys(files).sort()).toEqual([
      'images/img-one.png',
      'images/img-two.png',
      'markdown-pack.md',
    ])
    expect(strFromU8(files['markdown-pack.md'])).toBe(packed.markdown)
    expect(packed.markdown).toContain('![一](images/img-one.png)')
    expect(packed.missingImages).toEqual([])

    const incomplete = buildMarkdownZip(doc, new Map([
      ['img-one.png', new Uint8Array([1, 2, 3])],
    ]))
    expect(Object.keys(unzipSync(incomplete.bytes)).sort()).toEqual(['images/img-one.png', 'markdown-pack.md'])
    expect(incomplete.missingImages).toEqual(['img-two.png'])
  })
})
