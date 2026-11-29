<script setup lang="ts">
import UiIcon from './UiIcon.vue'

withDefaults(
  defineProps<{ label: string; removable?: boolean; disabled?: boolean }>(),
  { removable: true }
)
defineEmits<{ remove: [] }>()
</script>

<template>
  <span class="ui-tag">
    {{ label }}
    <button
      v-if="removable"
      type="button"
      :disabled="disabled"
      :title="`Удалить ${label}`"
      @click="$emit('remove')"
    >
      <UiIcon name="x" />
    </button>
  </span>
</template>

<style scoped>
.ui-tag {
  display: inline-flex;
  align-items: center;
  gap: var(--space-4-spacing);
  min-height: 24px;
  padding: 0 var(--space-4-spacing) 0 var(--space-8-spacing);
  color: var(--color-text-primary);
  background: var(--color-surface-muted);
  border-radius: var(--radius-8);
  font: var(--typography-body-small);
}
.ui-tag button {
  display: grid;
  place-items: center;
  flex: none;
  padding: 0;
  width: 16px;
  height: 16px;
  border: 0;
  background: transparent;
  color: var(--color-text-tertiary);
}
</style>
