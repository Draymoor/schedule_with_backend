<script setup lang="ts">
import { computed, ref } from 'vue'

import UiField from './UiField.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  label: string
  hint?: string
  error?: string
  invalid?: boolean
  disabled?: boolean
  required?: boolean
  hideLabel?: boolean
  id?: string
}>()
const model = defineModel<string>({ default: '' })
const touched = ref(false)
const pattern = '([01][0-9]|2[0-3]):[0-5][0-9]|24:00'
const timeFormat = new RegExp(`^(?:${pattern})$`)
const validationError = computed(() => {
  if (!touched.value || props.disabled) return ''
  if (!model.value) return props.required ? 'Укажите время' : ''
  return timeFormat.test(model.value) ? '' : 'Введите время от 00:00 до 24:00'
})

function formatTime () {
  const value = model.value.trim()
  const match = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(value) || /^(\d{1,2})(\d{2})$/.exec(value)
  let formatted = value
  if (match) {
    const hours = match[1]!.padStart(2, '0')
    const minutes = (match[2] || '00').padStart(2, '0')
    const candidate = `${hours}:${minutes}`
    if (timeFormat.test(candidate)) formatted = candidate
  }
  model.value = formatted
  touched.value = true
}
</script>

<template>
  <UiField
    v-bind="{ ...$attrs, ...props }"
    v-model="model"
    type="text"
    inputmode="numeric"
    placeholder="ЧЧ:ММ"
    :pattern="pattern"
    :error="error || validationError"
    @focus="touched = false"
    @blur="formatTime"
    @invalid="touched = true"
  />
</template>
