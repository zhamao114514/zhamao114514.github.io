<script setup>
defineProps({
  title: { type: String, default: '' },
})

const emit = defineEmits(['update:title'])
</script>

<template>
  <section class="title-card" aria-label="文档标题">
    <label class="sr-only" for="document-title">文档标题</label>
    <input
      id="document-title"
      :value="title"
      class="title-input"
      type="text"
      maxlength="120"
      placeholder="给文档起个标题…"
      autocomplete="off"
      data-testid="doc-title"
      @input="emit('update:title', $event.target.value)"
    >
  </section>
</template>

<style scoped>
.title-card {
  padding: 15px 20px;
  border: 1px solid var(--line);
  border-radius: 17px;
  background: var(--surface);
  transition: border-color 0.25s var(--ease), background 0.25s var(--ease);
}

.title-card:focus-within {
  border-color: var(--line-strong);
}

.title-input {
  width: 100%;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font-size: clamp(1.15rem, 2.3vw, 1.42rem);
  font-weight: 650;
  letter-spacing: -0.015em;
  line-height: 1.45;
}

.title-input::placeholder {
  color: var(--faint);
  font-weight: 550;
}

@media (max-width: 620px) {
  .title-card {
    padding: 14px 15px;
    border-radius: 14px;
  }
}
</style>
