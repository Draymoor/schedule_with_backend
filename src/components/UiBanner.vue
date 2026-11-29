<script setup lang="ts">
import UiIcon from './UiIcon.vue'

withDefaults(
  defineProps<{
    state: 'offline' | 'error' | 'stale'
    text: string
    actionLabel?: string
  }>(),
  { actionLabel: '' }
)
defineEmits<{ action: [] }>()
</script>

<template>
  <div
    class="ui-banner"
    :class="`ui-banner--${state}`"
  >
    <UiIcon name="alert-triangle" />
    <p>{{ text }}</p>
    <button
      v-if="actionLabel"
      type="button"
      @click="$emit('action')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>

<style scoped>
.ui-banner {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-8-spacing);
  padding: var(--space-12-spacing);
  border-radius: var(--radius-12);
  box-shadow: var(--shadow-sheet);
  font: var(--typography-body-small);
}
.ui-banner--offline {
  color: var(--color-status-pending);
  background: var(--color-status-pending-bg);
}
.ui-banner--error {
  color: var(--color-status-rejected);
  background: var(--color-status-rejected-bg);
}
.ui-banner--stale {
  color: var(--color-text-secondary);
  background: var(--color-surface-muted);
}
p {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  margin: 0;
}
.ui-banner > :first-child {
  flex: none;
}
button {
  flex: none;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: var(--typography-button);
}
</style>
