<script setup lang="ts">
import UiButton from './UiButton.vue'
</script>

<template>
  <header class="app-header">
    <h1>Хронограф</h1>
    <UiButton
      variant="ghost"
      size="small"
      disabled
    >
      Войти
    </UiButton>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-8-spacing);
  height: 56px;
  flex: none;
  padding: 0 var(--space-16-spacing);
  background: var(--color-surface);
}
</style>
