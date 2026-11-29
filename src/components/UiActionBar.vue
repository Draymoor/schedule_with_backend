<script setup lang="ts">
defineProps<{ autosave?: string }>()
</script>

<template>
  <div
    class="ui-action-bar"
    :class="{ 'ui-action-bar--autosave': autosave }"
  >
    <p
      v-if="autosave"
    >
      {{ autosave }}
    </p>
    <div class="ui-action-bar__actions">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.ui-action-bar {
  display: flex;
  flex-direction: column;
  flex: none;
  gap: var(--space-8-spacing);
  padding: 14px var(--space-16-spacing);
  background: var(--color-surface);
}
.ui-action-bar--autosave {
  padding-block: var(--space-12-spacing);
  border-top: 1px solid var(--color-border);
}
.ui-action-bar p {
  margin: 0;
  color: var(--color-text-tertiary);
  font: var(--typography-body-small);
  text-align: center;
}
.ui-action-bar__actions {
  display: flex;
  gap: var(--space-12-spacing);
}
.ui-action-bar__actions :deep(> *) {
  flex: 1;
}
</style>
