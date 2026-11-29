<script setup lang="ts">
import UiIcon from './UiIcon.vue'
import UiButton from './UiButton.vue'

import type { IconName } from './icons.ts'

withDefaults(
  defineProps<{
    title: string
    description: string
    icon?: IconName
    actionLabel?: string
  }>(),
  { icon: 'calendar' }
)
defineEmits<{ action: [] }>()
</script>

<template>
  <section class="ui-empty-state">
    <div
      class="ui-empty-state__icon"
      :class="{
        'ui-empty-state__icon--accent': icon === 'plus' || icon === 'funnel',
      }"
    >
      <UiIcon
        :name="icon"
        :size="24"
      />
    </div>
    <h2>{{ title }}</h2>
    <p>{{ description }}</p>
    <UiButton
      v-if="actionLabel"
      @click="$emit('action')"
    >
      {{ actionLabel }}
    </UiButton>
    <slot />
  </section>
</template>

<style scoped>
.ui-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-16-spacing);
  padding: var(--space-24-spacing);
  border-radius: var(--radius-16);
  background: var(--color-surface);
  box-shadow: var(--shadow-sheet);
  text-align: center;
}
.ui-empty-state__icon {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: var(--radius-full);
  color: var(--color-text-primary);
  background: var(--color-surface-muted);
}
.ui-empty-state__icon--accent {
  color: var(--color-accent);
}
h2 {
  margin: 0;
  font: var(--typography-heading-screen);
}
p {
  margin: 0;
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.ui-empty-state :deep(.ui-button) {
  width: 100%;
}
</style>
