<script setup lang="ts">
import UiIcon from './UiIcon.vue'

defineProps<{ title: string }>()
defineEmits<{ back: [] }>()
</script>

<template>
  <header class="page-header">
    <button
      type="button"
      class="page-header__back"
      title="Назад"
      @click="$emit('back')"
    >
      <UiIcon name="move-left" />
    </button>
    <h1>{{ title }}</h1>
    <slot />
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 56px;
  padding: 0 16px;
  background: var(--color-surface);
}
.page-header h1 {
  flex: 1;
}
.page-header__back {
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  display: grid;
  place-items: center;
  color: var(--color-text-primary);
  background: var(--color-surface-muted);
  border-radius: var(--radius-8);
}
</style>
