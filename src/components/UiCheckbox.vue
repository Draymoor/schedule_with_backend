<script setup lang="ts">
defineProps<{ label: string; disabled?: boolean; hideLabel?: boolean }>()
const model = defineModel<boolean>({ default: false })
</script>

<template>
  <label
    class="ui-checkbox"
    :class="{ 'is-disabled': disabled }"
  >
    <input
      v-model="model"
      type="checkbox"
      :disabled="disabled"
    >
    <span class="ui-checkbox__box">
      <svg
        v-if="model"
        viewBox="0 0 10 10"
      >
        <path
          d="m1 5 3 3 5-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
    <span :class="{ 'visually-hidden': hideLabel }">{{ label }}</span>
  </label>
</template>

<style scoped>
.ui-checkbox {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: var(--space-8-spacing);
  cursor: pointer;
  font: var(--typography-body-default);
}
.ui-checkbox input {
  position: absolute;
  width: 16px;
  height: 16px;
  margin: 0;
  opacity: 0;
}
.ui-checkbox__box {
  display: grid;
  place-items: center;
  flex: none;
  width: 16px;
  height: 16px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-4);
  background: var(--color-surface);
}
.ui-checkbox__box svg {
  width: 10px;
  height: 10px;
}
input:checked + .ui-checkbox__box {
  color: var(--color-on-accent);
  background: var(--color-accent);
  border-color: var(--color-accent);
}
input:focus-visible + .ui-checkbox__box {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
input:disabled + .ui-checkbox__box {
  color: var(--color-text-tertiary);
  background: var(--color-surface-muted);
  border-color: var(--color-border);
}
.is-disabled {
  color: var(--color-text-tertiary);
  cursor: default;
}
</style>
