<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
    size?: 'default' | 'small'
    type?: 'button' | 'submit' | 'reset'
    loading?: boolean
    disabled?: boolean
  }>(),
  { variant: 'primary', size: 'default', type: 'button' }
)
</script>

<template>
  <button
    :type="type"
    class="ui-button"
    :class="[`ui-button--${variant}`, `ui-button--${size}`, { 'is-loading': loading }]"
    :disabled="disabled || loading"
  >
    <svg
      v-if="loading"
      class="ui-button__spinner"
      viewBox="0 0 16 16"
    >
      <circle
        cx="8"
        cy="8"
        r="7"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        opacity=".35"
      />
      <path
        d="M8 1a7 7 0 1 1-7 7"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
    </svg>
    <slot />
  </button>
</template>

<style scoped>
.ui-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-8-spacing);
  min-height: 44px;
  padding: var(--space-12-spacing) var(--space-16-spacing);
  border: 1px solid transparent;
  border-radius: var(--radius-12);
  font: var(--typography-button);
}
.ui-button--primary {
  color: var(--color-on-accent);
  background: var(--color-accent);
}
.ui-button--secondary {
  color: var(--color-text-primary);
  background: var(--color-surface-muted);
}
.ui-button--danger {
  color: var(--color-status-rejected);
  background: var(--color-surface);
  border-color: var(--color-status-rejected);
}
.ui-button--ghost {
  color: var(--color-text-secondary);
  background: transparent;
}
.ui-button--small {
  min-height: 36px;
  padding: var(--space-8-spacing) var(--space-12-spacing);
  border-radius: var(--radius-8);
}
.ui-button:disabled:not(.is-loading) {
  color: var(--color-text-tertiary);
  background: var(--color-surface-muted);
}
.ui-button__spinner {
  width: 16px;
  height: 16px;
  flex: none;
  animation: spin 1s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
