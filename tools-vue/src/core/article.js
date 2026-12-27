import * as yaml from 'js-yaml'

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const IMAGE_REF_PREFIX = 'images/'
export const DEFAULT_CATEGORY = '随笔'

export function newId(prefix = 'doc') {
  const uuid = globalThis.crypto?.randomUUID?.()
  if (uuid) return `${prefix}-${uuid}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function localDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function slugifyTitle(title = '') {
  return String(title)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function createSlugCandidate(title = '', now = new Date()) {
  const fromTitle = slugifyTitle(title).replace(/-+$/g, '')
  if (fromTitle) return fromTitle
  const date = localDateString(now).replace(/-/g, '')
  const time = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`
  return `post-${date}-${time}`
}

export function createDocument(overrides = {}) {
  const now = new Date().toISOString()
  const title = typeof overrides.title === 'string' ? overrides.title : '未命名文章'
  return {
    id: newId('doc'),
    title,
    slug: overrides.slug ?? createSlugCandidate(title),
    date: overrides.date ?? localDateString(),
    category: overrides.category ?? DEFAULT_CATEGORY,
    excerpt: overrides.excerpt ?? '',
    markdown: overrides.markdown ?? '',
    assets: Array.isArray(overrides.assets) ? overrides.assets : [],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  }
}

export function normalizeDocument(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('备份中没有有效的文章数据')
  }
  const doc = createDocument({
    ...input,
    title: typeof input.title === 'string' ? input.title : '未命名文章',
    markdown: typeof input.markdown === 'string' ? input.markdown : '',
  })
  doc.id = typeof input.id === 'string' && input.id ? input.id : newId('doc')
  doc.slug = typeof input.slug === 'string' ? input.slug : ''
  doc.date = typeof input.date === 'string' ? input.date.slice(0, 10) : localDateString()
  doc.category = typeof input.category === 'string' ? input.category : ''
  doc.excerpt = typeof input.excerpt === 'string' ? input.excerpt : ''
  doc.assets = Array.isArray(input.assets)
    ? input.assets
        .filter((asset) => asset && typeof asset.name === 'string')
        .map((asset) => ({
          id: typeof asset.id === 'string' ? asset.id : newId('asset'),
          name: asset.name,
          type: typeof asset.type === 'string' ? asset.type : 'application/octet-stream',
          size: Number.isFinite(asset.size) ? asset.size : 0,
        }))
    : []
  return doc
}

export function validateMetadata(doc) {
  const errors = {}
  if (!doc.title?.trim()) errors.title = '请填写文章标题'
  if (!doc.slug?.trim()) errors.slug = '请填写 Slug'
  else if (!SLUG_PATTERN.test(doc.slug) || doc.slug.length > 80) {
    errors.slug = '仅使用小写字母、数字和连字符，不超过 80 个字符'
  }
  if (!isValidDateString(doc.date)) errors.date = '请选择有效的日期'
  return errors
}

export function serializeMarkdown(doc) {
  const metadata = {
    title: doc.title ?? '',
    slug: doc.slug ?? '',
    date: doc.date ?? '',
    category: doc.category ?? '',
    excerpt: doc.excerpt ?? '',
  }
  const frontMatter = yaml.dump(metadata, { lineWidth: -1, noRefs: true })
  return `---\n${frontMatter}---\n\n${doc.markdown ?? ''}`
}

function dateFromValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return localDateString(value)
  }
  if (typeof value === 'string') return value.slice(0, 10)
  return localDateString()
}

export function parseMarkdownFile(source, filename = '') {
  if (typeof source !== 'string') throw new Error('文件内容不是文本')
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const match = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/)
  let metadata = {}
  let markdown = text

  if (match) {
    try {
      const loaded = yaml.load(match[1])
      if (loaded && typeof loaded === 'object' && !Array.isArray(loaded)) metadata = loaded
    } catch (error) {
      throw new Error(`文章信息的 YAML 格式有误：${error.message}`)
    }
    markdown = text.slice(match[0].length).replace(/^\n+/, '')
  }

  const fallbackTitle = filename.replace(/\.[^.]+$/, '').trim() || '导入的文章'
  const title = typeof metadata.title === 'string' && metadata.title.trim()
    ? metadata.title
    : fallbackTitle
  const slugValue = typeof metadata.slug === 'string' ? metadata.slug.trim() : ''
  const slug = SLUG_PATTERN.test(slugValue) ? slugValue : createSlugCandidate(title)

  return createDocument({
    title,
    slug,
    date: dateFromValue(metadata.date),
    category: typeof metadata.category === 'string' ? metadata.category : DEFAULT_CATEGORY,
    excerpt: typeof metadata.excerpt === 'string' ? metadata.excerpt : '',
    markdown,
  })
}
