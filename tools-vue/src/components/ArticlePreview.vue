<script setup>
import { ref } from 'vue'

defineProps({
  html: { type: String, default: '' },
})

const emit = defineEmits(['preview-link'])
const frame = ref(null)

function handleLoad() {
  const document = frame.value?.contentDocument
  if (!document) return
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a')
    if (!link) return
    event.preventDefault()
    const href = link.getAttribute('href') || ''
    if (/^https?:\/\//i.test(href)) {
      window.open(href, '_blank', 'noopener,noreferrer')
    } else {
      emit('preview-link', href)
    }
  })
}
</script>

<template>
  <iframe
    ref="frame"
    class="preview-frame"
    :srcdoc="html"
    sandbox="allow-same-origin"
    title="文章发布效果预览"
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
