import { describe, expect, it } from 'vitest'
import {
  createBlankDocument,
  isUntouchedDefaultSample,
} from '../src/core/blankDraft.js'

describe('blank initial draft', () => {
  it('opens with empty editable content instead of a tutorial article', () => {
    const doc = createBlankDocument('2026-12-27')
    expect(doc.title).toBe('未命名文章')
    expect(doc.date).toBe('2026-12-27')
    expect(doc.category).toBe('随笔')
    expect(doc.excerpt).toBe('')
    expect(doc.markdown).toBe('')
    expect(doc.assets).toEqual([])
    expect(doc.slug).toMatch(/^post-20261227-\d{4}$/)
    expect(doc.markdown).not.toContain('开始使用 Markdown 写作台')
    expect(doc.markdown).not.toContain('示例草稿')
  })

  it('recognizes untouched old and plain-white samples from earlier releases', () => {
    const untouched = {
      id: 'sample-id',
      slug: 'markdown-writing-guide',
      title: '开始使用 Markdown 写作台',
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      markdown: '> 这是一篇示例草稿，用来展示写作台的排版效果。\n\n右侧会套用你博客的**真实文章模板**实时预览。',
    }
    expect(isUntouchedDefaultSample(untouched)).toBe(true)
    expect(isUntouchedDefaultSample({
      ...untouched,
      markdown: '> 这是一篇示例草稿，用来展示写作台的排版效果。\n\n默认采用**简洁的纯白样式**。',
    })).toBe(true)
  })

  it('never classifies user-edited or independently created drafts as samples', () => {
    const untouched = {
      id: 'sample-id',
      slug: 'markdown-writing-guide',
      title: '开始使用 Markdown 写作台',
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      markdown: '> 这是一篇示例草稿，用来展示写作台的排版效果。\n\n我的正文。',
    }
    expect(isUntouchedDefaultSample({ ...untouched, updatedAt: '2026-12-27T09:30:00.000Z' })).toBe(false)
    expect(isUntouchedDefaultSample({ ...untouched, title: '我的文章' })).toBe(false)
    expect(isUntouchedDefaultSample({ ...untouched, slug: 'my-own-post' })).toBe(false)
    expect(isUntouchedDefaultSample({ ...untouched, markdown: '我自己的内容' })).toBe(false)
    expect(isUntouchedDefaultSample({ ...untouched, createdAt: '2026-12-28T00:00:00.000Z' })).toBe(false)
    expect(isUntouchedDefaultSample(null)).toBe(false)
    expect(isUntouchedDefaultSample(createBlankDocument('2026-12-27'))).toBe(false)
  })
})
