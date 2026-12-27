<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  doc: { type: Object, default: null },
  errors: { type: Object, default: () => ({}) },
  missingImages: { type: Array, default: () => [] },
  snippet: { type: String, default: '' },
  zipBusy: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'download-html', 'download-zip', 'copy-snippet'])
const dialog = ref(null)
const errorList = computed(() => Object.values(props.errors || {}))
const valid = computed(() => errorList.value.length === 0)
const hasAssets = computed(() => (props.doc?.assets?.length || 0) > 0)

watch(
  () => props.open,
  async (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (open) {
      await nextTick()
      dialog.value?.focus()
    }
  },
  { immediate: true },
)

function handleKey(event) {
  if (event.key === 'Escape' && props.open) emit('close')
}

onMounted(() => window.addEventListener('keydown', handleKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open && doc" class="modal-backdrop" @mousedown.self="emit('close')">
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
            <div class="dialog-title-wrap">
              <div class="dialog-eyebrow">PUBLISH</div>
              <h2 id="publish-title">导出并发布到博客</h2>
              <p>生成独立的静态文章页，不依赖写作台或 Vue 运行时。</p>
            </div>
            <button type="button" class="btn btn-icon btn-ghost dialog-close" aria-label="关闭导出面板" data-testid="close-publish" @click="emit('close')">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
            </button>
          </header>

          <div class="dialog-scroll">
            <div v-if="!valid" class="notice notice-error" role="alert">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5M12 15.8v.2"/>
              </svg>
              <div>
                <strong>导出前请先修正文章信息</strong>
                <ul>
                  <li v-for="message in errorList" :key="message">{{ message }}</li>
                </ul>
              </div>
            </div>
            <div v-else class="notice notice-ready">
              <span class="ready-dot" aria-hidden="true"></span>
              <span>文章信息检查通过，可以导出独立静态页。</span>
            </div>

            <div class="target-card">
              <div class="target-row">
                <span class="target-label">文章文件</span>
                <code class="target-value">blog/articles/{{ doc.slug || '…' }}.html</code>
              </div>
              <div class="target-row">
                <span class="target-label">页面标题</span>
                <span class="target-text">{{ doc.title || '未命名文章' }} - 我的博客</span>
              </div>
              <div v-if="doc.excerpt" class="target-row">
                <span class="target-label">搜索摘要</span>
                <span class="target-text muted">{{ doc.excerpt }}</span>
              </div>
            </div>

            <div class="download-row">
              <button
                type="button"
                class="btn btn-primary download-main"
                :disabled="!valid"
                data-testid="download-html"
                @click="emit('download-html')"
              >
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3.5v11M8 10.5l4 4 4-4M5 19.5h14"/>
                </svg>
                下载独立 HTML
              </button>
              <button
                v-if="hasAssets"
                type="button"
                class="btn btn-soft"
                :disabled="!valid || zipBusy || missingImages.length > 0"
                data-testid="download-zip"
                @click="emit('download-zip')"
              >
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7 3.5h10v17H7zM10 3.5v4M14 7.5v4M10 11.5v4M14 15.5v2"/>
                </svg>
                {{ zipBusy ? '正在打包…' : '下载含图片 ZIP' }}
              </button>
            </div>

            <div v-if="missingImages.length > 0" class="notice notice-warning" role="status">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4 3.5 19h17zM12 9v4.5M12 16.5v.2"/>
              </svg>
              <div>
                <strong>有 {{ missingImages.length }} 张引用的图片没有保存在草稿中</strong>
                <p>仍可以下载 HTML 检查文字排版；补全图片或修正引用后再下载 ZIP。缺少：{{ missingImages.join('、') }}</p>
              </div>
            </div>

            <div class="steps-grid">
              <section>
                <div class="step-number">01</div>
                <h3>保存静态文章</h3>
                <p>
                  把 <code>{{ doc.slug || 'slug' }}.html</code> 放进博客的 <code>articles/</code> 目录。
                  文章使用独立内联样式，背景指向 <code>../背景.jpg</code>。
                </p>
              </section>
              <section>
                <div class="step-number">02</div>
                <h3>带上本地图片</h3>
                <p v-if="hasAssets">
                  下载含图片 ZIP，将它解压到 <code>blog/</code>。压缩包已经按
                  <code>articles/</code> 与 <code>assets/posts/{{ doc.slug || 'slug' }}/</code> 排好目录。
                </p>
                <p v-else>
                  当前草稿没有插入本地图片，只需上面下载的单个 HTML。没有图片时不需要额外目录。
                </p>
              </section>
              <section>
                <div class="step-number">03</div>
                <h3>更新博客首页</h3>
                <p>
                  打开 <code>blog/index.html</code>，把下面的卡片片段加入 <code>.posts</code> 列表。
                  写作台不会直接修改你的仓库文件，复制后由你自行保存和提交。
                </p>
              </section>
            </div>

            <section class="snippet-card" aria-label="首页卡片片段">
              <div class="snippet-head">
                <div>
                  <h3>首页卡片片段</h3>
                  <span>与现有博客首页相同的 post-link 结构</span>
                </div>
                <button
                  type="button"
                  class="btn btn-sm"
                  :disabled="!valid"
                  data-testid="copy-snippet"
                  @click="emit('copy-snippet')"
                >
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6.5a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2V15a2 2 0 0 0 2 2H8"/>
                  </svg>
                  复制片段
                </button>
              </div>
              <pre data-testid="card-snippet"><code>{{ snippet }}</code></pre>
            </section>
          </div>

          <footer class="dialog-footer">
            <span>纯本地生成 · 不上传文章内容</span>
            <button type="button" class="btn btn-ghost" @click="emit('close')">关闭</button>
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
  width: min(780px, 100%);
  max-height: min(88vh, 920px);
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
  padding: 19px 26px 6px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  font-size: 0.81rem;
  line-height: 1.65;
}

.notice .icon {
  margin-top: 1px;
  width: 17px;
  height: 17px;
}

.notice strong {
  display: block;
  color: inherit;
  font-weight: 620;
}

.notice ul {
  margin: 4px 0 0;
  padding-left: 17px;
}

.notice p {
  margin: 4px 0 0;
  color: inherit;
  opacity: 0.86;
  overflow-wrap: anywhere;
}

.notice-error {
  border-color: var(--danger-line);
  background: var(--danger-soft);
  color: var(--danger);
}

.notice-warning {
  margin-top: 13px;
  border-color: var(--warning-line);
  background: var(--warning-soft);
  color: var(--warning);
}

.notice-ready {
  align-items: center;
  border-color: var(--accent-line);
  background: var(--accent-soft);
  color: var(--accent);
}

.ready-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent-strong);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.target-card {
  margin-top: 14px;
  padding: 5px 15px;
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
  line-height: 1.6;
}

.target-row + .target-row {
  border-top: 1px solid var(--line);
}

.target-label {
  flex: 0 0 65px;
  color: var(--faint);
  font-size: 0.73rem;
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

.target-text.muted {
  color: var(--muted);
  font-size: 0.78rem;
}

.download-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}

.download-main {
  min-width: 210px;
  min-height: 40px;
}

.download-row .btn:not(.download-main) {
  min-height: 40px;
}

.steps-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
}

.steps-grid section {
  min-width: 0;
  padding: 14px 14px 13px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}

.step-number {
  margin-bottom: 8px;
  color: var(--accent-strong);
  font-family: var(--mono);
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.steps-grid h3 {
  margin: 0 0 6px;
  font-size: 0.85rem;
  font-weight: 620;
  line-height: 1.45;
}

.steps-grid p {
  margin: 0;
  color: var(--muted);
  font-size: 0.76rem;
  line-height: 1.72;
  overflow-wrap: anywhere;
}

.steps-grid code,
.snippet-head code {
  color: var(--text);
  font-family: var(--mono);
  font-size: 0.92em;
}

.snippet-card {
  margin-top: 16px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--editor-bg);
}

.snippet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 13px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.snippet-head h3 {
  margin: 0 0 1px;
  font-size: 0.81rem;
  font-weight: 620;
}

.snippet-head span {
  color: var(--faint);
  font-size: 0.68rem;
}

.snippet-card pre {
  max-height: 210px;
  margin: 0;
  padding: 13px 15px;
  overflow: auto;
  color: var(--text);
  font-family: var(--mono);
  font-size: 0.73rem;
  line-height: 1.75;
  tab-size: 2;
  white-space: pre;
}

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

.dialog-footer .btn {
  color: var(--muted);
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.22s ease;
}

.modal-enter-active .publish-dialog,
.modal-leave-active .publish-dialog {
  transition: transform 0.26s var(--ease), opacity 0.2s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .publish-dialog,
.modal-leave-to .publish-dialog {
  opacity: 0;
  transform: translateY(12px) scale(0.985);
}

@media (max-width: 720px) {
  .modal-backdrop { padding: 12px; }
  .publish-dialog { max-height: 92vh; border-radius: 18px; }
  .dialog-head { padding: 19px 18px 15px; }
  .dialog-head h2 { font-size: 1.18rem; }
  .dialog-scroll { padding: 15px 18px 5px; }
  .steps-grid { grid-template-columns: 1fr; gap: 9px; }
  .dialog-footer { padding: 11px 18px; }
  .dialog-footer > span { display: none; }
  .dialog-footer .btn { margin-left: auto; }
  .target-label { flex-basis: 57px; }
  .snippet-head { align-items: flex-start; flex-wrap: wrap; }
  .download-main { width: 100%; }
}
</style>
