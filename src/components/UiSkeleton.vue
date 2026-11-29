<script setup lang="ts">
withDefaults(defineProps<{ type?: 'card' | 'slot' }>(), { type: 'slot' })
</script>

<template>
  <div
    class="ui-skeleton"
    :class="`ui-skeleton--${type}`"
  />
</template>

<style scoped>
.ui-skeleton {
  background: var(--color-surface-muted);
}
.ui-skeleton--card {
  width: 120px;
  height: 108px;
  border-radius: var(--radius-8);
}
.ui-skeleton--slot {
  width: 100%;
  height: 72px;
  border-radius: var(--radius-12);
}
</style>
