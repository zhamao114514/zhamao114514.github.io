<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { indentWithTab } from '@codemirror/commands'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorState, Prec } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { tags } from '@lezer/highlight'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '从这里开始写 Markdown…' },
})

const emit = defineEmits(['update:modelValue', 'save', 'image-files', 'cursor', 'scroll'])

const host = ref(null)
const fileInput = ref(null)
let view = null
let scroller = null
let ignoredScrollTop = null
let ignoredScrollTimer = null

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'transparent',
    color: 'var(--text)',
    fontSize: '14px',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'var(--mono)',
    lineHeight: '1.8',
  },
  '.cm-content': {
    minHeight: '440px',
    padding: '16px 0 32px',
    caretColor: 'var(--editor-caret)',
  },
  '.cm-line': { padding: '0 16px 0 8px' },
  '.cm-gutters': {
    paddingTop: '16px',
    border: 'none',
    backgroundColor: 'transparent',
    color: 'var(--editor-gutter)',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '38px',
    padding: '0 8px 0 10px',
    fontSize: '12px',
  },
  '.cm-activeLine': { backgroundColor: 'var(--editor-active)' },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--editor-active-gutter)',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--editor-caret)',
    borderLeftWidth: '2px',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'var(--editor-selection) !important',
  },
  '.cm-placeholder': { color: 'var(--faint)', fontStyle: 'normal' },
  '.cm-foldGutter': { color: 'var(--editor-gutter)' },
  '.cm-panels': { backgroundColor: 'var(--bg-elevated)', color: 'var(--text)' },
  '.cm-searchMatch': { backgroundColor: 'var(--accent-soft)' },
})

const markdownHighlight = HighlightStyle.define([
  { tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], color: 'var(--syntax-heading)', fontWeight: '700' },
  { tag: tags.strong, color: 'var(--syntax-heading)', fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--syntax-comment)' },
  { tag: tags.link, color: 'var(--syntax-link)', textDecoration: 'underline' },
  { tag: tags.url, color: 'var(--syntax-url)' },
  { tag: tags.monospace, color: 'var(--syntax-code)' },
  { tag: tags.quote, color: 'var(--syntax-quote)', fontStyle: 'italic' },
  { tag: tags.list, color: 'var(--syntax-property)' },
  { tag: [tags.meta, tags.contentSeparator], color: 'var(--syntax-meta)' },
  { tag: tags.keyword, color: 'var(--syntax-keyword)' },
  { tag: [tags.string, tags.regexp, tags.character], color: 'var(--syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--syntax-number)' },
  { tag: tags.comment, color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.className], color: 'var(--syntax-function)' },
  { tag: [tags.propertyName, tags.attributeName, tags.variableName], color: 'var(--syntax-property)' },
  { tag: [tags.tagName, tags.typeName], color: 'var(--syntax-tag)' },
  { tag: [tags.punctuation, tags.operator, tags.bracket], color: 'var(--syntax-punctuation)' },
])

const toolbar = [
  { key: 'bold', text: 'B', title: '加粗 (Ctrl+B)', style: 'bold' },
  { key: 'italic', text: 'I', title: '斜体 (Ctrl+I)', style: 'italic' },
  { key: 'h2', text: 'H2', title: '二级标题', style: 'mono' },
  { key: 'quote', text: '引用', title: '引用段落' },
  { key: 'inlineCode', text: '`”`', title: '行内代码', style: 'mono' },
  { key: 'link', text: '链接', title: '插入链接 (Ctrl+K)' },
  { key: 'bullet', text: '•', title: '无序列表' },
  { key: 'ordered', text: '1.', title: '有序列表', style: 'mono' },
  { key: 'task', text: '☑', title: '任务清单' },
  { key: 'codeBlock', text: '{ }', title: '代码块', style: 'mono' },
  { key: 'table', text: '表', title: '插入表格' },
  { key: 'image', text: '图', title: '插入本地图片' },
]

function emitCursor(editor) {
  const head = editor.state.selection.main.head
  const line = editor.state.doc.lineAt(head)
  emit('cursor', { line: line.number, column: head - line.from + 1 })
}

function scrollMetrics(element = scroller) {
  if (!element) return null
  const max = Math.max(0, element.scrollHeight - element.clientHeight)
  return {
    max,
    ratio: max > 0 ? Math.min(1, Math.max(0, element.scrollTop / max)) : 0,
  }
}

function handleEditorScroll(event) {
  const element = event.currentTarget
  if (ignoredScrollTop !== null && Math.abs(element.scrollTop - ignoredScrollTop) < 2) {
    ignoredScrollTop = null
    return
  }
  ignoredScrollTop = null
  const metrics = scrollMetrics(element)
  if (metrics) emit('scroll', { ratio: metrics.ratio })
}

function getScrollRatio() {
  return scrollMetrics()?.ratio ?? 0
}

/** Set from the preview side; ignore the scroll event caused by this assignment. */
function scrollToRatio(ratio) {
  if (!view || !scroller) return
  const metrics = scrollMetrics()
  if (!metrics || metrics.max <= 0) return
  const target = Math.min(1, Math.max(0, Number(ratio) || 0)) * metrics.max
  if (Math.abs(scroller.scrollTop - target) < 0.75) return
  ignoredScrollTop = target
  if (ignoredScrollTimer) clearTimeout(ignoredScrollTimer)
  ignoredScrollTimer = window.setTimeout(() => {
    ignoredScrollTop = null
    ignoredScrollTimer = null
  }, 200)
  scroller.scrollTop = target
}

function replaceSelection(prefix, suffix, placeholderText) {
  const editor = view
  if (!editor) return
  const { from, to } = editor.state.selection.main
  const selected = editor.state.sliceDoc(from, to)
  const inner = selected || placeholderText
  const insert = prefix + inner + suffix
  const anchor = from + prefix.length
  const head = anchor + inner.length
  editor.dispatch({
    changes: { from, to, insert },
    selection: selected ? { anchor: from + insert.length } : { anchor, head },
    scrollIntoView: true,
  })
  editor.focus()
}

function prefixLines(prefix) {
  const editor = view
  if (!editor) return
  const { from, to } = editor.state.selection.main
  const first = editor.state.doc.lineAt(from)
  const last = editor.state.doc.lineAt(to)
  const lines = []
  for (let number = first.number; number <= last.number; number += 1) {
    lines.push(editor.state.doc.line(number))
  }
  const targets = lines.filter((line) => line.text.trim() !== '')
  if (targets.length === 0) targets.push(first)
  const allPrefixed = targets.every((line) => line.text.startsWith(prefix))
  const changes = targets.map((line) => (
    allPrefixed
      ? { from: line.from, to: line.from + prefix.length, insert: '' }
      : { from: line.from, to: line.from, insert: prefix }
  ))
  editor.dispatch({ changes, scrollIntoView: true })
  editor.focus()
}

function formatBold() {
  replaceSelection('**', '**', '加粗文字')
}

function formatItalic() {
  replaceSelection('*', '*', '斜体文字')
}

function formatInlineCode() {
  replaceSelection('`', '`', '代码')
}

function formatLink() {
  replaceSelection('[', '](https://)', '链接文字')
}

function formatCodeBlock() {
  replaceSelection('```js\n', '\n```\n', '在这里输入代码')
}

function insertTable() {
  replaceSelection(
    '\n| 列 1 | 列 2 |\n| --- | --- |\n| ',
    ' | 内容 |\n',
    '内容',
  )
}

function openImagePicker() {
  fileInput.value?.click()
}

function runTool(key) {
  if (key === 'bold') formatBold()
  else if (key === 'italic') formatItalic()
  else if (key === 'h2') prefixLines('## ')
  else if (key === 'quote') prefixLines('> ')
  else if (key === 'inlineCode') formatInlineCode()
  else if (key === 'link') formatLink()
  else if (key === 'bullet') prefixLines('- ')
  else if (key === 'ordered') prefixLines('1. ')
  else if (key === 'task') prefixLines('- [ ] ')
  else if (key === 'codeBlock') formatCodeBlock()
  else if (key === 'table') insertTable()
  else if (key === 'image') openImagePicker()
}

function imageFiles(fileList) {
  return Array.from(fileList || []).filter((file) => file.type.startsWith('image/'))
}

function emitImages(files, pos) {
  const images = imageFiles(files)
  if (images.length === 0) return false
  emit('image-files', {
    files: images,
    pos: Number.isInteger(pos) ? pos : view?.state.selection.main.head ?? 0,
  })
  return true
}

function handleFilePick(event) {
  const files = Array.from(event.target.files || [])
  emitImages(files, view?.state.selection.main.head)
  event.target.value = ''
}

function insertAt(pos, text) {
  const editor = view
  if (!editor) return
  const from = Math.max(0, Math.min(pos, editor.state.doc.length))
  const insert = String(text)
  editor.dispatch({
    changes: { from, to: from, insert },
    selection: { anchor: from + insert.length },
    scrollIntoView: true,
  })
  editor.focus()
}

function focus() {
  view?.focus()
}

defineExpose({ insertAt, focus, getScrollRatio, scrollToRatio })

onMounted(() => {
  const extensions = [
    basicSetup,
    markdown(),
    EditorView.lineWrapping,
    editorTheme,
    syntaxHighlighting(markdownHighlight),
    placeholder(props.placeholder),
    EditorView.contentAttributes.of({
      'aria-label': 'Markdown 正文编辑区',
      spellcheck: 'false',
      autocapitalize: 'off',
    }),
    Prec.high(keymap.of([
      { key: 'Mod-s', preventDefault: true, run: () => { emit('save'); return true } },
      { key: 'Mod-b', preventDefault: true, run: () => { formatBold(); return true } },
      { key: 'Mod-i', preventDefault: true, run: () => { formatItalic(); return true } },
      { key: 'Mod-k', preventDefault: true, run: () => { formatLink(); return true } },
    ])),
    keymap.of([indentWithTab]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) emit('update:modelValue', update.state.doc.toString())
      if (update.docChanged || update.selectionSet) emitCursor(update.view)
    }),
    EditorView.domEventHandlers({
      paste(event, editor) {
        const files = imageFiles(event.clipboardData?.files)
        if (files.length === 0) return false
        event.preventDefault()
        emitImages(files, editor.state.selection.main.head)
        return true
      },
      dragover(event) {
        if (imageFiles(event.dataTransfer?.files).length === 0) return false
        event.preventDefault()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
        return true
      },
      drop(event, editor) {
        const files = imageFiles(event.dataTransfer?.files)
        if (files.length === 0) return false
        event.preventDefault()
        const pos = editor.posAtCoords({ x: event.clientX, y: event.clientY })
          ?? editor.state.selection.main.head
        emitImages(files, pos)
        return true
      },
    }),
  ]

  view = new EditorView({
    state: EditorState.create({
      doc: props.modelValue,
      extensions,
    }),
    parent: host.value,
  })
  scroller = view.scrollDOM
  scroller.addEventListener('scroll', handleEditorScroll, { passive: true })
  emitCursor(view)
})

watch(
  () => props.modelValue,
  (value) => {
    if (!view || value === view.state.doc.toString()) return
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
      selection: { anchor: 0 },
    })
    if (scroller) scroller.scrollTop = 0
    emitCursor(view)
  },
)

onBeforeUnmount(() => {
  scroller?.removeEventListener('scroll', handleEditorScroll)
  if (ignoredScrollTimer) clearTimeout(ignoredScrollTimer)
  view?.destroy()
  view = null
  scroller = null
})
</script>

<template>
  <div class="editor-shell">
    <div class="editor-toolbar" role="toolbar" aria-label="Markdown 格式工具">
      <button
        v-for="tool in toolbar"
        :key="tool.key"
        type="button"
        class="tool-btn"
        :class="tool.style ? `is-${tool.style}` : ''"
        :title="tool.title"
        :aria-label="tool.title"
        :data-tool="tool.key"
        @click="runTool(tool.key)"
      >
        {{ tool.text }}
      </button>
      <input
        ref="fileInput"
        class="sr-only"
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
        multiple
        tabindex="-1"
        aria-hidden="true"
        @change="handleFilePick"
      >
    </div>
    <div ref="host" class="editor-host" data-testid="markdown-editor"></div>
    <div class="editor-footnote">
      <span>Markdown 源码</span>
      <span>支持拖入或粘贴图片</span>
    </div>
  </div>
</template>

<style scoped>
.editor-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.editor-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.tool-btn {
  display: inline-grid;
  place-items: center;
  min-width: 31px;
  height: 29px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 550;
  line-height: 1;
  cursor: pointer;
  transition: color 0.18s, background 0.18s, border-color 0.18s;
}

.tool-btn:hover {
  border-color: var(--line);
  background: var(--fill);
  color: var(--text);
}

.tool-btn:active {
  background: var(--surface-strong);
}

.tool-btn.is-bold {
  font-weight: 800;
  font-size: 0.86rem;
}

.tool-btn.is-italic {
  font-family: Georgia, "Times New Roman", serif;
  font-style: italic;
  font-size: 0.96rem;
}

.tool-btn.is-mono {
  font-family: var(--mono);
  font-size: 0.71rem;
}

.editor-host {
  flex: 1;
  min-height: 480px;
  overflow: hidden;
  background: var(--editor-bg);
}

.editor-host :deep(.cm-editor) {
  height: 100%;
}

.editor-host :deep(.cm-scroller) {
  min-height: 480px;
}

.editor-footnote {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 15px;
  border-top: 1px solid var(--line);
  background: var(--surface);
  color: var(--faint);
  font-size: 0.7rem;
  letter-spacing: 0.02em;
}

@media (max-width: 620px) {
  .editor-toolbar {
    padding: 8px 9px;
    gap: 3px;
  }

  .tool-btn {
    min-width: 30px;
  }

  .editor-footnote {
    padding: 7px 12px;
  }

  .editor-footnote span:last-child {
    display: none;
  }
}
</style>
