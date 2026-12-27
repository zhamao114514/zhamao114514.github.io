import { createDocument } from './article.js'

const STARTER_MARKDOWN = `> 这是一篇示例草稿，用来展示写作台的排版效果。可以直接修改，也可以在左侧新建或删除文章。

## 从 Markdown 开始

左侧写 Markdown，右侧会套用你博客的**真实文章模板**实时预览。页面标题、日期和分类由上方文章信息自动生成，正文中的 \`#\` 会自动规范为二级标题。

### 常用语法一目了然

- 支持 **加粗**、*斜体*、~~删除线~~ 和 \`行内代码\`
- 支持 [外部链接](https://commonmark.org/help/) 与[站内链接](../index.html)
- 支持有序列表、无序列表和任务清单
- 支持引用、表格、代码高亮和本地图片

1. 先填写标题、Slug、日期和分类
2. 在左侧完成正文，右侧随时查看发布效果
3. 点击右上角「导出文章」，下载独立文章 HTML

### 发布前的小清单

- [x] 写下第一段内容
- [ ] 检查文章信息的格式
- [ ] 导出并放入 \`blog/articles/\`
- [ ] 把首页卡片片段加入 \`blog/index.html\`

## 代码与引用

\`\`\`javascript
const article = {
  title: '开始使用 Markdown 写作台',
  slug: 'markdown-writing-guide',
  static: true,
}

console.log(\`\${article.title} → \${article.slug}.html\`)
\`\`\`

> 预览和导出使用同一份渲染结果与同一套文章样式，所见即所得。

## 表格示例

| 功能 | 保存位置 | 说明 |
| --- | --- | --- |
| 草稿 | 浏览器 IndexedDB | 只保存在当前设备，不上传服务器 |
| 文章源文件 | 下载的 .md | 可随时导入写作台继续编辑 |
| 发布文件 | 下载的 HTML / ZIP | 可直接用于纯静态博客 |

## 图片怎么插入

点击编辑工具栏的「图片」，或直接把图片粘贴、拖入编辑区。图片会随文章草稿保存在这个浏览器里，导出含图片的发布包时一起写入 ZIP。

准备好了吗？修改文章标题和 Slug，开始写你的下一篇博客吧。`

export function createStarterDocument(date) {
  const doc = createDocument({
    title: '开始使用 Markdown 写作台',
    slug: 'markdown-writing-guide',
    date,
    category: '工具',
    excerpt: '认识 Markdown 写作台的编辑、实时预览、本地草稿和静态文章导出流程。',
    markdown: STARTER_MARKDOWN,
  })
  doc.createdAt = '2026-12-27T00:00:00.000Z'
  doc.updatedAt = '2026-12-27T00:00:00.000Z'
  return doc
}
