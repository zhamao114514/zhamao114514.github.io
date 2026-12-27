# Markdown 写作台

沫友乾工具箱中的在线 Markdown 写作工具，使用 Vue 3 + Vite 开发。它是本地优先的单页应用：运行时不连接后端、不上传草稿或图片，构建后是纯静态文件，部署在 [`tools/markdown/`](../tools/markdown/)。

## 功能

- CodeMirror 6 Markdown 编辑区，支持常用格式工具栏、快捷键、语法高亮、拖入或粘贴图片。
- 套用博客文章模板实时预览，支持表格、任务清单、删除线、代码高亮和安全原始 HTML。
- 文章标题、Slug、日期、分类和摘要；Slug 可一键从英文标题生成。
- 多草稿库、搜索、自动保存、手动保存（`Ctrl/Cmd + S`）、导入 `.md`、导出 `.md`。
- 草稿保存在浏览器 IndexedDB，图片附件也保存在本地 IndexedDB。
- 导出独立静态文章 HTML，或导出含图片的 ZIP 发布包，并生成博客首页卡片片段。
- 深色 / 浅色工作区主题；桌面分栏、手机端编辑与预览切换。

## 开发

需要 Node.js 22+ 和 pnpm。

```sh
cd tools-vue
pnpm install
pnpm dev
```

生产构建会直接更新仓库里的静态部署目录 `tools/markdown/`：

```sh
pnpm build
```

构建结果只包含 HTML、CSS、JS 和预览背景图，可随仓库直接部署到 GitHub Pages；不需要在服务器安装 Node.js。

## 测试

```sh
pnpm test
pnpm test:e2e
```

- `pnpm test`：Vitest 单元测试，覆盖文章信息、YAML 导入导出、Markdown 渲染与安全清理、独立文章模板和 ZIP 内容。
- `pnpm test:e2e`：使用 Playwright Core 驱动本机 Edge / Chrome 做真实浏览器走查，自动启动仓库的临时静态服务器。浏览器不在默认路径时用 `E2E_BROWSER_PATH` 指定可执行文件；截图和下载产物默认写入系统临时目录，可用 `E2E_ARTIFACT_DIR` 指定。

## 草稿与图片

- IndexedDB 数据库名：`moyouqian-markdown-writer`，包含 `docs` 和 `assets` 两个存储区。
- 草稿和图片只存在于当前浏览器、当前设备，不会同步到其他设备；清理站点数据会删除本地草稿，请先导出 `.md` 或保存文章。
- 单个导出 `.md` 不会包含图片附件；需要备份带图片的文章时，请下载发布 ZIP 或保留当前浏览器数据。
- 支持粘贴、拖入或选择 PNG、JPG、GIF、WebP、AVIF，单张不超过 8 MB。
- 预览中引用的本地图片如果找不到，会显示缺失占位并阻止下载含图片 ZIP，但普通 HTML 仍可下载用于检查排版。

## 发布约定

你现有的博客文章是 `blog/articles/` 下的独立 HTML，使用 `../背景.jpg` 与 `../index.html` 相对路径。本工具沿用这个约定：

```text
blog/
├── articles/
│   └── my-post.html
├── assets/
│   └── posts/
│       └── my-post/
│           └── img-xxx.png
└── index.html
```

没有图片时只下载 `my-post.html`，将其放入 `blog/articles/`。有图片时下载 `my-post.zip`，在 `blog/` 目录解压，压缩包内包含：

```text
articles/my-post.html
assets/posts/my-post/img-xxx.png
```

最后把导出面板生成的 `.post-link` 卡片片段粘贴进 `blog/index.html` 的文章列表，并按需更新 `sitemap.xml`。工具不会直接修改仓库或自动提交。

导出的 HTML 内联全部文章样式，不需要 Vue、CodeMirror、highlight.js 或互联网连接；只有文章自己引用的外部图片/链接会按原地址访问。正文中的原始 HTML 会先清理脚本、事件属性、危险链接和不安全图片地址；Markdown 正文中的 `#` 会规范为 `<h2>`，文章页仍由元数据生成唯一的 `<h1>`。

## 源码结构

```text
tools-vue/
├── public/preview-bg.jpg        # 仅作写作台预览背景
├── src/
│   ├── App.vue                  # 工作区、草稿生命周期、导入导出与附件处理
│   ├── components/
│   │   ├── MarkdownEditor.vue   # CodeMirror 6 编辑与工具栏
│   │   ├── ArticlePreview.vue   # 隔离的安全 iframe 预览
│   │   ├── DocumentMeta.vue     # 文章信息表单
│   │   ├── DraftSidebar.vue     # 草稿库
│   │   └── PublishDialog.vue    # 导出、发布步骤与首页卡片
│   ├── core/
│   │   ├── article.js           # 元数据、YAML front matter、Slug
│   │   ├── markdown.js          # Markdown 渲染、清理、图片路径改写
│   │   ├── template.js          # 独立文章 HTML 与内联 CSS 模板
│   │   ├── export.js            # HTML / ZIP / 卡片片段
│   │   ├── storage.js           # IndexedDB
│   │   └── starter.js           # 首次打开的示例草稿
│   └── style.css
└── tests/                       # Vitest 单元测试与 Playwright 浏览器走查
```

工具箱入口位于 [`tools/index.html`](../tools/index.html) 的「Markdown 写作台」卡片。
