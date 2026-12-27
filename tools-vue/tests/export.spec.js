import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import {
  buildExportHtml,
  buildPostCardSnippet,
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

describe('standalone article export', () => {
  it('produces a complete self-contained article document', () => {
    const { html } = buildExportHtml(sampleDoc())
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true)
    expect(html).toContain('<title>测试 &lt;文章&gt; &amp; &quot;引号&quot; - 我的博客</title>')
    expect(html).toContain('<h1 class="article-title">测试 &lt;文章&gt; &amp; &quot;引号&quot;</h1>')
    expect(html).toContain('2026-12-27 &middot; 技术')
    expect(html).toContain('<meta name="description" content="摘要 &lt;script&gt;alert(1)&lt;/script&gt;">')
    expect(html).toContain('<style>')
    expect(html).toContain("url('../背景.jpg')")
    expect(html).toContain('href="../index.html"')
    expect(html).toContain('<article class="article-card">')
    expect(html).toContain('<h2>小标题</h2>')
    expect(html).toContain('class="hljs language-js"')
    expect(html).toContain('.hljs-keyword')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<link ')
    expect(html).not.toContain('article-meta">2026-12-27 &middot; 技术 &middot;')
  })

  it('previews with the exact article template but its own background URL', () => {
    const doc = sampleDoc()
    const { html } = buildPreviewHtml(doc, { background: 'http://127.0.0.1/preview-bg.jpg' })
    expect(html).toContain('class="preview-mode"')
    expect(html).toContain("url('http://127.0.0.1/preview-bg.jpg')")
    expect(html).toContain('class="article-card"')
    expect(html).toContain('href="#preview"')
    expect(html).not.toContain('sourceMappingURL')
  })

  it('rewrites images and packs a blog-ready ZIP', () => {
    const doc = sampleDoc({
      markdown: '![截图](images/img-one.png)\n\n![未使用](images/img-two.png)',
      assets: [
        { id: 'asset-one', name: 'img-one.png', type: 'image/png', size: 3 },
        { id: 'asset-two', name: 'img-two.png', type: 'image/png', size: 3 },
        { id: 'asset-three', name: 'unused.png', type: 'image/png', size: 3 },
      ],
    })
    const { html, usedAssets } = buildExportHtml(doc)
    expect(html).toContain('src="../assets/posts/export-check/img-one.png"')
    expect(usedAssets).toEqual(['img-one.png', 'img-two.png'])
    const zipped = buildPublishZip(doc, new Map([
      ['img-one.png', new Uint8Array([1, 2, 3])],
      ['img-two.png', new Uint8Array([4, 5, 6])],
      ['unused.png', new Uint8Array([7, 8, 9])],
    ]))
    const files = unzipSync(zipped.bytes)
    expect(Object.keys(files).sort()).toEqual([
      'articles/export-check.html',
      'assets/posts/export-check/img-one.png',
      'assets/posts/export-check/img-two.png',
    ])
    expect(strFromU8(files['articles/export-check.html'])).toContain('../assets/posts/export-check/img-one.png')
    expect(zipped.missingImages).toEqual([])
  })

  it('reports missing managed images when building a package', () => {
    const doc = sampleDoc({ markdown: '![missing](images/absent.png)', assets: [] })
    const zipped = buildPublishZip(doc, new Map())
    expect(zipped.missingImages).toEqual(['absent.png'])
    expect(Object.keys(unzipSync(zipped.bytes))).toEqual(['articles/export-check.html'])
  })

  it('builds a card snippet matching the blog homepage markup', () => {
    const snippet = buildPostCardSnippet(sampleDoc({ markdown: '正文' }))
    expect(snippet).toContain('<a class="post-link" href="articles/export-check.html">')
    expect(snippet).toContain('<article class="post-card">')
    expect(snippet).toContain('<h2 class="post-title">测试 &lt;文章&gt; &amp; &quot;引号&quot;</h2>')
    expect(snippet).toContain('<div class="post-meta">2026-12-27 &middot; 技术</div>')
    expect(snippet).toContain('<p class="post-excerpt">摘要 &lt;script&gt;alert(1)&lt;/script&gt;</p>')
    expect(snippet).not.toContain('<script>')
  })
})
