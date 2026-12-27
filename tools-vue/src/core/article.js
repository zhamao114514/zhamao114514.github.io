export const IMAGE_REF_PREFIX = 'images/'
export const DEFAULT_TITLE = '未命名文章'

export function newId(prefix = 'doc') {
  const uuid = globalThis.crypto?.randomUUID?.()
  if (uuid) return `${prefix}-${uuid}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** A small document record: title, Markdown source and local image metadata. */
export function createDocument(overrides = {}) {
  const now = new Date().toISOString()
  return {
    id: newId('doc'),
    title: typeof overrides.title === 'string' ? overrides.title : DEFAULT_TITLE,
    markdown: typeof overrides.markdown === 'string' ? overrides.markdown : '',
    assets: Array.isArray(overrides.assets) ? overrides.assets : [],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  }
}

/** Turn a title into a friendly file/folder name, including for Chinese titles. */
export function exportBaseName(title = '') {
  const cleaned = String(title)
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  if (!cleaned || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)) return 'markdown-document'
  return cleaned
}

export function serializeMarkdown(doc) {
  return doc?.markdown ?? ''
}

/** Import plain Markdown; the filename becomes the editable title. */
export function parseMarkdownFile(source, filename = '') {
  if (typeof source !== 'string') throw new Error('文件内容不是文本')
  const markdown = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const title = filename.replace(/\.[^.]+$/, '').trim() || '导入的文章'
  return createDocument({ title, markdown })
}
