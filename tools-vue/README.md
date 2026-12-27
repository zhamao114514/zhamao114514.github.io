# Markdown 写作台

沫友乾工具箱中的独立、轻量在线 Markdown 编辑器，使用 Vue 3 + Vite 开发。所有编辑、预览、草稿和导出都在浏览器本地完成，不连接外部服务，也不引用站点主题或其它页面资源。

## 轻量设计

- **只保留标题**：文章信息表单已整体移除，不再要求 Slug、日期、分类、摘要等元数据，也没有标题提示文案。
- **打开即写**：首次打开直接进入一篇正文为空的「未命名文章」，可立即填写标题开始写作；没有示例文章或教程内容。
- **独立纯白实时预览**：默认浅色工作区，源码编辑区与实时预览都是纯白背景；白底黑字 Markdown 排版只依赖内联样式。手动切换深色主题时两者同步变暗，切回浅色恢复纯白。
- **完全独立**：没有站点背景、外部文章模板、联动预览、隐藏彩蛋或相关导航，只保留返回工具箱的入口。
- **纯 Markdown**：导入和导出 `.md` 均为原始 Markdown，不写入或解析 YAML front matter。

## 功能

- CodeMirror 6 源码编辑：格式工具栏、快捷键、语法高亮、拖入或粘贴图片。
- 实时预览支持表格、任务清单、删除线、代码高亮和安全原始 HTML。
- 多草稿库、搜索、自动保存、手动保存（`Ctrl/Cmd + S`）、新建、删除、导入 `.md`、导出 `.md`。
- 草稿与图片附件保存在浏览器 IndexedDB，不上传服务器。
- 导出白底独立静态 HTML；有本地图片时可同时下载 ZIP。
- 深色 / 浅色工作区主题；桌面分栏、手机端编辑与预览切换。

## 开发

需要 Node.js 22+ 和 pnpm。

```sh
cd tools-vue
pnpm install
pnpm dev
```

生产构建会更新仓库里的静态部署目录 `tools/markdown/`：

```sh
pnpm build
```

构建结果只包含 HTML、CSS、JS 静态文件，可随仓库直接部署到 GitHub Pages，运行时不需要 Node.js。

## 测试

```sh
pnpm test
pnpm test:e2e
```

- `pnpm test`：Vitest 单元测试，覆盖精简文档模型、文件名推导、纯 Markdown 导入导出、Markdown 渲染清理、白底静态模板、ZIP 和空白初始草稿。
- `pnpm test:e2e`：Playwright Core 驱动本机 Edge / Chrome 验证空白首屏、标题与元数据移除、默认纯白样式、主题同步、草稿、图片、导出文档及工具箱入口。浏览器不在默认路径时使用 `E2E_BROWSER_PATH`；截图和下载产物默认写入系统临时目录，可用 `E2E_ARTIFACT_DIR` 指定。

## 草稿与图片

- IndexedDB 数据库名：`moyouqian-markdown-writer`，包含 `docs` 和 `assets` 两个存储区。
- 草稿与图片只存在于当前浏览器、当前设备；清理站点数据会删除本地草稿，请先导出 `.md` 或保存文档。
- 之前版本中从未修改过的示例草稿会在初始化时移除；用户自己新建、导入或修改过的草稿原样保留。若移除后没有草稿，会自动创建一篇空白草稿；若还有用户草稿，则直接打开最近的一篇。
- 旧版草稿里遗留的 Slug、日期、分类、摘要等字段不再显示或用于导出，下次编辑保存后的导出只使用标题、正文和图片。
- 单个导出 `.md` 不包含图片附件；需要备份带图片的文档时，请下载含图片 ZIP 或保留当前浏览器数据。
- 支持粘贴、拖入或选择 PNG、JPG、GIF、WebP、AVIF，单张不超过 8 MB。
- 预览中引用的本地图片如果找不到，会显示缺失占位并阻止下载含图片 ZIP，普通 HTML 仍可下载用于检查排版。

## 导出约定

没有本地图片时，只下载 `<标题>.html`。标题会转换为适合文件名的形式（中文保留，空格转连字符，非法字符去除），没有可用字符时回退为 `markdown-document`。导出 HTML 内联全部白底排版样式，可以直接双击打开，也可放到任意静态站点。

有本地图片时，下载同名 `<标题>.zip`，解压后内容同级放置：

```text
我的文档/
├── 我的文档.html
└── 我的文档.assets/
    └── img-xxx.png
```

HTML 使用 `./我的文档.assets/img-xxx.png` 这样的相对路径；只要 HTML 和同名 `.assets` 目录保持同级，移动到任意目录或站点都能正常显示图片。导出不会自动上传、提交或修改仓库。

导出的 HTML 不包含脚本、事件属性或危险链接，也不引用 Vue、CodeMirror、highlight.js 或任何外部样式资源；文章自身写下的外部链接、远程图片仍按原地址访问。

## 源码结构

```text
tools-vue/
├── src/
│   ├── App.vue                  # 工作区、草稿生命周期、导入导出与图片附件
│   ├── components/
│   │   ├── MarkdownEditor.vue   # CodeMirror 6 编辑与工具栏
│   │   ├── ArticlePreview.vue   # 隔离的实时预览 iframe
│   │   ├── DocumentTitle.vue    # 唯一的标题输入
│   │   ├── DraftSidebar.vue     # 草稿库
│   │   └── PublishDialog.vue    # 独立文档导出面板
│   ├── core/
│   │   ├── article.js           # 精简文档模型、文件名推导、纯 Markdown 导入导出
│   │   ├── blankDraft.js        # 空白初始草稿与旧示例识别
│   │   ├── escapeHtml.js        # HTML 转义
│   │   ├── markdown.js          # Markdown 渲染、清理、图片路径改写
│   │   ├── plainTemplate.js     # 白底文档模板与内联 CSS
│   │   ├── export.js            # 通用 HTML / ZIP 导出
│   │   └── storage.js           # IndexedDB
│   └── style.css
└── tests/                       # Vitest 单元测试与 Playwright 浏览器走查
```

工具箱入口位于 [`tools/index.html`](../tools/index.html) 的「Markdown 写作台」卡片。
