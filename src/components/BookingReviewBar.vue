<script setup lang="ts">
import { computed } from 'vue'

import UiActionBar from './UiActionBar.vue'
import UiButton from './UiButton.vue'

import { formatCount } from '../lib/format-count.ts'

const props = defineProps<{ count?: number; otherDays: number; conflicts: number; publishable?: number }>()
const emit = defineEmits<{ exit: [], publish: [] }>()

const summary = computed(() => {
  const parts = [props.count === 0 ? 'Заявок на этот день нет' : 'Входящие заявки']
  if (props.count) parts.push(String(props.count))
  if (props.conflicts) parts.push(`${props.conflicts} с пересечением`)
  if (props.otherDays > 0) parts.push(`ещё ${formatCount(props.otherDays, 'день', 'дня', 'дней')}`)
  return parts.join(' · ')
})
</script>

<template>
  <footer class="booking-review-bar">
    <p>{{ summary }}</p>

    <UiActionBar class="booking-review-bar__actions">
      <UiButton
        variant="secondary"
        @click="emit('exit')"
      >
        Выйти
      </UiButton>
      <UiButton
        :disabled="!publishable"
        @click="emit('publish')"
      >
        Опубликовать {{ publishable }}
      </UiButton>
    </UiActionBar>
  </footer>
</template>

<style scoped>
.booking-review-bar {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: var(--space-8-spacing);
  padding: var(--space-16-spacing) var(--space-16-spacing) var(--space-12-spacing);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.booking-review-bar__actions {
  padding: 0;
}
</style>
