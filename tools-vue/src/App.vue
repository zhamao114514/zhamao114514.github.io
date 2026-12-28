<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ArticlePreview from './components/ArticlePreview.vue'
import DocumentTitle from './components/DocumentTitle.vue'
import DraftSidebar from './components/DraftSidebar.vue'
import MarkdownEditor from './components/MarkdownEditor.vue'
import PublishDialog from './components/PublishDialog.vue'
import { exportBaseName, parseMarkdownFile, serializeMarkdown } from './core/article.js'
import {
  buildExportHtml,
  buildMarkdownExport,
  buildPreviewHtml,
  downloadBlob,
  downloadMarkdownZip,
  downloadPublishZip,
} from './core/export.js'
import {
  createBlankDocument,
  isUntouchedDefaultSample,
} from './core/blankDraft.js'
import {
  deleteDocument,
  getAssetBlob,
  listDocuments,
  saveAssetBlob,
  saveDocument,
} from './core/storage.js'

const ACTIVE_DOC_KEY = 'moyouqian-md-active-doc'
const IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
}
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

const docs = ref([])
const activeId = ref('')
const initialized = ref(false)
const storageReady = ref(false)
const storageError = ref('')
const saveState = ref('saved')
const sidebarOpen = ref(false)
const theme = ref(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark')
const viewMode = ref(window.matchMedia('(max-width: 820px)').matches ? 'edit' : 'split')
const cursor = ref({ line: 1, column: 1 })
const assetUrls = ref(new Map())
const editorRef = ref(null)
const previewRef = ref(null)
const publishOpen = ref(false)
const exportBusy = ref(false)
const syncScroll = ref(true)
const highlightEnabled = ref(false)
const isMaximized = ref(false)
const toasts = ref([])
const currentYear = new Date().getFullYear()

let saveTimer = null
let savePromise = null
let editRevision = 0
let savedRevision = 0
let previewAssetRevision = 0
let toastId = 0

const activeDoc = computed(() => docs.value.find((doc) => doc.id === activeId.value) || null)
const previewOutput = computed(() => {
  if (!activeDoc.value) return { html: '', stats: { words: 0, minutes: 0 }, missingImages: [] }
  return buildPreviewHtml(activeDoc.value, {
    theme: theme.value,
    assetUrls: assetUrls.value,
  })
})
const previewSurfaceColor = computed(() => (theme.value === 'light' ? '#ffffff' : '#141518'))
const localImageCount = computed(() => {
  const output = previewOutput.value
  return (output.usedAssets?.length || 0) + (output.missingImages?.length || 0)
})
const saveLabel = computed(() => ({
  saved: '已保存',
  dirty: '保存草稿',
  saving: '正在保存…',
  error: '保存失败',
}[saveState.value] || '保存草稿'))
const statsLabel = computed(() => {
  const stats = previewOutput.value.stats
  return `${stats.words} 字 · 约 ${stats.minutes} 分钟`
})
const modeOptions = [
  { key: 'edit', label: '编辑' },
  { key: 'split', label: '分栏' },
  { key: 'preview', label: '预览' },
]

function notify(message, type = 'info', duration = 3200) {
  const id = ++toastId
  toasts.value.push({ id, message, type })
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }, duration)
}

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light'
}

function handleEditorScroll({ ratio }) {
  if (!syncScroll.value || viewMode.value !== 'split') return
  previewRef.value?.scrollToRatio(ratio)
}

function handlePreviewScroll({ ratio }) {
  if (!syncScroll.value || viewMode.value !== 'split') return
  editorRef.value?.scrollToRatio(ratio)
}

async function alignPreviewToEditor() {
  await nextTick()
  if (syncScroll.value && viewMode.value === 'split') {
    previewRef.value?.scrollToRatio(editorRef.value?.getScrollRatio() ?? 0)
  }
}

function updatePreviewHighlight() {
  const line = highlightEnabled.value && viewMode.value === 'split' ? cursor.value.line : null
  previewRef.value?.highlightSourceLine(line)
}

async function toggleMaximized() {
  isMaximized.value = !isMaximized.value
  if (isMaximized.value) await alignPreviewToEditor()
}

watch(syncScroll, (enabled) => {
  if (enabled) void alignPreviewToEditor()
})

watch(viewMode, async (mode) => {
  await nextTick()
  if (mode === 'split' && syncScroll.value) {
    previewRef.value?.scrollToRatio(editorRef.value?.getScrollRatio() ?? 0)
  }
  updatePreviewHighlight()
})

watch(highlightEnabled, () => {
  void nextTick().then(updatePreviewHighlight)
})

watch(() => cursor.value.line, () => {
  if (highlightEnabled.value && viewMode.value === 'split') {
    void nextTick().then(updatePreviewHighlight)
  }
})

watch(isMaximized, (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
})

watch(
  theme,
  (value) => {
    document.documentElement.setAttribute('data-theme', value)
    try { localStorage.setItem('theme', value) } catch { /* storage can be unavailable */ }
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', value === 'light' ? '#f4f4f6' : '#08080a')
  },
  { immediate: true },
)

watch(activeId, (id) => {
  try {
    if (id) localStorage.setItem(ACTIVE_DOC_KEY, id)
    else localStorage.removeItem(ACTIVE_DOC_KEY)
  } catch { /* storage can be unavailable */ }
})

function resetSaveTracking(state = 'saved') {
  editRevision = 0
  savedRevision = 0
  saveState.value = state
}

function markDirty() {
  if (!activeDoc.value) return
  editRevision += 1
  saveState.value = 'dirty'
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    void persistActive()
  }, 650)
}

async function persistActive({ announce = false } = {}) {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (!activeDoc.value) return true
  if (!storageReady.value) {
    saveState.value = 'error'
    if (announce) notify(storageError.value || '本地存储不可用，草稿无法保存。', 'error', 5200)
    return false
  }

  if (savePromise) await savePromise.catch(() => {})

  if (savedRevision === editRevision && saveState.value === 'saved') {
    if (announce) notify('草稿已保存到此浏览器', 'success', 2200)
    return true
  }

  const doc = activeDoc.value
  const revision = editRevision
  doc.updatedAt = new Date().toISOString()
  saveState.value = 'saving'
  const operation = saveDocument(doc)
  savePromise = operation
  let ok = true
  try {
    await operation
  } catch (error) {
    ok = false
    storageError.value = `草稿保存失败：${error.message || '未知错误'}`
    saveState.value = 'error'
    notify(storageError.value, 'error', 5200)
  } finally {
    if (savePromise === operation) savePromise = null
  }

  if (ok) {
    savedRevision = Math.max(savedRevision, revision)
    storageError.value = ''
    saveState.value = savedRevision === editRevision ? 'saved' : 'dirty'
    docs.value.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    if (saveState.value === 'dirty' && !saveTimer) {
      saveTimer = window.setTimeout(() => {
        saveTimer = null
        void persistActive()
      }, 120)
    }
    if (announce && savedRevision === editRevision) notify('草稿已保存到此浏览器', 'success', 2200)
  }
  return ok
}

async function flushSave(options) {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (savePromise) await savePromise.catch(() => {})
  if (savedRevision === editRevision && saveState.value === 'saved') return true
  return persistActive(options)
}

async function loadAssetUrls(doc) {
  const revision = ++previewAssetRevision
  const next = new Map()
  if (doc?.assets?.length && storageReady.value) {
    for (const asset of doc.assets) {
      try {
        const blob = await getAssetBlob(asset.id)
        if (revision !== previewAssetRevision) {
          for (const url of next.values()) URL.revokeObjectURL(url)
          return
        }
        if (blob) next.set(asset.name, URL.createObjectURL(blob))
      } catch { /* a missing attachment renders a placeholder */ }
    }
  }
  if (revision !== previewAssetRevision) {
    for (const url of next.values()) URL.revokeObjectURL(url)
    return
  }
  const old = assetUrls.value
  assetUrls.value = next
  for (const url of old.values()) URL.revokeObjectURL(url)
}

function clearAssetUrls() {
  previewAssetRevision += 1
  const old = assetUrls.value
  assetUrls.value = new Map()
  for (const url of old.values()) URL.revokeObjectURL(url)
}

async function init() {
  try {
    const loaded = await listDocuments()
    storageReady.value = true
    // Remove only untouched default samples left by earlier releases.
    const remaining = []
    for (const doc of loaded) {
      if (isUntouchedDefaultSample(doc)) {
        try { await deleteDocument(doc.id) } catch { /* never hide or alter user drafts */ }
      } else {
        remaining.push(doc)
      }
    }
    if (remaining.length === 0) {
      const blank = createBlankDocument()
      await saveDocument(blank)
      remaining.push(blank)
    }
    docs.value = remaining
    let remembered = ''
    try { remembered = localStorage.getItem(ACTIVE_DOC_KEY) || '' } catch { /* ignore */ }
    activeId.value = remaining.some((doc) => doc.id === remembered) ? remembered : remaining[0].id
    resetSaveTracking('saved')
    await loadAssetUrls(activeDoc.value)
  } catch (error) {
    storageReady.value = false
    storageError.value = `本地存储不可用：${error.message || '未知错误'}。当前只能临时编辑，请导出源文件保存内容。`
    const fallback = createBlankDocument()
    docs.value = [fallback]
    activeId.value = fallback.id
    resetSaveTracking('error')
    clearAssetUrls()
  } finally {
    initialized.value = true
  }
}

function updateField(field, value) {
  if (!activeDoc.value) return
  activeDoc.value[field] = value
  markDirty()
}

function updateMarkdown(value) {
  if (!activeDoc.value || activeDoc.value.markdown === value) return
  activeDoc.value.markdown = value
  markDirty()
}

async function selectDocument(id) {
  if (!activeDoc.value) {
    activeId.value = id
    resetSaveTracking('saved')
    await loadAssetUrls(activeDoc.value)
    sidebarOpen.value = false
    return
  }
  if (id === activeId.value) {
    sidebarOpen.value = false
    return
  }
  const saved = await flushSave()
  if (storageReady.value && !saved) return
  if (!docs.value.some((doc) => doc.id === id)) return
  activeId.value = id
  resetSaveTracking(storageReady.value ? 'saved' : 'error')
  cursor.value = { line: 1, column: 1 }
  sidebarOpen.value = false
  await loadAssetUrls(activeDoc.value)
}

async function createNewDocument() {
  const saved = await flushSave()
  if (storageReady.value && !saved) return
  const doc = createBlankDocument()
  docs.value.unshift(doc)
  activeId.value = doc.id
  editRevision = 1
  savedRevision = 0
  saveState.value = 'dirty'
  cursor.value = { line: 1, column: 1 }
  sidebarOpen.value = false
  await loadAssetUrls(doc)
  if (storageReady.value) await persistActive()
  await nextTick()
  document.querySelector('[data-testid="doc-title"]')?.focus()
}

async function removeActiveDocument() {
  const doc = activeDoc.value
  if (!doc) return
  const title = doc.title?.trim() || '未命名文章'
  if (!window.confirm(`确定删除草稿「${title}」吗？此操作无法撤销。`)) return
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (savePromise) await savePromise.catch(() => {})
  if (storageReady.value) {
    try {
      await deleteDocument(doc.id)
    } catch (error) {
      notify(`删除草稿失败：${error.message || '未知错误'}`, 'error', 4800)
      return
    }
  }
  docs.value = docs.value.filter((item) => item.id !== doc.id)
  if (docs.value.length > 0) {
    activeId.value = docs.value[0].id
    resetSaveTracking(storageReady.value ? 'saved' : 'error')
    cursor.value = { line: 1, column: 1 }
    await loadAssetUrls(docs.value[0])
  } else {
    activeId.value = ''
    resetSaveTracking('saved')
    clearAssetUrls()
  }
  sidebarOpen.value = false
  notify(`已删除草稿「${title}」`, 'info', 2600)
}

async function handleImportFile(file) {
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('文件超过 5 MB，请确认它是一篇 Markdown 文章')
    const saved = await flushSave()
    if (storageReady.value && !saved) return
    const text = await file.text()
    const imported = parseMarkdownFile(text, file.name)
    docs.value.unshift(imported)
    activeId.value = imported.id
    editRevision = 1
    savedRevision = 0
    saveState.value = 'dirty'
    cursor.value = { line: 1, column: 1 }
    sidebarOpen.value = false
    await loadAssetUrls(imported)
    if (storageReady.value) {
      const ok = await persistActive()
      if (ok) notify(`已导入「${imported.title}」为新草稿`, 'success', 3000)
    } else {
      notify('已导入为当前内存草稿；本地存储不可用，请及时导出源文件。', 'info', 4600)
    }
  } catch (error) {
    notify(`导入失败：${error.message || '无法读取文件'}`, 'error', 5000)
  }
}

function handleDownloadMarkdown() {
  const doc = activeDoc.value
  if (!doc) return
  try {
    const source = serializeMarkdown(doc)
    const filename = `${exportBaseName(doc.title)}.md`
    downloadBlob(new Blob([source], { type: 'text/markdown;charset=utf-8' }), filename)
    if (doc.assets?.length) {
      notify('已导出 Markdown 源文件。图片附件不包含在单个 .md 中，请使用「导出文章」下载含图片 ZIP。', 'info', 5200)
    } else {
      notify(`已导出 ${filename}，可随时导入继续编辑。`, 'success', 3000)
    }
  } catch (error) {
    notify(`导出源文件失败：${error.message || '未知错误'}`, 'error')
  }
}

async function handleImageFiles({ files, pos }) {
  const doc = activeDoc.value
  if (!doc) return
  if (!storageReady.value) {
    notify('本地存储不可用，当前无法把图片附加到草稿。', 'error', 4200)
    return
  }
  let insertPos = Math.min(Math.max(0, pos), doc.markdown.length)
  let inserted = 0
  for (const file of files) {
    const extension = IMAGE_TYPES[file.type]
    if (!extension) {
      notify(`不支持 ${file.name}，请使用 PNG、JPG、GIF、WebP 或 AVIF 图片。`, 'error', 3600)
      continue
    }
    if (file.size > MAX_IMAGE_BYTES) {
      notify(`${file.name} 超过 8 MB，请压缩后再插入。`, 'error', 3600)
      continue
    }
    const name = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`
    try {
      await saveAssetBlob(doc.id, name, file)
    } catch (error) {
      notify(`保存图片失败：${error.message || '未知错误'}`, 'error', 4200)
      continue
    }
    doc.assets.push({ id: name, name, type: file.type, size: file.size })
    const alt = file.name.replace(/\.[^.]+$/, '').replace(/[\r\n[\]\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '图片'
    const prefix = insertPos > 0 ? '\n\n' : ''
    const snippet = `${prefix}![${alt}](images/${name})\n`
    editorRef.value?.insertAt(insertPos, snippet)
    insertPos += snippet.length
    inserted += 1
  }
  if (inserted > 0) {
    markDirty()
    await loadAssetUrls(doc)
    notify(`已插入 ${inserted} 张图片，随草稿保存在此浏览器。`, 'success', 3000)
  }
}

function handlePreviewLink(href) {
  if (!href || href === '#preview') return
  notify('预览中的站内链接已禁用，导出文档后可正常访问。', 'info', 2800)
}

async function openPublish() {
  if (!activeDoc.value) return
  await flushSave()
  publishOpen.value = true
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error || new Error('无法读取图片数据'))
    reader.readAsDataURL(blob)
  })
}

async function loadAssetDataUrls(doc) {
  const dataUrls = new Map()
  if (!doc.assets?.length) return dataUrls
  if (!storageReady.value) throw new Error('本地存储不可用，无法读取图片附件')
  for (const asset of doc.assets) {
    try {
      const blob = await getAssetBlob(asset.id)
      if (blob) dataUrls.set(asset.name, await blobToDataUrl(blob))
    } catch { /* missing blobs are reported by the exporter below */ }
  }
  return dataUrls
}

async function loadReferencedAssetBytes(doc, neededNames) {
  const blobs = new Map()
  if (neededNames.length === 0) return blobs
  if (!storageReady.value) throw new Error('本地存储不可用，无法读取图片附件')
  for (const name of neededNames) {
    const asset = doc.assets.find((item) => item.name === name)
    if (!asset) throw new Error(`找不到图片 ${name} 的附件记录`)
    const blob = await getAssetBlob(asset.id)
    if (!blob) throw new Error(`图片 ${name} 的数据不在浏览器中`)
    blobs.set(name, new Uint8Array(await blob.arrayBuffer()))
  }
  return blobs
}

function finishDownload(filename, blob, message) {
  downloadBlob(blob, filename)
  notify(message, 'success', 4800)
}

async function exportMarkdownDocument(doc, imageMode) {
  if (imageMode === 'zip') {
    const planned = buildMarkdownExport(doc, { imageMode: 'external' })
    const blobs = await loadReferencedAssetBytes(doc, planned.usedAssets)
    const result = downloadMarkdownZip(doc, blobs)
    if (result.missingImages.length > 0) throw new Error(`缺少图片：${result.missingImages.join('、')}`)
    notify(`已下载 ${result.filename}，解压后包含 Markdown 与 images/ 图片目录。`, 'success', 4800)
    return
  }
  const options = imageMode === 'none'
    ? { imageMode: 'omit' }
    : { imageMode: 'embed', assetDataUrls: await loadAssetDataUrls(doc) }
  const result = buildMarkdownExport(doc, options)
  if (result.missingImages.length > 0) throw new Error(`缺少图片：${result.missingImages.join('、')}`)
  const messages = {
    none: `${result.filename} 已导出为不带图片的 Markdown 版本。`,
    embed: `${result.filename} 已导出，本地图片已用 Base64 内嵌到文件中。`,
  }
  finishDownload(result.filename, new Blob([result.content], { type: 'text/markdown;charset=utf-8' }), messages[imageMode])
}

async function exportHtmlDocument(doc, imageMode) {
  if (imageMode === 'zip') {
    const planned = buildExportHtml(doc, { imageMode: 'external' })
    const blobs = await loadReferencedAssetBytes(doc, planned.usedAssets)
    const result = downloadPublishZip(doc, blobs)
    if (result.missingImages.length > 0) throw new Error(`缺少图片：${result.missingImages.join('、')}`)
    notify(`已下载 ${result.filename}，解压后 HTML 与同名资源目录可直接一起使用。`, 'success', 4800)
    return
  }
  const options = imageMode === 'none'
    ? { imageMode: 'omit' }
    : { imageMode: 'embed', assetDataUrls: await loadAssetDataUrls(doc) }
  const result = buildExportHtml(doc, options)
  if (result.missingImages.length > 0) throw new Error(`缺少图片：${result.missingImages.join('、')}`)
  const filename = `${result.baseName}.html`
  const messages = {
    none: `${filename} 已导出为不带图片的 HTML 版本。`,
    embed: `${filename} 已导出，本地图片已用 Base64 内嵌到单个 HTML 文件中。`,
  }
  finishDownload(filename, new Blob([result.html], { type: 'text/html;charset=utf-8' }), messages[imageMode])
}

async function exportPdfDocument(doc) {
  const { createDocumentPdf } = await import('./core/pdfExport.js')
  const assetDataUrls = await loadAssetDataUrls(doc)
  const { blob, filename, pages } = await createDocumentPdf(doc, { assetDataUrls })
  finishDownload(filename, blob, `${filename} 已导出（A4 · ${pages} 页）。`)
}

async function handleExport({ format, imageMode }) {
  const doc = activeDoc.value
  if (!doc || exportBusy.value) return
  exportBusy.value = true
  try {
    if (format === 'pdf') await exportPdfDocument(doc)
    else if (format === 'markdown') await exportMarkdownDocument(doc, imageMode)
    else await exportHtmlDocument(doc, imageMode)
  } catch (error) {
    notify(`导出 ${format.toUpperCase()} 失败：${error.message || '未知错误'}`, 'error', 5600)
  } finally {
    exportBusy.value = false
  }
}

async function saveNow() {
  const before = saveState.value
  const ok = await flushSave({ announce: true })
  if (!ok && before !== 'error') notify('保存没有完成，请稍后重试。', 'error', 3600)
}

function handleGlobalKeydown(event) {
  const modifier = event.ctrlKey || event.metaKey
  if (modifier && !event.altKey && event.key.toLowerCase() === 's') {
    event.preventDefault()
    void saveNow()
  } else if (event.key === 'Escape' && !publishOpen.value) {
    if (isMaximized.value) isMaximized.value = false
    else if (sidebarOpen.value) sidebarOpen.value = false
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden' && activeDoc.value && savedRevision !== editRevision) {
    void persistActive()
  }
}

function handleBeforeUnload(event) {
  if ((activeDoc.value && savedRevision !== editRevision) || savePromise) {
    event.preventDefault()
    event.returnValue = ''
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('beforeunload', handleBeforeUnload)
  void init()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  if (saveTimer) clearTimeout(saveTimer)
  if (isMaximized.value) document.body.style.overflow = ''
  clearAssetUrls()
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand-group">
        <button
          type="button"
          class="btn btn-icon btn-ghost menu-button"
          aria-label="打开草稿库"
          title="打开草稿库"
          data-testid="open-sidebar"
          @click="sidebarOpen = true"
        >
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h11"/></svg>
        </button>
        <a class="brand" href="../index.html" aria-label="返回工具箱">
          <span class="brand-mark" aria-hidden="true"></span>
          <span class="brand-name">沫友乾</span>
          <span class="brand-slash">/</span>
          <span class="brand-muted">工具箱</span>
          <span class="brand-slash">/</span>
          <span class="brand-current">Markdown 写作台</span>
        </a>
      </div>
      <div class="topbar-right">
        <button
          type="button"
          class="btn btn-icon btn-ghost theme-toggle"
          :aria-label="theme === 'light' ? '切换到深色主题' : '切换到浅色主题'"
          :title="theme === 'light' ? '切换到深色主题' : '切换到浅色主题'"
          data-testid="theme-toggle"
          @click="toggleTheme"
        >
          <svg v-if="theme === 'light'" class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
          <svg v-else class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
        </button>
      </div>
    </header>

    <section class="hero-row">
      <div class="hero-copy">
        <div class="eyebrow">Local-first Markdown studio</div>
        <h1 class="writer-title" data-testid="writer-title">Markdown 写作台</h1>
        <p>专注写作、实时预览与独立导出。草稿与图片只保存在当前浏览器，默认使用简洁的纯白 Markdown 预览。</p>
      </div>
      <div class="hero-actions">
        <button type="button" class="btn save-button" :class="{ saving: saveState === 'saving' }" data-testid="save-now" @click="saveNow">
          <svg v-if="saveState !== 'saving'" class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h11l3 3v12H5zM8 4.5v5h7v-5M8.5 15h7"/></svg>
          <span v-else class="save-spinner" aria-hidden="true"></span>
          {{ saveLabel }}
        </button>
        <button type="button" class="btn btn-primary export-button" :disabled="!activeDoc" data-testid="open-publish" @click="openPublish">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M8 10.5l4 4 4-4M5 19.5h14"/></svg>
          导出文章
        </button>
      </div>
    </section>

    <div v-if="storageError" class="storage-alert" role="alert">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 3.5 19h17zM12 9v4.5M12 16.5v.2"/></svg>
      <span>{{ storageError }}</span>
    </div>

    <Transition name="fade">
      <div v-if="sidebarOpen" class="sidebar-backdrop" aria-hidden="true" @click="sidebarOpen = false"></div>
    </Transition>

    <div class="workspace">
      <DraftSidebar
        :open="sidebarOpen"
        :docs="docs"
        :active-id="activeId"
        @close="sidebarOpen = false"
        @select="selectDocument"
        @create="createNewDocument"
        @delete="removeActiveDocument"
        @import-file="handleImportFile"
        @download-md="handleDownloadMarkdown"
      />

      <section v-if="initialized && activeDoc" class="studio" :class="`mode-${viewMode}`">
        <DocumentTitle
          :title="activeDoc.title"
          @update:title="updateField('title', $event)"
        />

        <section class="composer" :class="{ maximized: isMaximized }" aria-label="Markdown 编辑与预览">
          <div class="composer-bar">
            <div class="mode-tabs" role="group" aria-label="工作区视图">
              <button
                v-for="mode in modeOptions"
                :key="mode.key"
                type="button"
                class="mode-tab"
                :class="{ active: viewMode === mode.key, 'split-only': mode.key === 'split' }"
                :aria-pressed="viewMode === mode.key"
                :data-mode="mode.key"
                @click="viewMode = mode.key"
              >
                {{ mode.label }}
              </button>
            </div>
            <div class="composer-right">
              <div v-if="viewMode === 'split'" class="sync-controls" role="group" aria-label="分栏辅助开关">
                <button
                  type="button"
                  class="switch-control"
                  role="switch"
                  :aria-checked="syncScroll"
                  title="编辑区与实时预览同步滚动"
                  data-testid="sync-scroll-toggle"
                  @click="syncScroll = !syncScroll"
                >
                  <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
                  <span>同步滚动</span>
                </button>
                <button
                  type="button"
                  class="switch-control"
                  role="switch"
                  :aria-checked="highlightEnabled"
                  title="在实时预览中高亮当前编辑行对应的内容"
                  data-testid="highlight-toggle"
                  @click="highlightEnabled = !highlightEnabled"
                >
                  <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
                  <span>高亮编辑行</span>
                </button>
              </div>
              <div class="composer-meta">
                <span class="live-indicator"><span aria-hidden="true"></span>独立文档预览</span>
                <span class="composer-stats">{{ statsLabel }}</span>
              </div>
              <button
                type="button"
                class="btn btn-ghost maximize-button"
                :aria-label="isMaximized ? '还原编辑区域' : '最大化编辑区域'"
                :aria-pressed="isMaximized"
                :title="isMaximized ? '还原编辑区域 (Esc)' : '最大化编辑区域'"
                data-testid="toggle-maximize"
                @click="toggleMaximized"
              >
                <svg v-if="!isMaximized" class="icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M8.5 3.5h-5v5M20.5 8.5v-5h-5M3.5 15.5v5h5M15.5 20.5h5v-5"/>
                </svg>
                <svg v-else class="icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3.5 8.5h5v-5M20.5 8.5h-5v-5M8.5 20.5v-5h-5M15.5 20.5v-5h5"/>
                </svg>
                <span>{{ isMaximized ? '还原' : '最大化' }}</span>
              </button>
            </div>
          </div>

          <div class="panes">
            <section class="pane editor-pane" aria-label="Markdown 编辑">
              <div class="pane-head">
                <div class="pane-title"><span class="pane-symbol">#</span> Markdown <span class="pane-note">源码编辑</span></div>
                <span class="pane-badge">EDITOR</span>
              </div>
              <MarkdownEditor
                ref="editorRef"
                :model-value="activeDoc.markdown"
                placeholder="从这里开始写 Markdown…"
                @update:model-value="updateMarkdown"
                @save="saveNow"
                @image-files="handleImageFiles"
                @cursor="cursor = $event"
                @scroll="handleEditorScroll"
              />
            </section>

            <section class="pane preview-pane" aria-label="实时预览">
              <div class="pane-head">
                <div class="pane-title"><span class="pane-live" aria-hidden="true"></span> 实时预览 <span class="pane-note">{{ theme === 'light' ? '纯白简洁排版' : '深色简洁排版' }}</span></div>
                <span class="pane-badge preview-badge">LIVE</span>
              </div>
              <div class="preview-body" :style="{ background: previewSurfaceColor }">
                <ArticlePreview
                  ref="previewRef"
                  :html="previewOutput.html"
                  @preview-link="handlePreviewLink"
                  @scroll="handlePreviewScroll"
                />
              </div>
            </section>
          </div>
        </section>

        <div class="statusbar">
          <div class="status-left">
            <span class="save-status" :class="saveState" data-testid="save-status">
              <span class="status-dot" aria-hidden="true"></span>{{ saveLabel }}
            </span>
            <span class="status-separator" aria-hidden="true"></span>
            <span>第 {{ cursor.line }} 行，第 {{ cursor.column }} 列</span>
            <span class="status-optional">{{ statsLabel }}</span>
          </div>
          <div class="status-right">
            <span class="status-optional">Ctrl + S 保存</span>
            <span class="status-optional">草稿存于此浏览器</span>
          </div>
        </div>
      </section>

      <section v-else-if="initialized" class="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg class="icon" viewBox="0 0 24 24"><path d="M6.5 4.5h8l3 3v12h-11zM14 4.5v3.5h3.5M9 11.5l2 2 4-4.5M9 17h6"/></svg>
        </div>
        <h2>草稿库是空的</h2>
        <p>新建一篇 Markdown 文章，或者导入已有的 .md 文件继续写作。</p>
        <button type="button" class="btn btn-primary" @click="createNewDocument">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          新建第一篇文章
        </button>
      </section>

      <section v-else class="loading-state" aria-live="polite">
        <span class="loading-ring" aria-hidden="true"></span>
        正在载入本地草稿…
      </section>
    </div>

    <footer class="app-footer">
      <span>© {{ currentYear }} 沫友乾 · Markdown 写作台</span>
      <span>本地优先 · 无需登录 · 纯静态部署</span>
    </footer>

    <PublishDialog
      :open="publishOpen"
      :doc="activeDoc"
      :missing-images="previewOutput.missingImages"
      :local-image-count="localImageCount"
      :export-busy="exportBusy"
      @close="publishOpen = false"
      @export="handleExport"
    />

    <div class="toast-region" aria-live="polite" aria-atomic="false">
      <TransitionGroup name="toast">
        <div v-for="toast in toasts" :key="toast.id" class="toast" :class="`toast-${toast.type}`" role="status">
          <span class="toast-dot" aria-hidden="true"></span>
          <span>{{ toast.message }}</span>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  z-index: 1;
  width: min(1560px, 100%);
  min-height: 100vh;
  margin: 0 auto;
  padding: 26px clamp(16px, 3vw, 40px) 28px;
  display: flex;
  flex-direction: column;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--line);
}

.brand-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.menu-button {
  display: none;
  flex: 0 0 auto;
  color: var(--muted);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.045em;
  white-space: nowrap;
}

.brand-mark {
  flex: 0 0 auto;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent-strong);
  box-shadow: 0 0 0 4px var(--accent-soft);
}

.brand-slash { color: var(--faint); font-weight: 400; }
.brand-muted { color: var(--muted); font-weight: 450; letter-spacing: 0.06em; }
.brand-current { color: var(--accent); font-weight: 550; letter-spacing: 0.035em; overflow: hidden; text-overflow: ellipsis; }

.topbar-right {
  display: flex;
  align-items: center;
  gap: 24px;
  flex: 0 0 auto;
}

.theme-toggle { color: var(--muted); }

.hero-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px;
  padding: 28px 0 22px;
}

.hero-copy { min-width: 0; }

.eyebrow {
  margin-bottom: 8px;
  color: var(--accent);
  font-size: 0.64rem;
  font-weight: 650;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}

.hero-copy h1 {
  margin: 0 0 8px;
  font-size: clamp(1.65rem, 3vw, 2.15rem);
  font-weight: 680;
  letter-spacing: -0.025em;
  line-height: 1.15;
}

.writer-title {
  align-self: flex-start;
  cursor: default;
  user-select: none;
  -webkit-user-select: none;
}

.hero-copy p {
  max-width: 68ch;
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
  line-height: 1.7;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 9px;
  flex: 0 0 auto;
  padding-bottom: 2px;
}

.save-button,
.export-button {
  min-height: 40px;
  padding-left: 15px;
  padding-right: 16px;
}

.export-button { min-width: 122px; }

.save-spinner {
  width: 14px;
  height: 14px;
  border: 1.5px solid var(--line-strong);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

.storage-alert {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-bottom: 14px;
  padding: 11px 14px;
  border: 1px solid var(--warning-line);
  border-radius: 11px;
  background: var(--warning-soft);
  color: var(--warning);
  font-size: 0.8rem;
  line-height: 1.65;
}

.storage-alert .icon { width: 16px; height: 16px; margin-top: 2px; }

.workspace {
  display: grid;
  grid-template-columns: clamp(236px, 20vw, 272px) minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
  flex: 1;
}

.sidebar-backdrop {
  position: fixed;
  inset: 0;
  z-index: 55;
  display: none;
  background: var(--overlay);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}

.studio {
  display: flex;
  flex-direction: column;
  gap: 13px;
  min-width: 0;
}

.composer {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
  box-shadow: 0 18px 54px rgba(0, 0, 0, 0.09);
}

.composer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.composer-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px 14px;
  margin-left: auto;
}

.sync-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.switch-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 29px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-size: 0.71rem;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.18s, background 0.18s, border-color 0.18s;
}

.switch-control:hover {
  border-color: var(--line);
  background: var(--fill);
  color: var(--text);
}

.switch-control[aria-checked="true"] { color: var(--text); }

.switch-track {
  position: relative;
  flex: 0 0 auto;
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background: var(--line-strong);
  transition: background 0.2s var(--ease);
}

.switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--bg-elevated);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
  transition: transform 0.2s var(--ease);
}

.switch-control[aria-checked="true"] .switch-track { background: var(--accent-strong); }
.switch-control[aria-checked="true"] .switch-thumb { transform: translateX(12px); }

.maximize-button {
  min-height: 30px;
  padding: 4px 9px;
  border-color: transparent;
  color: var(--muted);
  font-size: 0.72rem;
}

.maximize-button:hover {
  color: var(--text);
  border-color: var(--line);
}

.maximize-button .icon { width: 14px; height: 14px; }

.mode-tabs {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--input-bg);
}

.mode-tab {
  min-width: 49px;
  padding: 4px 11px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: 0.76rem;
  font-weight: 550;
  line-height: 1.5;
  cursor: pointer;
  transition: color 0.18s, background 0.18s, box-shadow 0.18s;
}

.mode-tab:hover { color: var(--text); }

.mode-tab.active {
  background: var(--surface-strong);
  color: var(--text);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}

.composer-meta {
  display: flex;
  align-items: center;
  gap: 14px;
  color: var(--faint);
  font-size: 0.72rem;
  white-space: nowrap;
}

.live-indicator {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
}

.live-indicator > span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent-strong);
  animation: pulse 2.8s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}

.composer-stats { font-family: var(--mono); font-size: 0.68rem; }

.panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  height: clamp(580px, 64vh, 710px);
  min-height: 580px;
}

.pane {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.editor-pane { border-right: 1px solid var(--line); }

.pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  height: 41px;
  flex: 0 0 auto;
  padding: 0 15px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.pane-title {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  color: var(--text);
  font-size: 0.78rem;
  font-weight: 620;
  letter-spacing: 0.015em;
}

.pane-symbol { color: var(--accent-strong); font-family: var(--mono); font-weight: 600; }

.pane-live {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent-strong);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.pane-note {
  margin-left: 2px;
  color: var(--faint);
  font-size: 0.69rem;
  font-weight: 400;
  letter-spacing: 0.01em;
}

.pane-badge {
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--faint);
  font-family: var(--mono);
  font-size: 0.58rem;
  letter-spacing: 0.1em;
}

.preview-badge { color: var(--accent); border-color: var(--accent-line); }

.editor-pane :deep(.editor-shell) { flex: 1; min-height: 0; }
.preview-body { flex: 1; min-height: 0; background: var(--editor-bg); }

.composer.maximized {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  flex-direction: column;
  border: 0;
  border-radius: 0;
  background: var(--bg-elevated);
  box-shadow: none;
}

.composer.maximized .composer-bar { flex: 0 0 auto; }

.composer.maximized .panes {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.composer.maximized .editor-pane :deep(.editor-host),
.composer.maximized .editor-pane :deep(.editor-host .cm-editor),
.composer.maximized .editor-pane :deep(.editor-host .cm-scroller) {
  min-height: 0;
}

.studio.mode-edit .panes,
.studio.mode-preview .panes { grid-template-columns: minmax(0, 1fr); }
.studio.mode-edit .preview-pane,
.studio.mode-preview .editor-pane { display: none; }
.studio.mode-edit .editor-pane { border-right: 0; }

.statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  min-height: 24px;
  padding: 0 4px;
  color: var(--faint);
  font-size: 0.7rem;
  line-height: 1.5;
}

.status-left,
.status-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 13px;
}

.status-right { gap: 19px; }

.save-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent-strong);
}

.save-status.dirty .status-dot { background: var(--warning); }
.save-status.error { color: var(--danger); }
.save-status.error .status-dot { background: var(--danger); }
.save-status.saving .status-dot { animation: pulse 0.9s ease-in-out infinite; }
.status-separator { width: 1px; height: 10px; background: var(--line-strong); }

.empty-state,
.loading-state {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 520px;
  padding: 44px 20px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
  text-align: center;
}

.empty-icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  margin-bottom: 18px;
  border: 1px solid var(--accent-line);
  border-radius: 16px;
  background: var(--accent-soft);
  color: var(--accent);
}

.empty-icon .icon { width: 25px; height: 25px; }
.empty-state h2 { margin: 0 0 7px; font-size: 1.15rem; font-weight: 650; }
.empty-state p { max-width: 48ch; margin: 0 0 21px; color: var(--muted); font-size: 0.86rem; line-height: 1.75; }
.loading-state { flex-direction: row; gap: 11px; color: var(--muted); font-size: 0.86rem; }

.loading-ring {
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--line-strong);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.app-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  padding-top: 21px;
  color: var(--faint);
  font-size: 0.7rem;
  letter-spacing: 0.02em;
}

.toast-region {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 200;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  width: min(390px, calc(100vw - 32px));
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  max-width: 100%;
  padding: 11px 14px;
  border: 1px solid var(--line-strong);
  border-radius: 11px;
  background: var(--bg-elevated);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.2);
  color: var(--text);
  font-size: 0.8rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.toast-dot {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--muted);
}

.toast-success { border-color: var(--accent-line); }
.toast-success .toast-dot { background: var(--accent-strong); }
.toast-error { border-color: var(--danger-line); }
.toast-error .toast-dot { background: var(--danger); }

.toast-enter-active,
.toast-leave-active { transition: opacity 0.22s ease, transform 0.26s var(--ease); }
.toast-enter-from,
.toast-leave-to { opacity: 0; transform: translateY(8px); }
.toast-move { transition: transform 0.24s var(--ease); }

.fade-enter-active,
.fade-leave-active { transition: opacity 0.22s ease; }
.fade-enter-from,
.fade-leave-to { opacity: 0; }

@media (max-width: 1080px) {
  .workspace { grid-template-columns: minmax(0, 1fr); }
  .menu-button { display: inline-flex; }
  .sidebar-backdrop { display: block; }
}

@media (max-width: 820px) {
  .composer-stats { display: none; }
  .sync-controls { display: none; }
  .studio.mode-split .panes { grid-template-columns: minmax(0, 1fr); }
  .studio.mode-split .preview-pane { display: none; }
  .studio.mode-split .editor-pane { border-right: 0; }
  .split-only { display: none; }
  .panes { height: 620px; min-height: 620px; }
  .editor-pane { min-height: 0; }
  .preview-body { min-height: 0; }
  .editor-pane :deep(.editor-host),
  .editor-pane :deep(.editor-host .cm-editor),
  .editor-pane :deep(.editor-host .cm-scroller) { min-height: 0; }
  .editor-pane :deep(.editor-host .cm-content) { min-height: 390px; }
}

@media (max-width: 680px) {
  .app-shell { padding: 18px 12px 22px; }
  .topbar { padding-bottom: 14px; gap: 8px; }
  .brand { gap: 7px; font-size: 0.82rem; letter-spacing: 0.025em; }
  .brand-muted, .brand-current { display: none; }
  .brand-name + .brand-slash { display: none; }
  .topbar-right { gap: 10px; }
  .hero-row { flex-direction: column; align-items: stretch; gap: 16px; padding: 22px 0 17px; }
  .hero-copy p { font-size: 0.84rem; }
  .hero-actions { width: 100%; }
  .hero-actions .btn { flex: 1; }
  .composer-bar { padding: 7px 9px; }
  .composer-meta { font-size: 0.68rem; gap: 8px; }
  .pane-badge { display: none; }
  .pane-head { padding: 0 12px; }
  .statusbar { padding: 0 1px; }
  .status-right { display: none; }
  .status-optional { display: none; }
  .app-footer { justify-content: center; text-align: center; gap: 5px; padding-top: 17px; }
  .toast-region { right: 16px; bottom: 16px; }
}
</style>
