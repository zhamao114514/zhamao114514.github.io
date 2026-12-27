import { describe, expect, it } from 'vitest'
import {
  createDocument,
  exportBaseName,
  parseMarkdownFile,
  serializeMarkdown,
} from '../src/core/article.js'

describe('lightweight document model', () => {
  it('stores only title, Markdown source, image metadata and timestamps', () => {
    const doc = createDocument({ title: '我的文档', markdown: '## 正文\n\n内容' })
    expect(Object.keys(doc).sort()).toEqual([
      'assets', 'createdAt', 'id', 'markdown', 'title', 'updatedAt',
    ])
    expect(doc.title).toBe('我的文档')
    expect(doc.markdown).toBe('## 正文\n\n内容')
    expect(doc.assets).toEqual([])
    expect(createDocument({}).title).toBe('未命名文章')
    expect(createDocument({}).markdown).toBe('')
  })

  it('derives portable file and asset directory names from any title', () => {
    expect(exportBaseName('Hello, Static World!')).toBe('hello-static-world')
    expect(exportBaseName('我的 文档：测试')).toBe('我的-文档-测试')
    expect(exportBaseName('  A/B\\C:D*E?F"G<H>I|J  ')).toBe('a-b-c-d-e-f-g-h-i-j')
    expect(exportBaseName('...')).toBe('markdown-document')
    expect(exportBaseName('')).toBe('markdown-document')
    expect(exportBaseName('CON')).toBe('markdown-document')
    expect(exportBaseName('x'.repeat(100))).toHaveLength(60)
  })

  it('exports raw Markdown without front matter and imports plain Markdown', () => {
    const doc = createDocument({ title: '旧标题', markdown: '## 正文\n\n第一段。\n' })
    const source = serializeMarkdown(doc)
    expect(source).toBe('## 正文\n\n第一段。\n')
    expect(source.startsWith('---')).toBe(false)

    const imported = parseMarkdownFile('\uFEFF## 随手记\r\n\r\n没有 front matter', '我的随手记.md')
    expect(imported.title).toBe('我的随手记')
    expect(imported.markdown).toBe('## 随手记\n\n没有 front matter')
    expect(Object.keys(imported).sort()).toEqual([
      'assets', 'createdAt', 'id', 'markdown', 'title', 'updatedAt',
    ])
    expect(parseMarkdownFile('内容').title).toBe('导入的文章')
    expect(() => parseMarkdownFile(null)).toThrow(/文本/)
  })
})
