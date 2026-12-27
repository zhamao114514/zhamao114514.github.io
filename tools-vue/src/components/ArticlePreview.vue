<script setup>
import { onBeforeUnmount, ref } from 'vue'

defineProps({
  html: { type: String, default: '' },
})

const emit = defineEmits(['preview-link', 'scroll'])
const frame = ref(null)
let lastRatio = 0
let programmaticTarget = null
let programmaticTimer = null
let attachedWindow = null
let activeSourceLine = null
let highlightedElement = null

function frameDocument() {
  return frame.value?.contentDocument || null
}

function scroller(doc = frameDocument()) {
  return doc?.scrollingElement || doc?.documentElement || null
}

function handleFrameClick(event) {
  const link = event.target.closest?.('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href') || ''
  if (/^https?:\/\//i.test(href)) {
    window.open(href, '_blank', 'noopener,noreferrer')
  } else {
    emit('preview-link', href)
  }
}

function handleFrameScroll() {
  const doc = frameDocument()
  const element = scroller(doc)
  if (!element) return
  if (programmaticTarget !== null && Math.abs(element.scrollTop - programmaticTarget) < 2) {
    programmaticTarget = null
    return
  }
  programmaticTarget = null
  const max = Math.max(0, element.scrollHeight - element.clientHeight)
  lastRatio = max > 0 ? Math.min(1, Math.max(0, element.scrollTop / max)) : 0
  emit('scroll', { ratio: lastRatio })
}

function setFrameScroll(doc, target) {
  programmaticTarget = target
  if (programmaticTimer) clearTimeout(programmaticTimer)
  programmaticTimer = window.setTimeout(() => {
    programmaticTarget = null
    programmaticTimer = null
  }, 220)
  scroller(doc).scrollTop = target
}

function clearHighlight(doc = frameDocument()) {
  if (highlightedElement) highlightedElement.classList.remove('source-line-highlight')
  highlightedElement = null
  if (doc) {
    for (const element of Array.from(doc.querySelectorAll('.source-line-highlight'))) {
      element.classList.remove('source-line-highlight')
    }
  }
}

function applyHighlight(doc = frameDocument()) {
  if (!doc) return
  clearHighlight(doc)
  if (!Number.isInteger(activeSourceLine) || activeSourceLine < 1) return
  const lineIndex = activeSourceLine - 1
  const candidates = []
  for (const element of Array.from(doc.querySelectorAll('.plain-content [source-start][source-end]'))) {
    const start = Number(element.getAttribute('source-start'))
    const end = Number(element.getAttribute('source-end'))
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    if (start <= lineIndex && lineIndex < end) {
      let depth = 0
      let parent = element
      while ((parent = parent.parentElement)) depth += 1
      candidates.push({ element, size: end - start, depth, order: candidates.length })
    }
  }
  candidates.sort((a, b) => a.size - b.size || b.depth - a.depth || a.order - b.order)
  if (candidates.length > 0) {
    highlightedElement = candidates[0].element
    highlightedElement.classList.add('source-line-highlight')
  }
}

function attachFrame() {
  detachWindow()
  const doc = frameDocument()
  const win = frame.value?.contentWindow
  if (!doc || !win) return
  attachedWindow = win
  doc.addEventListener('click', handleFrameClick)
  win.addEventListener('scroll', handleFrameScroll, { passive: true })
  applyHighlight(doc)
  if (lastRatio > 0) {
    const element = scroller(doc)
    if (!element) return
    const max = Math.max(0, element.scrollHeight - element.clientHeight)
    const target = lastRatio * max
    if (max > 0 && Math.abs(element.scrollTop - target) >= 0.75) setFrameScroll(doc, target)
  }
}

function detachWindow() {
  attachedWindow?.removeEventListener('scroll', handleFrameScroll)
  attachedWindow = null
}

function handleLoad() {
  attachFrame()
}

/** Called from the editor side; echoes from our own scroll assignment are ignored. */
function scrollToRatio(ratio) {
  const value = Math.min(1, Math.max(0, Number(ratio) || 0))
  lastRatio = value
  const doc = frameDocument()
  if (!doc) return
  const element = scroller(doc)
  if (!element) return
  const max = Math.max(0, element.scrollHeight - element.clientHeight)
  if (max <= 0) return
  const target = value * max
  if (Math.abs(element.scrollTop - target) < 0.75) return
  setFrameScroll(doc, target)
}

function resetScroll() {
  lastRatio = 0
  const doc = frameDocument()
  if (!doc) return
  const element = scroller(doc)
  if (!element) return
  const max = Math.max(0, element.scrollHeight - element.clientHeight)
  if (max <= 0) return
  if (Math.abs(element.scrollTop) >= 0.75) setFrameScroll(doc, 0)
}

function highlightSourceLine(line) {
  activeSourceLine = Number.isInteger(line) && line > 0 ? line : null
  applyHighlight()
}

defineExpose({ scrollToRatio, resetScroll, highlightSourceLine })

onBeforeUnmount(() => {
  detachWindow()
  if (programmaticTimer) clearTimeout(programmaticTimer)
})
</script>

<template>
  <iframe
    ref="frame"
    class="preview-frame"
    :srcdoc="html"
    sandbox="allow-same-origin"
    title="文档实时预览"
    data-testid="article-preview"
    @load="handleLoad"
  ></iframe>
</template>

<style scoped>
.preview-frame {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 480px;
  border: 0;
  background: transparent;
}
</style>
