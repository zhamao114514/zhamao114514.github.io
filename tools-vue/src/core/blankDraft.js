import { createDocument, DEFAULT_CATEGORY, localDateString } from './article.js'

const DEFAULT_SAMPLE_TIMESTAMP = '2026-12-27T00:00:00.000Z'
const DEFAULT_SAMPLE_TITLE = '开始使用 Markdown 写作台'
const DEFAULT_SAMPLE_MARKER = '这是一篇示例草稿，用来展示写作台的排版效果'

/** A genuinely empty draft that is ready for the user's own title and content. */
export function createBlankDocument(date = localDateString()) {
  return createDocument({
    title: '未命名文章',
    date,
    category: DEFAULT_CATEGORY,
    excerpt: '',
    markdown: '',
  })
}

/**
 * Identify only the never-edited sample seeded by earlier releases. Both the
 * original blog-themed sample and the later plain-white sample share these
 * exact timestamps, title, slug and opening marker. User drafts are preserved.
 */
export function isUntouchedDefaultSample(doc) {
  return Boolean(
    doc &&
    doc.slug === 'markdown-writing-guide' &&
    doc.title === DEFAULT_SAMPLE_TITLE &&
    doc.createdAt === DEFAULT_SAMPLE_TIMESTAMP &&
    doc.updatedAt === DEFAULT_SAMPLE_TIMESTAMP &&
    typeof doc.markdown === 'string' &&
    doc.markdown.includes(DEFAULT_SAMPLE_MARKER),
  )
}
