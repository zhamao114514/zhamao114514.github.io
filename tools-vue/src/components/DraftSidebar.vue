<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  docs: { type: Array, default: () => [] },
  activeId: { type: String, default: '' },
})

const emit = defineEmits(['close', 'select', 'create', 'delete', 'import-file', 'download-md'])
const query = ref('')
const importInput = ref(null)

const filteredDocs = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return props.docs
  return props.docs.filter((doc) => {
    const haystack = `${doc.title} ${doc.slug} ${doc.category} ${doc.excerpt}`.toLowerCase()
    return haystack.includes(keyword)
  })
})

const hasActive = computed(() => props.docs.some((doc) => doc.id === props.activeId))

function formatUpdated(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '尚未保存'
  const now = new Date()
  const sameYear = date.getFullYear() === now.getFullYear()
  const sameDay = sameYear && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  if (sameDay) return `今天 ${time}`
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return sameYear ? `${month}-${day} ${time}` : `${date.getFullYear()}-${month}-${day}`
}

function chooseFile(event) {
  const file = event.target.files?.[0]
  if (file) emit('import-file', file)
  event.target.value = ''
}
</script>

<template>
  <aside class="draft-sidebar" :class="{ open }" aria-label="草稿库">
    <div class="sidebar-head">
      <div>
        <div class="sidebar-eyebrow">DRAFTS</div>
        <h2>草稿库 <span class="draft-count">{{ docs.length }}</span></h2>
      </div>
      <button type="button" class="btn btn-icon btn-ghost mobile-close" aria-label="关闭草稿库" @click="emit('close')">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
    </div>

    <button type="button" class="btn btn-soft new-button" data-testid="new-doc" @click="emit('create')">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
      新建文章
    </button>

    <label class="draft-search">
      <span class="sr-only">搜索草稿</span>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>
      </svg>
      <input v-model="query" type="search" placeholder="搜索草稿…" autocomplete="off" data-testid="search-docs">
    </label>

    <div class="draft-list" role="navigation" aria-label="文章草稿">
      <button
        v-for="doc in filteredDocs"
        :key="doc.id"
        type="button"
        class="draft-item"
        :class="{ active: doc.id === activeId }"
        :aria-current="doc.id === activeId ? 'true' : undefined"
        :title="doc.title || '未命名文章'"
        :data-doc-id="doc.id"
        @click="emit('select', doc.id)"
      >
        <span class="draft-title">{{ doc.title || '未命名文章' }}</span>
        <span class="draft-sub">
          <span>{{ formatUpdated(doc.updatedAt) }}</span>
          <span v-if="doc.category" class="draft-category">{{ doc.category }}</span>
        </span>
      </button>

      <p v-if="docs.length === 0" class="draft-empty">还没有草稿，新建一篇开始写作。</p>
      <p v-else-if="filteredDocs.length === 0" class="draft-empty">没有匹配「{{ query.trim() }}」的草稿。</p>
    </div>

    <div class="sidebar-footer">
      <div class="sidebar-actions">
        <button type="button" class="btn btn-sm btn-ghost" data-testid="import-md" @click="importInput?.click()">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.5v11M8 10.5l4 4 4-4M5 19.5h14"/>
          </svg>
          导入 .md
        </button>
        <button type="button" class="btn btn-sm btn-ghost" :disabled="!hasActive" data-testid="download-md" @click="emit('download-md')">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.5v11M8 10.5l4 4 4-4M5 19.5h14"/>
          </svg>
          导出源文件
        </button>
        <button type="button" class="btn btn-sm btn-ghost btn-danger" :disabled="!hasActive" aria-label="删除当前草稿" data-testid="delete-doc" @click="emit('delete')">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10 11v5.5M14 11v5.5"/>
          </svg>
          删除
        </button>
      </div>
      <input
        ref="importInput"
        class="sr-only"
        type="file"
        accept=".md,.markdown,text/markdown,text/plain"
        tabindex="-1"
        aria-hidden="true"
        data-testid="import-input"
        @change="chooseFile"
      >
      <p class="privacy-note">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>
        </svg>
        草稿仅保存在此浏览器，不上传服务器。清理浏览器数据前请先导出源文件。
      </p>
    </div>
  </aside>
</template>

<style scoped>
.draft-sidebar {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  min-height: 580px;
  padding: 18px 14px 14px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}

.sidebar-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 4px 0;
}

.sidebar-eyebrow {
  margin-bottom: 2px;
  color: var(--faint);
  font-size: 0.64rem;
  font-weight: 600;
  letter-spacing: 0.18em;
}

.sidebar-head h2 {
  margin: 0;
  color: var(--text);
  font-size: 1.06rem;
  font-weight: 650;
  letter-spacing: 0.01em;
}

.draft-count {
  display: inline-grid;
  place-items: center;
  min-width: 21px;
  height: 20px;
  margin-left: 5px;
  padding: 0 5px;
  border: 1px solid var(--line);
  border-radius: 99px;
  color: var(--muted);
  font-family: var(--mono);
  font-size: 0.68rem;
  font-weight: 500;
  vertical-align: 2px;
}

.mobile-close {
  display: none;
}

.new-button {
  width: 100%;
  margin-top: 16px;
  justify-content: flex-start;
}

.draft-search {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 35px;
  margin-top: 10px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--input-bg);
  color: var(--faint);
  transition: border-color 0.2s, box-shadow 0.2s;
}

.draft-search:focus-within {
  border-color: var(--accent-strong);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.draft-search .icon {
  width: 15px;
  height: 15px;
}

.draft-search input {
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font-size: 0.79rem;
}

.draft-search input::placeholder {
  color: var(--faint);
}

.draft-search input::-webkit-search-cancel-button {
  filter: grayscale(1);
  opacity: 0.55;
}

.draft-list {
  flex: 1;
  min-height: 100px;
  margin: 11px -4px 0;
  padding: 0 4px 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.draft-item {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin-bottom: 5px;
  padding: 11px 11px 10px 12px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.18s, border-color 0.18s;
}

.draft-item:hover {
  border-color: var(--line);
  background: var(--surface-hover);
}

.draft-item.active {
  border-color: var(--accent-line);
  background: var(--accent-soft);
}

.draft-item.active::before {
  content: "";
  position: absolute;
  left: 0;
  top: 12px;
  bottom: 12px;
  width: 2px;
  border-radius: 0 3px 3px 0;
  background: var(--accent-strong);
}

.draft-title {
  display: block;
  max-width: 100%;
  overflow: hidden;
  color: var(--text);
  font-size: 0.86rem;
  font-weight: 550;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.draft-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--faint);
  font-size: 0.69rem;
  line-height: 1.3;
}

.draft-category {
  flex: 0 1 auto;
  max-width: 90px;
  overflow: hidden;
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 99px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.draft-empty {
  margin: 20px 6px;
  color: var(--faint);
  font-size: 0.78rem;
  line-height: 1.7;
  text-align: center;
}

.sidebar-footer {
  flex: 0 0 auto;
  padding-top: 11px;
  border-top: 1px solid var(--line);
}

.sidebar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.sidebar-actions .btn {
  flex: 1 1 auto;
  padding-left: 7px;
  padding-right: 7px;
  color: var(--muted);
  font-size: 0.73rem;
}

.sidebar-actions .btn:hover:not(:disabled) {
  color: var(--text);
}

.sidebar-actions .btn-danger:hover:not(:disabled) {
  color: var(--danger);
}

.sidebar-actions .icon {
  width: 14px;
  height: 14px;
}

.privacy-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 11px 2px 0;
  color: var(--faint);
  font-size: 0.68rem;
  line-height: 1.65;
}

.privacy-note .icon {
  width: 12px;
  height: 12px;
  margin-top: 3px;
  stroke-width: 1.9;
}

@media (max-width: 1080px) {
  .draft-sidebar {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 60;
    width: min(310px, calc(100vw - 42px));
    height: 100dvh;
    min-height: 0;
    border-radius: 0 18px 18px 0;
    border-left: 0;
    background: var(--bg-elevated);
    box-shadow: var(--shadow);
    transform: translateX(-105%);
    visibility: hidden;
    transition: transform 0.3s var(--ease), visibility 0.3s;
  }

  .draft-sidebar.open {
    transform: translateX(0);
    visibility: visible;
  }

  .mobile-close {
    display: inline-flex;
  }
}
</style>
