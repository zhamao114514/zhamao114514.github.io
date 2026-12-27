# Markdown 写作台

沫友乾工具箱中的独立在线 Markdown 写作工具，使用 Vue 3 + Vite 开发。它是本地优先的单页应用：运行时不连接后端、不读取或修改博客页面，也不会上传草稿或图片。构建后是纯静态文件，部署在 [`tools/markdown/`](../tools/markdown/)。

## 默认行为

- **独立纯白实时预览**：首次打开默认使用浅色工作区，源码编辑区与实时预览都是纯白背景。实时预览是干净的白底黑字 Markdown 排版，不加载博客背景图、毛玻璃卡片、返回链接或文章模板。
- **主题同步**：手动切换深色主题后，源码编辑区和默认实时预览会一起切换为深色；切换回浅色即恢复纯白。主题偏好保存在浏览器本地。
- **通用静态导出**：导出的独立 HTML 默认是白底简洁文档，不依赖博客、写作台或 Vue。标题只使用文章标题，不添加站点后缀，也没有博客返回按钮或首页卡片片段。
- **无博客导航**：写作台页面只保留回到工具箱的品牌入口，不再提供博客或主站首页的导航链接。

## 彩蛋：博客联动实时预览

在 **1.4 秒内连续点击页面大标题「Markdown 写作台」5 次**，会切换彩蛋：

- 开启：只有当前实时预览切换为博客的深色背景与毛玻璃文章样式，顶栏会显示「彩蛋 · 博客联动风格」。
- 关闭：再连续点击 5 次，实时预览恢复为独立简洁样式。
- 点击中途停顿超过 1.4 秒，连续计数会重置；只点 4 次不会触发。
- 彩蛋状态只保留在当前页面会话，刷新后默认恢复关闭。它只改变实时预览外观，不会改变草稿内容或导出的通用 HTML。

## 功能

- CodeMirror 6 Markdown 编辑区：格式工具栏、快捷键、语法高亮、拖入或粘贴图片。
- 实时预览支持表格、任务清单、删除线、代码高亮和安全原始 HTML。
- 文章标题、Slug、日期、分类和摘要；Slug 可一键从英文标题生成。
- 多草稿库、搜索、自动保存、手动保存（`Ctrl/Cmd + S`）、导入 `.md`、导出 `.md`。
- 草稿与图片附件保存在浏览器 IndexedDB，不上传服务器。
- 导出独立静态 HTML；有本地图片时可同时下载 ZIP，将文档、样式、图片一起带走。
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

构建结果只包含 HTML、CSS、JS 和彩蛋预览用的背景图，可随仓库直接部署到 GitHub Pages；不需要在服务器安装 Node.js。背景图仅在触发彩蛋后才加载到实时预览 iframe，默认白底预览不会请求它。

## 测试

```sh
pnpm test
pnpm test:e2e
```

- `pnpm test`：Vitest 单元测试，覆盖文章信息、YAML 导入导出、Markdown 渲染与安全清理、独立白底模板、彩蛋样式隔离、示例草稿迁移和 ZIP 内容。
- `pnpm test:e2e`：使用 Playwright Core 驱动本机 Edge / Chrome 做真实浏览器走查，自动启动仓库临时静态服务器。验证默认纯白样式、标签文案、主题同步、连续点击 5 次的彩蛋开关、导出文档独立打开，以及工具箱入口。浏览器不在默认路径时用 `E2E_BROWSER_PATH`；截图和下载产物默认写入系统临时目录，可用 `E2E_ARTIFACT_DIR` 指定。

## 草稿与图片

- IndexedDB 数据库名：`moyouqian-markdown-writer`，包含 `docs` 和 `assets` 两个存储区。
- 草稿和图片只存在于当前浏览器、当前设备；清理站点数据会删除本地草稿，请先导出 `.md` 或保存文章。
- 之前版本中从未修改过的示例草稿会自动更新为独立白底版说明；你自行编辑或新建的草稿不会被覆盖。
- 单个导出 `.md` 不会包含图片附件；需要备份带图片的文章时，请下载含图片 ZIP 或保留当前浏览器数据。
- 支持粘贴、拖入或选择 PNG、JPG、GIF、WebP、AVIF，单张不超过 8 MB。
- 预览中引用的本地图片如果找不到，会显示缺失占位并阻止下载含图片 ZIP，但普通 HTML 仍可下载用于检查排版。

## 导出约定

没有本地图片时，只下载 `<slug>.html`。它内联了全部白底排版样式，可以直接双击打开（导出文件没有模块脚本限制），或放到任意静态站点。

有本地图片时，下载 `<slug>.zip`，解压后内容同级放置：

```text
my-post/
├── my-post.html
└── my-post.assets/
    └── img-xxx.png
```

HTML 内使用 `./my-post.assets/img-xxx.png` 这样的相对路径；只要 HTML 与同名 `.assets` 目录保持同级，移动到任意目录或站点都能正常显示图片。导出不会自动上传、提交或修改仓库。

导出的 HTML 不包含脚本、事件属性或危险链接，也不引用 Vue、CodeMirror、highlight.js、博客背景图或任何写作台资源；文章自身写下的外部链接、远程图片仍按原地址访问。

## 源码结构

```text
tools-vue/
├── public/preview-bg.jpg        # 仅彩蛋预览使用的背景图
├── src/
│   ├── App.vue                  # 工作区、彩蛋、草稿生命周期、导入导出与附件
│   ├── components/
│   │   ├── MarkdownEditor.vue   # CodeMirror 6 编辑与工具栏
│   │   ├── ArticlePreview.vue   # 隔离的安全 iframe 预览
│   │   ├── DocumentMeta.vue     # 文章信息表单
│   │   ├── DraftSidebar.vue     # 草稿库
│   │   └── PublishDialog.vue    # 独立文档导出面板
│   ├── core/
│   │   ├── article.js           # 元数据、YAML front matter、Slug
│   │   ├── markdown.js          # Markdown 渲染、清理、图片路径改写
│   │   ├── plainTemplate.js     # 默认白底文档模板与内联 CSS
│   │   ├── template.js          # 仅彩蛋使用的博客风格预览模板
│   │   ├── export.js            # 通用 HTML / ZIP 导出
│   │   ├── storage.js           # IndexedDB
│   │   └── starter.js           # 示例草稿与旧示例迁移
│   └── style.css
└── tests/                       # Vitest 单元测试与 Playwright 浏览器走查
```

工具箱入口位于 [`tools/index.html`](../tools/index.html) 的「Markdown 写作台」卡片。
