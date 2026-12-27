import { describe, expect, it } from 'vitest'
import {
  createStarterDocument,
  isUntouchedLegacyStarter,
  upgradeLegacyStarter,
} from '../src/core/starter.js'

describe('independent starter draft', () => {
  it('describes the plain default editor without blog-only publishing steps', () => {
    const doc = createStarterDocument('2026-12-27')
    expect(doc.title).toBe('开始使用 Markdown 写作台')
    expect(doc.markdown).toContain('简洁的纯白样式')
    expect(doc.markdown).not.toContain('真实文章模板')
    expect(doc.markdown).not.toContain('blog/articles')
    expect(doc.markdown).not.toContain('blog/index.html')
    expect(doc.markdown).not.toContain('首页卡片')
    expect(doc.markdown).not.toContain('post-link')
    expect(doc.excerpt).not.toContain('博客')
  })

  it('refreshes only the exact untouched legacy sample', () => {
    const fresh = createStarterDocument('2026-12-27')
    const legacy = {
      ...fresh,
      markdown: '> 这是一篇示例草稿。\n\n左侧写 Markdown，右侧会套用你博客的**真实文章模板**实时预览。',
      excerpt: '认识实时预览博客文章样式。',
    }
    expect(isUntouchedLegacyStarter(legacy)).toBe(true)
    const upgraded = upgradeLegacyStarter(legacy)
    expect(upgraded.id).toBe(legacy.id)
    expect(upgraded.markdown).toBe(fresh.markdown)
    expect(upgraded.excerpt).toBe(fresh.excerpt)
    expect(upgraded.category).toBe('工具')

    const edited = { ...legacy, updatedAt: '2026-12-27T09:30:00.000Z' }
    expect(isUntouchedLegacyStarter(edited)).toBe(false)
    expect(upgradeLegacyStarter(edited)).toBe(edited)
    expect(isUntouchedLegacyStarter({ ...fresh, slug: 'my-own-post' })).toBe(false)
  })
})
