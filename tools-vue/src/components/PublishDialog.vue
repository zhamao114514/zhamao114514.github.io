<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { exportBaseName } from '../core/article.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  doc: { type: Object, default: null },
  missingImages: { type: Array, default: () => [] },
  localImageCount: { type: Number, default: 0 },
  exportBusy: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'export'])
const dialog = ref(null)
const selectedFormat = ref('html')
const selectedImageMode = ref('embed')
let bodyOverflowBeforeOpen = null

const formats = [
  { key: 'markdown', label: 'Markdown', extension: '.md', description: '纯源码文本，可继续编辑' },
  { key: 'html', label: 'HTML', extension: '.html', description: '白底单文件，内联样式' },
  { key: 'pdf', label: 'PDF', extension: '.pdf', description: 'A4 分页，便于阅读打印' },
]
const imageModes = [
  { key: 'none', label: '不带图片版', description: '移除图片，仅保留文字' },
  { key: 'embed', label: '内嵌 Base64', description: '写入单个文件，无需图片目录' },
  { key: 'zip', label: '压缩包版', description: 'ZIP 同时包含文档与图片' },
]

const baseName = computed(() => exportBaseName(props.doc?.title))
const hasLocalImages = computed(() => props.localImageCount > 0)
const hasImageOptions = computed(() => (
  hasLocalImages.value && ['markdown', 'html'].includes(selectedFormat.value)
))
const usesLinkedImages = computed(() => (
  ['markdown', 'html'].includes(selectedFormat.value)
  && hasLocalImages.value
  && selectedImageMode.value !== 'none'
))
const blockedByMissing = computed(() => props.missingImages.length > 0 && usesLinkedImages.value)
const outputFilename = computed(() => {
  if (selectedFormat.value === 'pdf') return `${baseName.value}.pdf`
  if (hasLocalImages.value && selectedImageMode.value === 'zip') return `${baseName.value}.zip`
  return `${baseName.value}.${selectedFormat.value === 'markdown' ? 'md' : 'html'}`
})
const selectedImageLabel = computed(() => (
  imageModes.find((mode) => mode.key === selectedImageMode.value)?.label || ''
))
const actionLabel = computed(() => {
  if (props.exportBusy) return selectedFormat.value === 'pdf' ? '正在生成 PDF…' : '正在准备导出…'
  if (outputFilename.value.endsWith('.zip')) return '导出 ZIP 压缩包'
  return `导出 ${outputFilename.value.split('.').pop().toUpperCase()} 文件`
})

watch(
  () => props.open,
  async (open) => {
    if (open) {
      selectedFormat.value = 'html'
      selectedImageMode.value = 'embed'
      bodyOverflowBeforeOpen = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      await nextTick()
      dialog.value?.focus()
    } else if (bodyOverflowBeforeOpen !== null) {
      document.body.style.overflow = bodyOverflowBeforeOpen
      bodyOverflowBeforeOpen = null
    }
  },
  { immediate: true },
)

function closeDialog() {
  if (!props.exportBusy) emit('close')
}

function handleKey(event) {
  if (event.key === 'Escape' && props.open && !props.exportBusy) emit('close')
}

function chooseExport() {
  if (props.exportBusy || blockedByMissing.value) return
  emit('export', {
    format: selectedFormat.value,
    imageMode: selectedFormat.value === 'pdf' ? 'embed' : selectedImageMode.value,
  })
}

onMounted(() => window.addEventListener('keydown', handleKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKey)
  if (bodyOverflowBeforeOpen !== null) document.body.style.overflow = bodyOverflowBeforeOpen
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open && doc" class="modal-backdrop" @mousedown.self="closeDialog">
        <section
          ref="dialog"
          class="publish-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-title"
          tabindex="-1"
          data-testid="publish-dialog"
        >
          <header class="dialog-head">
            <div>
              <div class="dialog-eyebrow">EXPORT</div>
              <h2 id="publish-title">导出文档</h2>
              <p>选择文件格式与图片处理方式，全部在浏览器本地生成。</p>
            </div>
            <button type="button" class="btn btn-icon btn-ghost dialog-close" aria-label="关闭导出面板" :disabled="exportBusy" data-testid="close-publish" @click="closeDialog">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
            </button>
          </header>

          <div class="dialog-scroll">
            <div class="option-heading">
              <h3>文件格式</h3>
              <span>Markdown 源码、独立网页或 A4 PDF</span>
            </div>
            <div class="format-grid" role="radiogroup" aria-label="导出格式">
              <button
                v-for="format in formats"
                :key="format.key"
                type="button"
                class="format-option"
                :class="{ active: selectedFormat === format.key }"
                role="radio"
                :aria-checked="selectedFormat === format.key"
                :disabled="exportBusy"
                :data-testid="`format-${format.key}`"
                @click="selectedFormat = format.key"
              >
                <span class="format-ext">{{ format.extension }}</span>
                <strong>{{ format.label }}</strong>
                <small>{{ format.description }}</small>
              </button>
            </div>

            <div v-if="hasImageOptions" class="image-section">
              <div class="option-heading">
                <h3>图片处理</h3>
                <span>文中检测到 {{ localImageCount }} 张本地图片</span>
              </div>
              <div class="image-grid" role="radiogroup" aria-label="图片处理方式">
                <button
                  v-for="mode in imageModes"
                  :key="mode.key"
                  type="button"
                  class="image-option"
                  :class="{ active: selectedImageMode === mode.key }"
                  role="radio"
                  :aria-checked="selectedImageMode === mode.key"
                  :disabled="exportBusy"
                  :data-testid="`image-mode-${mode.key}`"
                  @click="selectedImageMode = mode.key"
                >
                  <strong>{{ mode.label }}</strong>
                  <small>{{ mode.description }}</small>
                </button>
              </div>
            </div>

            <p v-else-if="selectedFormat === 'pdf'" class="format-hint">
              PDF 按白底实时预览排版生成 A4 分页，已保存的本地图片会自动包含。
            </p>
            <p v-else-if="!hasLocalImages" class="format-hint">
              本文没有本地图片，将直接导出单个纯文本文档。
            </p>

            <div v-if="missingImages.length > 0" class="notice notice-warning" role="status">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4 3.5 19h17zM12 9v4.5M12 16.5v.2"/>
              </svg>
              <div>
                <strong>有 {{ missingImages.length }} 张本地图片未保存在草稿中</strong>
                <p>无图版、纯 Markdown 或 PDF 仍可导出；内嵌 Base64 与压缩包版需要先补全图片。缺少：{{ missingImages.join('、') }}</p>
              </div>
            </div>

            <div class="target-card">
              <div class="target-row">
                <span class="target-label">导出文件</span>
                <code class="target-value" data-testid="export-filename">{{ outputFilename }}</code>
              </div>
              <div v-if="hasImageOptions" class="target-row">
                <span class="target-label">图片方式</span>
                <span class="target-text">{{ selectedImageLabel }}<template v-if="selectedImageMode === 'zip'"> · 文档与图片分别打包</template></span>
              </div>
              <div v-if="selectedFormat === 'pdf'" class="target-row">
                <span class="target-label">页面尺寸</span>
                <span class="target-text">A4 纵向 · 白底排版 · 自动分页</span>
              </div>
            </div>

            <button
              type="button"
              class="btn btn-primary export-confirm"
              :disabled="exportBusy || blockedByMissing"
              data-testid="confirm-export"
              @click="chooseExport"
            >
              <svg v-if="!exportBusy" class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3.5v11M8 10.5l4 4 4-4M5 19.5h14"/>
              </svg>
              <span v-else class="export-spinner" aria-hidden="true"></span>
              {{ actionLabel }}
            </button>
            <p v-if="selectedFormat === 'markdown' && selectedImageMode === 'zip' && hasImageOptions" class="zip-note">
              ZIP 内包含 <code>{{ outputFilename.replace(/\.zip$/, '.md') }}</code> 与 Markdown 引用的 <code>images/</code> 图片目录。
            </p>
            <p v-else-if="selectedFormat === 'html' && selectedImageMode === 'zip' && hasImageOptions" class="zip-note">
              ZIP 内包含 <code>{{ outputFilename.replace(/\.zip$/, '.html') }}</code> 与同级的 <code>{{ outputFilename.replace(/\.zip$/, '.assets/') }}</code> 图片目录。
            </p>
          </div>

          <footer class="dialog-footer">
            <span>纯本地生成 · 不上传文章或图片</span>
            <button type="button" class="btn btn-ghost" :disabled="exportBusy" @click="closeDialog">关闭</button>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
  overflow-y: auto;
  background: var(--overlay);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}

.publish-dialog {
  display: flex;
  flex-direction: column;
  width: min(680px, 100%);
  max-height: min(90vh, 880px);
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: 22px;
  background: var(--bg-elevated);
  box-shadow: var(--shadow);
  outline: none;
}

.dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 26px 18px;
  border-bottom: 1px solid var(--line);
}

.dialog-eyebrow {
  margin-bottom: 4px;
  color: var(--accent-strong);
  font-size: 0.64rem;
  font-weight: 700;
  letter-spacing: 0.2em;
}

.dialog-head h2 {
  margin: 0 0 5px;
  font-size: 1.35rem;
  font-weight: 680;
  letter-spacing: -0.015em;
  line-height: 1.35;
}

.dialog-head p {
  margin: 0;
  color: var(--muted);
  font-size: 0.83rem;
  line-height: 1.65;
}

.dialog-close {
  margin-top: -4px;
  margin-right: -6px;
}

.dialog-scroll {
  flex: 1;
  min-height: 0;
  padding: 18px 26px 22px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.option-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin: 0 2px 9px;
}

.option-heading h3 {
  margin: 0;
  color: var(--text);
  font-size: 0.8rem;
  font-weight: 650;
  letter-spacing: 0.02em;
}

.option-heading span {
  color: var(--faint);
  font-size: 0.71rem;
  line-height: 1.5;
}

.format-grid,
.image-grid {
  display: grid;
  gap: 9px;
}

.format-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.image-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }

.format-option,
.image-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  padding: 12px 13px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s, background 0.18s, box-shadow 0.18s;
}

.format-option:hover:not(:disabled),
.image-option:hover:not(:disabled) {
  border-color: var(--line-strong);
  background: var(--surface-hover);
}

.format-option.active,
.image-option.active {
  border-color: var(--accent-strong);
  background: var(--accent-soft);
  box-shadow: 0 0 0 1px var(--accent-line);
}

.format-option:disabled,
.image-option:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.format-ext {
  display: inline-grid;
  place-items: center;
  min-width: 34px;
  height: 22px;
  padding: 0 7px;
  margin-bottom: 3px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--input-bg);
  color: var(--accent);
  font-family: var(--mono);
  font-size: 0.69rem;
  font-weight: 650;
  letter-spacing: 0.02em;
}

.format-option.active .format-ext {
  border-color: var(--accent-line);
  background: var(--bg-elevated);
}

.format-option strong,
.image-option strong {
  font-size: 0.82rem;
  font-weight: 640;
  line-height: 1.4;
}

.format-option small,
.image-option small {
  color: var(--muted);
  font-size: 0.71rem;
  font-weight: 400;
  line-height: 1.55;
}

.image-section { margin-top: 17px; }

.format-hint,
.zip-note {
  margin: 13px 2px 0;
  color: var(--faint);
  font-size: 0.73rem;
  line-height: 1.65;
}

.zip-note code {
  color: var(--muted);
  font-family: var(--mono);
  font-size: 0.92em;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 15px;
  padding: 11px 13px;
  border: 1px solid var(--warning-line);
  border-radius: 11px;
  background: var(--warning-soft);
  color: var(--warning);
  font-size: 0.78rem;
  line-height: 1.65;
}

.notice .icon { width: 16px; height: 16px; margin-top: 2px; }
.notice strong { display: block; font-weight: 640; }
.notice p { margin: 3px 0 0; color: inherit; opacity: 0.9; overflow-wrap: anywhere; }

.target-card {
  margin-top: 15px;
  padding: 4px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}

.target-row {
  display: flex;
  align-items: baseline;
  gap: 14px;
  padding: 8px 0;
  font-size: 0.8rem;
  line-height: 1.55;
}

.target-row + .target-row { border-top: 1px solid var(--line); }

.target-label {
  flex: 0 0 62px;
  color: var(--faint);
  font-size: 0.72rem;
  letter-spacing: 0.03em;
}

.target-value {
  min-width: 0;
  color: var(--accent);
  font-family: var(--mono);
  font-size: 0.78rem;
  overflow-wrap: anywhere;
}

.target-text {
  min-width: 0;
  color: var(--text);
  overflow-wrap: anywhere;
}

.export-confirm {
  width: 100%;
  min-height: 42px;
  margin-top: 15px;
  font-size: 0.88rem;
}

.export-spinner {
  width: 14px;
  height: 14px;
  border: 1.5px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: export-spin 0.8s linear infinite;
}

@keyframes export-spin { to { transform: rotate(360deg); } }

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 26px;
  border-top: 1px solid var(--line);
  background: var(--surface);
  color: var(--faint);
  font-size: 0.72rem;
}

.dialog-footer .btn { color: var(--muted); }

.modal-enter-active,
.modal-leave-active { transition: opacity 0.22s ease; }

.modal-enter-active .publish-dialog,
.modal-leave-active .publish-dialog {
  transition: transform 0.26s var(--ease), opacity 0.2s ease;
}

.modal-enter-from,
.modal-leave-to { opacity: 0; }

.modal-enter-from .publish-dialog,
.modal-leave-to .publish-dialog {
  opacity: 0;
  transform: translateY(12px) scale(0.985);
}

@media (max-width: 640px) {
  .modal-backdrop { padding: 12px; }
  .publish-dialog { max-height: 92vh; border-radius: 18px; }
  .dialog-head { padding: 19px 18px 15px; }
  .dialog-head h2 { font-size: 1.18rem; }
  .dialog-scroll { padding: 15px 18px 18px; }
  .format-option { padding: 10px 9px; align-items: center; text-align: center; }
  .format-option small { display: none; }
  .image-grid { grid-template-columns: 1fr; }
  .image-option { padding: 10px 12px; }
  .option-heading { flex-wrap: wrap; gap: 2px 10px; }
  .dialog-footer { padding: 11px 18px; }
  .dialog-footer > span { display: none; }
  .dialog-footer .btn { margin-left: auto; }
}
</style>
