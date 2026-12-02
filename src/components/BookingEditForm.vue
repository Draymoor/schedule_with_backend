<script setup lang="ts">
import { computed, reactive } from 'vue'
import { z } from 'zod'

import UiActionBar from './UiActionBar.vue'
import UiBadge from './UiBadge.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'
import UiField from './UiField.vue'
import UiTimeField from './UiTimeField.vue'

import { bookingEditSchema } from '../lib/booking-form.ts'
import { localDate, timeMinutes } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleBooking, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  booking: ScheduleBooking
  rooms: ScheduleRoom[]
  saving: boolean
  error?: string
}>()
const emit = defineEmits<{ save: [input: BookingEditInput] }>()

const { title, date, roomId, startTime, endTime } = props.booking
const form = reactive({ title, date, roomId, startTime, endTime })
const roomOptions = computed(() => props.rooms.map(room => ({
  label: `Аудитория ${room.name}`,
  value: room.id,
})))

const validation = computed(() => bookingEditSchema.safeParse(form))
const errors = computed(() => validation.value.error && z.flattenError(validation.value.error))
const fieldErrors = computed(() => errors.value?.fieldErrors)
const intervalError = computed(() => errors.value?.formErrors[0])
const selectedDate = computed(() => localDate(form.date))
const intervalSummary = computed(() => {
  if (!selectedDate.value.isValid || fieldErrors.value?.startTime || fieldErrors.value?.endTime || intervalError.value) return ''

  const minutes = timeMinutes(form.endTime) - timeMinutes(form.startTime)
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  const duration = [hours && `${hours} ч`, remainder && `${remainder} мин`].filter(Boolean).join(' ')
  return `${selectedDate.value.toFormat('ccc, d MMMM')} · ${form.startTime}–${form.endTime} · ${duration}`
})

function save () {
  if (props.saving || !validation.value.success) return
  emit('save', validation.value.data)
}
</script>

<template>
  <form
    class="booking-edit-form"
    novalidate
    @submit.prevent="save"
  >
    <div class="booking-edit-form__body">
      <UiField
        v-model="form.title"
        label="Мероприятие"
        placeholder="Например, семинар по нейробиологии"
        :error="fieldErrors?.title?.[0]"
        :disabled="saving"
        required
      />
      <section class="booking-edit-form__place">
        <h2>Время и место</h2>
        <div class="booking-edit-form__date">
          <UiField
            v-model="form.date"
            type="date"
            label="Дата"
            hide-label
            :error="fieldErrors?.date?.[0]"
            :disabled="saving"
            required
          />
          <span v-if="selectedDate.isValid">{{ selectedDate.toFormat('ccc, d MMMM yyyy') }}</span>
        </div>
        <UiField
          v-model="form.roomId"
          type="select"
          label="Аудитория"
          placeholder="Выберите аудиторию"
          hide-label
          :options="roomOptions"
          :error="fieldErrors?.roomId?.[0]"
          :disabled="saving"
          required
        />
      </section>
      <div class="booking-edit-form__times">
        <UiTimeField
          v-model="form.startTime"
          label="Начало"
          :error="fieldErrors?.startTime?.[0]"
          :invalid="!!intervalError"
          :disabled="saving"
          required
        />
        <UiTimeField
          v-model="form.endTime"
          label="Окончание"
          :error="fieldErrors?.endTime?.[0]"
          :invalid="!!intervalError"
          :disabled="saving"
          required
        />
      </div>
      <p
        v-if="intervalError"
        class="booking-edit-form__error"
      >
        {{ intervalError }}
      </p>
      <p
        v-else-if="intervalSummary"
        class="booking-edit-form__summary"
      >
        {{ intervalSummary }}
      </p>
      <p class="booking-edit-form__note">
        Сохранение заменит эту заявку в списке на согласовании — прежняя версия не сохраняется.
      </p>
      <UiBadge value="pending" />
      <UiBanner
        v-if="error"
        state="error"
        :text="error"
      />
    </div>
    <UiActionBar class="booking-edit-form__bar">
      <UiButton
        type="submit"
        :disabled="!validation.success"
        :loading="saving"
      >
        Сохранить
      </UiButton>
    </UiActionBar>
  </form>
</template>

<style scoped>
.booking-edit-form {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.booking-edit-form__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-20-spacing);
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-20-spacing) var(--space-16-spacing);
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.booking-edit-form__body :deep(.ui-field__control) {
  padding-inline: var(--space-16-spacing);
}
.booking-edit-form__place {
  display: grid;
  gap: var(--space-8-spacing);
}
.booking-edit-form__place h2 {
  font: var(--typography-label);
}
.booking-edit-form__date {
  position: relative;
}
.booking-edit-form__date span {
  position: absolute;
  inset: 14px 44px auto 16px;
  pointer-events: none;
  color: var(--color-text-primary);
  background: var(--color-surface);
  font: var(--typography-body-default);
}
.booking-edit-form__date:focus-within span {
  display: none;
}
.booking-edit-form__date:has(input:disabled) span {
  color: var(--color-text-tertiary);
  background: var(--color-surface-muted);
}
.booking-edit-form__times {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-12-spacing);
}
.booking-edit-form__times :deep(.ui-field__label) {
  color: var(--color-text-tertiary);
}
.booking-edit-form__date span::first-letter,
.booking-edit-form__summary::first-letter {
  text-transform: uppercase;
}
.booking-edit-form__error {
  color: var(--color-status-rejected);
}
.booking-edit-form__note {
  padding: var(--space-12-spacing);
  border-radius: var(--radius-12);
  background: var(--color-surface-muted);
}
.booking-edit-form__body > .ui-badge {
  align-self: flex-start;
}
.booking-edit-form__bar {
  padding-block: var(--space-12-spacing);
  border-top: 1px solid var(--color-border);
}
</style>
