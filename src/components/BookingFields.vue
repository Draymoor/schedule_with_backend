<script setup lang="ts">
import { computed, ref } from 'vue'
import { z } from 'zod'

import UiField from './UiField.vue'
import UiTimeField from './UiTimeField.vue'

import { bookingEditSchema, intervalDuration } from '../lib/booking-form.ts'
import { localDate } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleRoom } from '../types/schedule.ts'

const model = defineModel<BookingEditInput>({ required: true })
const props = withDefaults(defineProps<{
  rooms: ScheduleRoom[]
  disabled: boolean
  validation: ReturnType<typeof bookingEditSchema.safeParse>
  showErrors?: boolean
  hideTitle?: boolean
}>(), { showErrors: true })

const roomOptions = computed(() => props.rooms.map(room => ({
  label: `Аудитория ${room.name}`,
  value: room.id,
})))

const errors = computed(() => props.validation.error && z.flattenError(props.validation.error))

const titleTouched = ref(false)
const titleError = computed(() => props.showErrors || titleTouched.value ? errors.value?.fieldErrors.title?.[0] : undefined)

const fieldErrors = computed(() => props.showErrors ? errors.value?.fieldErrors : undefined)
const intervalError = computed(() => props.showErrors ? errors.value?.formErrors[0] : undefined)

const selectedDate = computed(() => localDate(model.value.date))

const intervalSummary = computed(() => {
  const issues = errors.value
  if (!selectedDate.value.isValid || issues?.fieldErrors.startTime || issues?.fieldErrors.endTime || issues?.formErrors.length) return ''

  const { startTime, endTime } = model.value
  return `${selectedDate.value.toFormat('ccc, d MMMM')} · ${startTime}–${endTime} · ${intervalDuration(startTime, endTime)}`
})

function updateField (field: keyof BookingEditInput, value: string) {
  model.value = { ...model.value, [field]: value }
}
</script>

<template>
  <div class="booking-fields">
    <UiField
      v-if="!hideTitle"
      :model-value="model.title"
      label="Мероприятие"
      placeholder="Например, семинар по нейробиологии"
      :error="titleError"
      :disabled="disabled"
      required
      @update:model-value="updateField('title', $event)"
      @blur="titleTouched = true"
    />

    <section class="booking-fields__place">
      <h2>Время и место</h2>
      <div class="booking-fields__date">
        <UiField
          :model-value="model.date"
          type="date"
          label="Дата"
          hide-label
          :error="fieldErrors?.date?.[0]"
          :disabled="disabled"
          required
          @update:model-value="updateField('date', $event)"
        />
        <span v-if="selectedDate.isValid">{{ selectedDate.toFormat('ccc, d MMMM yyyy') }}</span>
      </div>

      <UiField
        :model-value="model.roomId"
        type="select"
        label="Аудитория"
        placeholder="Выберите аудиторию"
        hide-label
        :options="roomOptions"
        :error="fieldErrors?.roomId?.[0]"
        :disabled="disabled"
        required
        @update:model-value="updateField('roomId', $event)"
      />
    </section>

    <div class="booking-fields__times">
      <UiTimeField
        :model-value="model.startTime"
        label="Начало"
        :error="fieldErrors?.startTime?.[0]"
        :invalid="!!intervalError"
        :disabled="disabled"
        required
        @update:model-value="updateField('startTime', $event)"
      />
      <UiTimeField
        :model-value="model.endTime"
        label="Окончание"
        :error="fieldErrors?.endTime?.[0]"
        :invalid="!!intervalError"
        :disabled="disabled"
        required
        @update:model-value="updateField('endTime', $event)"
      />
    </div>

    <p
      v-if="intervalError"
      class="booking-fields__error"
    >
      {{ intervalError }}
    </p>
    <p
      v-else-if="intervalSummary"
      class="booking-fields__summary"
    >
      {{ intervalSummary }}
    </p>
  </div>
</template>

<style scoped>
.booking-fields {
  display: grid;
  gap: var(--space-20-spacing);
  --field-padding: var(--space-16-spacing);
}
.booking-fields :deep(.ui-field__control) {
  padding-inline: var(--field-padding);
}
.booking-fields__place {
  display: grid;
  gap: var(--space-8-spacing);
}
.booking-fields__place h2 {
  font: var(--typography-label);
}
.booking-fields__date {
  position: relative;
}
.booking-fields__date span {
  position: absolute;
  inset: 14px 44px auto var(--field-padding);
  pointer-events: none;
  color: var(--color-text-primary);
  background: var(--color-surface);
  font: var(--typography-body-default);
}
.booking-fields__date:focus-within span {
  display: none;
}
.booking-fields__date:has(input:disabled) span {
  color: var(--color-text-tertiary);
  background: var(--color-surface-muted);
}
.booking-fields__times {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-12-spacing);
}
.booking-fields__times :deep(.ui-field__label) {
  color: var(--color-text-tertiary);
}
.booking-fields__date span::first-letter,
.booking-fields__summary::first-letter {
  text-transform: uppercase;
}
.booking-fields__error {
  color: var(--color-status-rejected);
}
.booking-fields--batch {
  --field-padding: var(--space-12-spacing);
  gap: var(--space-8-spacing);
}
.booking-fields--batch > .ui-field {
  margin-bottom: var(--space-16-spacing);
}
.booking-fields--batch .booking-fields__date {
  margin-bottom: var(--space-8-spacing);
}
.booking-fields--batch .booking-fields__times :deep(.ui-field__label) {
  color: var(--color-text-secondary);
}
</style>
