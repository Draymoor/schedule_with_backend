<script setup lang="ts">
import UiIcon from './UiIcon.vue'

import type { IconName } from './icons.ts'

withDefaults(
  defineProps<{
    icon: IconName
    label: string
    active?: boolean
    disabled?: boolean
    size?: 24 | 28 | 32
    variant?: 'muted' | 'plain' | 'accent'
  }>(),
  { size: 32, variant: 'muted' }
)
</script>

<template>
  <button
    type="button"
    class="ui-icon-button"
    :class="[`ui-icon-button--${variant}`, { 'is-active': active }]"
    :style="{ width: `${size}px`, height: `${size}px` }"
    :title="label"
    :disabled="disabled"
  >
    <UiIcon :name="icon" />
  </button>
</template>

<style scoped>
.ui-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: var(--radius-8);
  color: var(--color-text-secondary);
  background: var(--color-surface-muted);
}
.ui-icon-button--plain {
  background: transparent;
  color: var(--color-text-tertiary);
}
.ui-icon-button--accent {
  color: var(--color-accent);
  background: var(--color-accent-soft);
}
.ui-icon-button.is-active {
  color: var(--color-on-accent);
  background: var(--color-accent);
}
.ui-icon-button:disabled {
  color: var(--color-text-tertiary);
  background: var(--color-surface-muted);
}
</style>
