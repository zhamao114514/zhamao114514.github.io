<script setup>
defineProps({
  title: { type: String, default: '' },
  slug: { type: String, default: '' },
  date: { type: String, default: '' },
  category: { type: String, default: '' },
  excerpt: { type: String, default: '' },
  errors: { type: Object, default: () => ({}) },
})

const emit = defineEmits([
  'update:title',
  'update:slug',
  'update:date',
  'update:category',
  'update:excerpt',
  'generate-slug',
])
</script>

<template>
  <section class="meta-card" aria-label="文章信息">
    <div class="title-row">
      <label class="title-field">
        <span class="sr-only">文章标题</span>
        <input
          :value="title"
          type="text"
          maxlength="120"
          placeholder="给文章起个标题…"
          autocomplete="off"
          data-testid="meta-title"
          :aria-invalid="Boolean(errors.title)"
          @input="emit('update:title', $event.target.value)"
        >
      </label>
      <span class="title-hint">标题同时用于页面标题与文章大标题</span>
    </div>

    <div class="meta-grid">
      <div class="field slug-field">
        <label for="meta-slug">Slug <span>发布文件名</span></label>
        <div class="slug-control" :class="{ invalid: errors.slug }">
          <span class="slug-prefix" aria-hidden="true">articles/</span>
          <input
            id="meta-slug"
            :value="slug"
            type="text"
            maxlength="80"
            placeholder="my-new-post"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            data-testid="meta-slug"
            :aria-invalid="Boolean(errors.slug)"
            @input="emit('update:slug', $event.target.value)"
          >
          <span class="slug-suffix" aria-hidden="true">.html</span>
          <button
            type="button"
            class="slug-generate"
            title="根据英文标题生成 Slug"
            aria-label="根据标题生成 Slug"
            @click="emit('generate-slug')"
          >
            生成
          </button>
        </div>
        <small v-if="errors.slug" class="field-error">{{ errors.slug }}</small>
      </div>

      <div class="field date-field">
        <label for="meta-date">日期</label>
        <input
          id="meta-date"
          :value="date"
          type="date"
          data-testid="meta-date"
          :aria-invalid="Boolean(errors.date)"
          @input="emit('update:date', $event.target.value)"
        >
        <small v-if="errors.date" class="field-error">{{ errors.date }}</small>
      </div>

      <div class="field category-field">
        <label for="meta-category">分类 <span>可选</span></label>
        <input
          id="meta-category"
          :value="category"
          type="text"
          list="category-options"
          maxlength="20"
          placeholder="随笔"
          autocomplete="off"
          data-testid="meta-category"
          @input="emit('update:category', $event.target.value)"
        >
        <datalist id="category-options">
          <option value="随笔" />
          <option value="技术" />
          <option value="工具" />
          <option value="学习" />
          <option value="生活" />
        </datalist>
      </div>

      <div class="field excerpt-field">
        <label for="meta-excerpt">摘要 <span>可选 · 用于首页卡片</span></label>
        <input
          id="meta-excerpt"
          :value="excerpt"
          type="text"
          maxlength="300"
          placeholder="用一两句话介绍这篇文章…"
          autocomplete="off"
          data-testid="meta-excerpt"
          @input="emit('update:excerpt', $event.target.value)"
        >
      </div>
    </div>
  </section>
</template>

<style scoped>
.meta-card {
  padding: 18px 20px 19px;
  border: 1px solid var(--line);
  border-radius: 17px;
  background: var(--surface);
  transition: border-color 0.25s var(--ease), background 0.25s var(--ease);
}

.meta-card:focus-within {
  border-color: var(--line-strong);
  background: var(--surface-hover);
}

.title-row {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 14px;
}

.title-field {
  flex: 1;
  min-width: 0;
}

.title-field input {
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

.title-field input::placeholder {
  color: var(--faint);
  font-weight: 550;
}

.title-hint {
  flex: 0 0 auto;
  color: var(--faint);
  font-size: 0.74rem;
  letter-spacing: 0.02em;
}

.meta-grid {
  display: grid;
  grid-template-columns: minmax(250px, 1.45fr) 142px minmax(108px, 0.62fr) minmax(180px, 1.2fr);
  gap: 12px;
  align-items: start;
}

.field {
  min-width: 0;
}

.field > label {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0 0 5px 2px;
  color: var(--muted);
  font-size: 0.73rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.field > label span {
  color: var(--faint);
  font-size: 0.68rem;
  font-weight: 400;
  letter-spacing: 0.01em;
}

.field > input,
.slug-control {
  width: 100%;
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--input-bg);
  transition: border-color 0.2s var(--ease), background 0.2s var(--ease),
    box-shadow 0.2s var(--ease);
}

.field > input {
  padding: 0 11px;
  color: var(--text);
  font-size: 0.84rem;
  outline: 0;
}

.field > input::placeholder {
  color: var(--faint);
}

.field > input:hover,
.slug-control:hover {
  border-color: var(--line-strong);
}

.field > input:focus,
.slug-control:focus-within {
  border-color: var(--accent-strong);
  background: var(--input-bg);
  box-shadow: 0 0 0 3px var(--accent-soft);
  outline: 0;
}

.field > input[aria-invalid="true"],
.slug-control.invalid {
  border-color: var(--danger-line);
}

.slug-control {
  display: flex;
  align-items: center;
  overflow: hidden;
  font-family: var(--mono);
  font-size: 0.78rem;
}

.slug-prefix,
.slug-suffix {
  flex: 0 0 auto;
  color: var(--faint);
  pointer-events: none;
  user-select: none;
}

.slug-prefix {
  padding-left: 10px;
}

.slug-suffix {
  padding-right: 5px;
}

.slug-control input {
  min-width: 0;
  flex: 1;
  height: 100%;
  padding: 0 3px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: inherit;
}

.slug-control input::placeholder {
  color: var(--faint);
}

.slug-generate {
  flex: 0 0 auto;
  height: 26px;
  margin-right: 5px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--fill);
  color: var(--muted);
  font-family: inherit;
  font-size: 0.7rem;
  cursor: pointer;
  transition: color 0.2s, border-color 0.2s, background 0.2s;
}

.slug-generate:hover {
  border-color: var(--line-strong);
  background: var(--surface-strong);
  color: var(--text);
}

.field-error {
  display: block;
  margin: 5px 0 0 2px;
  color: var(--danger);
  font-size: 0.71rem;
  line-height: 1.45;
}

.date-field :deep(input) {
  color-scheme: inherit;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: minmax(0, 1.2fr) 140px minmax(0, 0.8fr);
  }

  .excerpt-field {
    grid-column: 1 / -1;
  }
}

@media (max-width: 620px) {
  .meta-card {
    padding: 15px 14px 16px;
    border-radius: 14px;
  }

  .title-row {
    margin-bottom: 12px;
  }

  .title-hint {
    display: none;
  }

  .meta-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 11px 10px;
  }

  .slug-field,
  .excerpt-field {
    grid-column: 1 / -1;
  }

  .field > input,
  .slug-control {
    height: 38px;
  }
}
</style>
