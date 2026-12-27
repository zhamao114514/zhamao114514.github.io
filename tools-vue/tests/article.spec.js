import { describe, expect, it } from 'vitest'
import {
  createDocument,
  isValidDateString,
  parseMarkdownFile,
  serializeMarkdown,
  slugifyTitle,
  validateMetadata,
} from '../src/core/article.js'

describe('article metadata', () => {
  it('creates valid slugs from Latin titles and falls back for Chinese', () => {
    expect(slugifyTitle('Hello, Static World!')).toBe('hello-static-world')
    expect(slugifyTitle('Café — Déjà vu')).toBe('cafe-deja-vu')
    expect(slugifyTitle('我的中文标题')).toBe('')
    const doc = createDocument({ title: '我的中文标题', date: '2026-12-27' })
    expect(doc.slug).toMatch(/^post-20261227-\d{4}$/)
    expect(doc.category).toBe('随笔')
    expect(doc.assets).toEqual([])
  })

  it('validates required metadata and real calendar dates', () => {
    const doc = createDocument({ title: '', slug: 'Bad Slug', date: '2026-02-30' })
    const errors = validateMetadata(doc)
    expect(errors.title).toBeTruthy()
    expect(errors.slug).toBeTruthy()
    expect(errors.date).toBeTruthy()
    expect(isValidDateString('2024-02-29')).toBe(true)
    expect(isValidDateString('2026-02-29')).toBe(false)
  })

  it('round-trips Chinese metadata and Markdown through YAML front matter', () => {
    const doc = createDocument({
      title: '测试：标题与 "引号"',
      slug: 'yaml-roundtrip',
      date: '2026-12-27',
      category: '技术',
      excerpt: '这是摘要。',
      markdown: '## 正文\n\n第一段。\n',
    })
    const source = serializeMarkdown(doc)
    expect(source).toContain('title:')
    const imported = parseMarkdownFile(source, 'ignored.md')
    expect(imported.title).toBe(doc.title)
    expect(imported.slug).toBe(doc.slug)
    expect(imported.date).toBe(doc.date)
    expect(imported.category).toBe(doc.category)
    expect(imported.excerpt).toBe(doc.excerpt)
    expect(imported.markdown).toBe(doc.markdown)
    expect(imported.id).not.toBe(doc.id)
  })

  it('imports a plain Markdown file and rejects malformed YAML safely', () => {
    const imported = parseMarkdownFile('\uFEFF## 随手记\n\n没有 front matter', '我的随手记.md')
    expect(imported.title).toBe('我的随手记')
    expect(imported.markdown).toBe('## 随手记\n\n没有 front matter')
    expect(imported.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(() => parseMarkdownFile('---\ntitle: [unterminated\n---\n正文')).toThrow(/YAML/)
  })
})
