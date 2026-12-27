import { createDocument } from './article.js'

const STARTER_MARKDOWN = `> 这是一篇示例草稿，用来展示写作台的排版效果。可以直接修改，也可以在左侧新建或删除文章。

## 从 Markdown 开始

左侧写 Markdown，右侧实时显示排版效果。默认采用**简洁的纯白样式**，不会加载博客主题或背景；切换工作区主题时，编辑器与实时预览会同步变化。

标题、日期和分类由上方文章信息自动生成，正文中的 \`#\` 会自动规范为二级标题。

### 常用语法一目了然

- 支持 **加粗**、*斜体*、~~删除线~~ 和 \`行内代码\`
- 支持 [外部链接](https://commonmark.org/help/) 与站内相对链接
- 支持有序列表、无序列表和任务清单
- 支持引用、表格、代码高亮和本地图片

1. 先填写标题、Slug、日期和分类
2. 在左侧完成正文，右侧随时查看实时预览
3. 点击右上角「导出文章」，下载独立静态 HTML

### 写作前的小清单

- [x] 写下第一段内容
- [ ] 检查文章信息和摘要
- [ ] 导出独立 HTML 文档
- [ ] 有图片时下载含图片 ZIP

## 代码与引用

\`\`\`javascript
const article = {
  title: '开始使用 Markdown 写作台',
  slug: 'markdown-writing-guide',
  standalone: true,
}

console.log(\`\${article.title} → \${article.slug}.html\`)
\`\`\`

> 实时预览和导出的 HTML 使用同一份渲染结果与同一套简洁排版。

## 表格示例

| 功能 | 保存位置 | 说明 |
| --- | --- | --- |
| 草稿 | 浏览器 IndexedDB | 只保存在当前设备，不上传服务器 |
| 文章源文件 | 下载的 .md | 可随时导入写作台继续编辑 |
| 导出文件 | 下载的 HTML / ZIP | 可直接打开，或放入任意静态站点 |

## 图片怎么插入

点击编辑工具栏的「图」，或直接把图片粘贴、拖入编辑区。图片会随文章草稿保存在这个浏览器里，导出含图片 ZIP 时会一起写入同名的资源目录。

准备好了吗？修改文章标题和 Slug，开始写你的下一篇文章吧。`

export function createStarterDocument(date) {
  const doc = createDocument({
    title: '开始使用 Markdown 写作台',
    slug: 'markdown-writing-guide',
    date,
    category: '工具',
    excerpt: '认识 Markdown 写作台的编辑、纯白实时预览、本地草稿和独立静态文档导出流程。',
    markdown: STARTER_MARKDOWN,
  })
  doc.createdAt = '2026-12-27T00:00:00.000Z'
  doc.updatedAt = '2026-12-27T00:00:00.000Z'
  return doc
}

const UNTOUCHED_STARTER_TIMESTAMP = '2026-12-27T00:00:00.000Z'
const LEGACY_STARTER_MARKER = '右侧会套用你博客的**真实文章模板**实时预览'

/** Detect only the original, never-edited sample from earlier app versions. */
export function isUntouchedLegacyStarter(doc) {
  return Boolean(
    doc &&
    doc.slug === 'markdown-writing-guide' &&
    doc.createdAt === UNTOUCHED_STARTER_TIMESTAMP &&
    doc.updatedAt === UNTOUCHED_STARTER_TIMESTAMP &&
    typeof doc.markdown === 'string' &&
    doc.markdown.includes(LEGACY_STARTER_MARKER),
  )
}

export function upgradeLegacyStarter(doc) {
  if (!isUntouchedLegacyStarter(doc)) return doc
  const fresh = createStarterDocument(doc.date)
  return {
    ...doc,
    title: fresh.title,
    slug: fresh.slug,
    date: fresh.date,
    category: fresh.category,
    excerpt: fresh.excerpt,
    markdown: fresh.markdown,
    assets: Array.isArray(doc.assets) ? doc.assets : [],
    updatedAt: UNTOUCHED_STARTER_TIMESTAMP,
  }
}
