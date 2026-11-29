<script setup lang="ts">
import UiIcon from './UiIcon.vue'

import type { IconName } from './icons.ts'

withDefaults(
  defineProps<{
    icon?: IconName
    label: string
    count?: number
    disabled?: boolean
  }>(),
  { icon: 'plus' }
)
</script>

<template>
  <button
    type="button"
    class="ui-fab"
    :disabled="disabled"
    :title="count ? `${label} (${count})` : label"
  >
    <UiIcon
      :name="icon"
      :size="24"
    />
    <span
      v-if="count"
      class="ui-fab__count"
    >
      {{ count }}
    </span>
  </button>
</template>

<style scoped>
.ui-fab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: var(--radius-full);
  color: var(--color-on-accent);
  background: var(--color-accent);
  box-shadow: var(--shadow-sheet);
}
.ui-fab:disabled {
  color: var(--color-text-tertiary);
  background: var(--color-surface-muted);
  box-shadow: none;
}
.ui-fab__count {
  position: absolute;
  top: -2px;
  left: 42px;
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  border-radius: var(--radius-full);
  color: var(--color-on-accent);
  background: var(--color-now);
  font: var(--typography-time);
}
</style>
