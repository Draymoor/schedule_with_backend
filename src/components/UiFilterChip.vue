<script setup lang="ts">
import UiIcon from './UiIcon.vue'

defineProps<{
  label: string
  selected?: boolean
  count?: number
  removable?: boolean
  disabled?: boolean
}>()
defineEmits<{ click: [event: MouseEvent]; remove: [] }>()
</script>

<template>
  <span
    class="ui-filter-chip"
    :class="{ 'is-selected': selected, 'is-removable': removable }"
  >
    <button
      type="button"
      class="ui-filter-chip__main"
      :disabled="disabled"
      @click="$emit('click', $event)"
    >
      {{ label }}
      <span
        v-if="selected && count"
        class="ui-filter-chip__count"
      >
        {{ count }}
      </span>
    </button>
    <button
      v-if="removable"
      type="button"
      class="ui-filter-chip__remove"
      :title="`Сбросить ${label}`"
      :disabled="disabled"
      @click="$emit('remove')"
    >
      <UiIcon name="x" />
    </button>
  </span>
</template>

<style scoped>
.ui-filter-chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--space-8-spacing);
  height: 32px;
  padding: 0;
  border: 0;
  box-shadow: inset 0 0 0 1px var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.is-selected {
  box-shadow: inset 0 0 0 1px var(--color-accent);
  background: var(--color-accent-soft);
  color: var(--color-accent);
}
.ui-filter-chip button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-8-spacing);
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  white-space: nowrap;
}
.ui-filter-chip__count {
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  border-radius: var(--radius-full);
  color: var(--color-on-accent);
  background: var(--color-accent);
  font: var(--typography-time);
}
.ui-filter-chip .ui-filter-chip__main {
  padding-inline: var(--space-12-spacing);
}
.ui-filter-chip.is-removable {
  padding-right: var(--space-12-spacing);
}
.ui-filter-chip.is-removable .ui-filter-chip__main {
  padding-right: 0;
}
</style>
