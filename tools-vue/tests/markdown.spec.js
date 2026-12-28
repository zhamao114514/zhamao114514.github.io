import { describe, expect, it } from 'vitest'
import { getTextStats, renderMarkdown } from '../src/core/markdown.js'

describe('Markdown rendering and sanitizing', () => {
  it('renders GFM tables, task lists, strike-through and highlighted code', () => {
    const result = renderMarkdown(`
| 功能 | 状态 |
| --- | --- |
| 表格 | 可用 |

- [x] 已完成
- [ ] 待办

~~旧内容~~

\`\`\`js
const answer = 42
\`\`\`
`)
    expect(result.html).toContain('<div class="table-wrap"')
    expect(result.html).toContain('<table>')
    expect(result.html).toContain('type="checkbox"')
    expect(result.html).toContain('checked')
    expect(result.html).toContain('<s>旧内容</s>')
    expect(result.html).toContain('class="hljs language-js"')
    expect(result.html).toContain('hljs-keyword')
    expect(result.missingImages).toEqual([])
  })

  it('removes scripts, event handlers and javascript URLs', () => {
    const result = renderMarkdown(`
<script>window.hacked = true</script>
<img src="x" onerror="alert(1)">
<a href="javascript:alert(1)">bad link</a>
<style>body { display: none }</style>
<iframe src="https://example.com"></iframe>
`)
    expect(result.html).not.toMatch(/<script|onerror|javascript:|<style|<iframe/i)
    expect(result.html).toContain('<img')
  })

  it('allows safe raw HTML and normalizes h1 to h2', () => {
    const result = renderMarkdown('# Markdown 的一级标题\n\n<details><summary>更多</summary>内容</details>\n\n<h1>HTML 标题</h1>')
    expect(result.html).toMatch(/<h2[^>]*>Markdown 的一级标题<\/h2>/)
    expect(result.html).toContain('<h2>HTML 标题</h2>')
    expect(result.html).not.toContain('<h1')
    expect(result.html).toContain('<details><summary>更多</summary>')
  })

  it('adds safe external link attributes and keeps relative links intact', () => {
    const result = renderMarkdown('[external](https://example.com) [internal](../index.html)')
    expect(result.html).toContain('target="_blank"')
    expect(result.html).toContain('rel="noopener noreferrer"')
    expect(result.html).toContain('href="../index.html"')
  })

  it('resolves managed images differently for preview and export', () => {
    const source = '![截图](images/img-demo.png)'
    const preview = renderMarkdown(source, {
      mode: 'preview',
      assetDirectory: 'my-post.assets',
      assetUrls: new Map([['img-demo.png', 'blob:local-preview']]),
    })
    expect(preview.html).toContain('src="blob:local-preview"')
    expect(preview.missingImages).toEqual([])

    const previewMissing = renderMarkdown(source, { mode: 'preview', assetUrls: new Map() })
    expect(previewMissing.html).toContain('class="missing-image"')
    expect(previewMissing.missingImages).toEqual(['img-demo.png'])
    expect(previewMissing.html).not.toContain('<img')

    const exported = renderMarkdown(source, {
      mode: 'export',
      assetDirectory: 'my-post.assets',
      assetUrls: new Set(['img-demo.png']),
    })
    expect(exported.html).toContain('src="./my-post.assets/img-demo.png"')
    expect(exported.usedAssets).toEqual(['img-demo.png'])
    expect(exported.missingImages).toEqual([])

    const missingExport = renderMarkdown(source, {
      mode: 'export',
      assetDirectory: 'my-post.assets',
      assetUrls: new Set(),
    })
    expect(missingExport.missingImages).toEqual(['img-demo.png'])
  })

  it('does not treat path traversal references as managed local images', () => {
    const result = renderMarkdown('![bad](images/../../secret.png)', {
      mode: 'preview',
      assetUrls: new Map([['../../secret.png', 'blob:nope']]),
    })
    expect(result.html).not.toContain('blob:nope')
    expect(result.missingImages).toEqual([])
  })

  it('neutralizes script-like image sources and restores safe authored sources', () => {
    const unsafe = renderMarkdown(`
<img src="javascript:alert(1)" alt="bad">
<img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" alt="svg">
<img local-src="https://evil.example/injected.png" final-src="x" alt="forged">
`)
    expect(unsafe.html).not.toMatch(/<img/i)
    expect(unsafe.html).not.toContain('javascript:')
    expect(unsafe.html).not.toContain('forged')
    expect(unsafe.html).not.toMatch(/local-src|final-src/)

    const safe = renderMarkdown(`
<img src="https://example.com/photo.png?a=1&amp;b=2" alt="remote">
<img src="data:image/png;base64,iVBORw0KGgo=" alt="inline">
`)
    expect(safe.html).toContain('src="https://example.com/photo.png?a=1&amp;b=2"')
    expect(safe.html).toContain('referrerpolicy="no-referrer"')
    expect(safe.html).not.toContain('data:image')
    expect(safe.html).not.toMatch(/local-src|final-src/)
  })

  it('estimates Chinese and Latin words', () => {
    const stats = getTextStats('你好，世界 Hello static world')
    expect(stats.words).toBe(7)
    expect(stats.minutes).toBe(1)
    expect(getTextStats('').minutes).toBe(0)
  })

  it('annotates preview blocks with source lines but keeps exported HTML clean', () => {
    const source = [
      '# 标题',
      '',
      '一段正文。',
      '',
      '- 列表项',
      '',
      '```js',
      'const mapped = true',
      '```',
      '',
      '| 列一 | 列二 |',
      '| --- | --- |',
      '| 值一 | 值二 |',
    ].join('\n')
    const preview = renderMarkdown(source)
    expect(preview.html).toMatch(/<h2 source-start="0" source-end="1">/)
    expect(preview.html).toMatch(/<p source-start="2" source-end="3">/)
    expect(preview.html).toMatch(/<li[^>]*source-start="4"[^>]*source-end="6"/)
    expect(preview.html).toMatch(/<pre source-start="6" source-end="9"><code/)
    expect(preview.html).toMatch(/class="table-wrap" source-start="10" source-end="13"/)
    expect(preview.html).toMatch(/<thead>/)
    expect(preview.html).not.toMatch(/<tr[^>]*source-start/)
    const exported = renderMarkdown(source, { mode: 'export', assetUrls: new Set() })
    expect(exported.html).not.toContain('source-start')
    expect(exported.html).not.toContain('source-end')
  })

  it('removes images in omit mode and embeds local images in embed mode', () => {
    const source = [
      '开头文字',
      '',
      '![本地图](images/pic.png)',
      '',
      '<p>保留文字 <img src="https://example.com/raw.png" alt="raw"></p>',
      '',
      '![远程图](https://example.com/remote.png)',
      '',
      '段尾文字。',
    ].join('\n')
    const omitted = renderMarkdown(source, { mode: 'omit' })
    expect(omitted.html).not.toContain('<img')
    expect(omitted.html).not.toContain('pic.png')
    expect(omitted.html).not.toContain('remote.png')
    expect(omitted.html).toContain('开头文字')
    expect(omitted.html).toContain('保留文字')
    expect(omitted.html).toContain('段尾文字。')
    expect(omitted.html).not.toContain('<p></p>')
    expect(omitted.usedAssets).toEqual([])
    expect(omitted.missingImages).toEqual([])

    const dataUrl = 'data:image/png;base64,AQID'
    const embedded = renderMarkdown(source, {
      mode: 'embed',
      assetDataUrls: new Map([['pic.png', dataUrl]]),
    })
    expect(embedded.html).toContain(`src="${dataUrl}"`)
    expect(embedded.html).toContain('src="https://example.com/remote.png"')
    expect(embedded.html).toContain('src="https://example.com/raw.png"')
    expect(embedded.html).not.toContain('src="images/pic.png"')
    expect(embedded.usedAssets).toEqual(['pic.png'])
    expect(embedded.missingImages).toEqual([])
    expect(embedded.html).not.toContain('source-start')

    const missing = renderMarkdown(source, { mode: 'embed', assetDataUrls: new Map() })
    expect(missing.html).not.toContain('src="images/pic.png"')
    expect(missing.usedAssets).toEqual([])
    expect(missing.missingImages).toEqual(['pic.png'])
    expect(missing.html).toContain('src="https://example.com/remote.png"')
    expect(missing.html).not.toContain('data:image/png;base64,AQID')
  })
})
