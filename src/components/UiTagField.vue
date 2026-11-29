<script setup lang="ts">
import { ref, useId } from 'vue'

import UiTag from './UiTag.vue'

defineProps<{
  label: string
  placeholder?: string
  disabled?: boolean
  error?: string
}>()
const model = defineModel<string[]>({ default: () => [] })
const id = useId()
const query = ref('')

function addTag () {
  const value = query.value.trim()
  if (value && !model.value.includes(value)) {
    model.value = [...model.value, value]
  }
  query.value = ''
}

function removeTag (value: string) {
  model.value = model.value.filter((tag) => tag !== value)
}
</script>

<template>
  <div class="ui-tag-field">
    <label :for="id">{{ label }}</label>
    <div
      class="ui-tag-field__control"
      :class="{ 'has-error': error, 'is-disabled': disabled }"
    >
      <UiTag
        v-for="tag in model"
        :key="tag"
        :label="tag"
        :disabled="disabled"
        @remove="removeTag(tag)"
      />
      <input
        :id="id"
        v-model="query"
        :placeholder="model.length ? undefined : placeholder"
        :disabled="disabled"
        @keydown.enter.prevent="addTag"
      >
    </div>
    <p
      v-if="error"
    >
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.ui-tag-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-8-spacing);
}
label {
  font: var(--typography-label);
  color: var(--color-text-secondary);
}
.ui-tag-field__control {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4-spacing);
  min-height: 48px;
  padding: var(--space-12-spacing);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-12);
}
input {
  flex: 1;
  width: 100%;
  min-width: 100px;
  height: 22px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-primary);
  font: var(--typography-body-default);
}
input::placeholder {
  color: var(--color-text-tertiary);
}
.has-error {
  border-color: var(--color-status-rejected);
}
.is-disabled {
  background: var(--color-surface-muted);
}
p {
  color: var(--color-status-rejected);
  font: var(--typography-body-small);
}
</style>
