<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import UiIcon from './UiIcon.vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    label: string
    type?:
      'text' | 'email' | 'password' | 'date' | 'time' | 'select' | 'textarea'
    options?: ReadonlyArray<{
      value: string
      label: string
      disabled?: boolean
    }>
    error?: string
    invalid?: boolean
    hint?: string
    placeholder?: string
    disabled?: boolean
    required?: boolean
    hideLabel?: boolean
    id?: string
  }>(),
  {
    type: 'text',
    options: () => [],
  }
)
const model = defineModel<string>({ default: '' })
const generatedId = useId()
const fieldId = computed(() => props.id ?? generatedId)
const visiblePassword = ref(false)
const inputType = computed(() =>
  props.type === 'password' && visiblePassword.value ? 'text' : props.type
)
</script>

<template>
  <div
    class="ui-field"
    :class="{ 'has-error': error || invalid, 'is-disabled': disabled }"
  >
    <label
      :for="fieldId"
      class="ui-field__label"
      :class="{ 'visually-hidden': hideLabel }"
    >
      {{ label }}
    </label>
    <div class="ui-field__control">
      <select
        v-if="type === 'select'"
        :id="fieldId"
        v-model="model"
        v-bind="$attrs"
        :class="{ 'is-placeholder': !model && placeholder }"
        :disabled="disabled"
        :required="required"
      >
        <option
          v-if="placeholder"
          value=""
          disabled
        >
          {{ placeholder }}
        </option>
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
        >
          {{ option.label }}
        </option>
      </select>
      <textarea
        v-else-if="type === 'textarea'"
        :id="fieldId"
        v-model="model"
        v-bind="$attrs"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
      />
      <input
        v-else
        :id="fieldId"
        v-model="model"
        v-bind="$attrs"
        :type="inputType"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
      >
      <button
        v-if="type === 'password'"
        type="button"
        class="ui-field__reveal"
        :disabled="disabled"
        :title="visiblePassword ? 'Скрыть пароль' : 'Показать пароль'"
        @click="visiblePassword = !visiblePassword"
      >
        <UiIcon :name="visiblePassword ? 'eye-off' : 'eye'" />
      </button>
    </div>
    <p
      v-if="error || hint"
      class="ui-field__description"
    >
      {{ error || hint }}
    </p>
  </div>
</template>

<style scoped>
.ui-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-8-spacing);
  min-width: 0;
}
.ui-field__label {
  font: var(--typography-label);
  color: var(--color-text-secondary);
}
.ui-field__control {
  display: flex;
  align-items: center;
  gap: var(--space-8-spacing);
  min-height: 48px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-12);
  background: var(--color-surface);
  padding: 0 var(--space-12-spacing);
}
.ui-field__control:focus-within {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
input,
select,
textarea {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  padding: 0;
  border: 0;
  outline: 0;
  color: var(--color-text-primary);
  background: transparent;
  font: var(--typography-body-default);
}
input,
select {
  height: 46px;
  padding: 13px 0;
  line-height: 20px;
}
select {
  cursor: pointer;
  text-overflow: ellipsis;
}
select.is-placeholder {
  color: var(--color-text-tertiary);
}
textarea {
  padding: var(--space-12-spacing) 0;
  resize: vertical;
}
input::placeholder,
textarea::placeholder {
  color: var(--color-text-tertiary);
  opacity: 1;
}
.ui-field__reveal {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-primary);
}
.ui-field__description {
  font: var(--typography-body-small);
  color: var(--color-text-secondary);
}
.has-error .ui-field__control {
  border-color: var(--color-status-rejected);
}
.has-error .ui-field__description {
  color: var(--color-status-rejected);
}
.is-disabled .ui-field__control {
  background: var(--color-surface-muted);
  border-color: transparent;
}
.is-disabled input,
.is-disabled select,
.is-disabled textarea {
  color: var(--color-text-tertiary);
}
</style>
