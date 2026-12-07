<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'

import BookingFields from './BookingFields.vue'
import UiActionBar from './UiActionBar.vue'
import UiBadge from './UiBadge.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'
import UiModal from './UiModal.vue'

import { bookingEditSchema } from '../lib/booking-form.ts'
import { fullDate } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleBooking, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  booking: ScheduleBooking
  rooms: ScheduleRoom[]
  saving: boolean
  error?: string
  withdrawing: boolean
  withdrawalError?: string
}>()
const emit = defineEmits<{
  save: [input: BookingEditInput]
  startWithdrawal: []
  withdraw: [original: ScheduleBooking]
}>()

const { title, date, roomId, startTime, endTime } = props.booking
const form = ref({ title, date, roomId, startTime, endTime })
const validation = computed(() => bookingEditSchema.safeParse(form.value))
const busy = computed(() => props.saving || props.withdrawing)
const saveInput = computed(() => busy.value ? undefined : validation.value.data)

function save () {
  const input = saveInput.value
  if (input) emit('save', input)
}

const withdrawal = shallowRef<ScheduleBooking>()
const withdrawalRoom = computed(() => props.rooms.find(room => room.id === withdrawal.value?.roomId)?.name)

function openWithdrawal () {
  emit('startWithdrawal')
  withdrawal.value = props.booking
}
</script>

<template>
  <form
    class="booking-form"
    novalidate
    @submit.prevent="save"
  >
    <div class="booking-form__body">
      <BookingFields
        v-model="form"
        :rooms="rooms"
        :disabled="busy"
        :validation="validation"
      />
      <p class="booking-edit-form__note">
        Сохранение заменит эту заявку в списке на согласовании — прежняя версия не сохраняется.
      </p>
      <UiBadge value="pending" />
      <UiButton
        variant="danger"
        :disabled="busy"
        @click="openWithdrawal"
      >
        Отозвать заявку
      </UiButton>

      <UiBanner
        v-if="error"
        state="error"
        :text="error"
      />
    </div>

    <UiActionBar class="booking-form__bar">
      <UiButton
        type="submit"
        :disabled="!saveInput"
        :loading="saving"
      >
        Сохранить
      </UiButton>
    </UiActionBar>
  </form>

  <UiModal
    v-if="withdrawal"
    open
    title="Отозвать заявку?"
    :description="`«${withdrawal.title}»`"
    :dismissible="!withdrawing"
    @update:open="withdrawal = undefined"
  >
    <p class="booking-edit-form__interval">
      {{ fullDate(withdrawal.date) }} · {{ withdrawal.startTime }}–{{ withdrawal.endTime }} · {{ withdrawalRoom ?? withdrawal.roomId }}
    </p>
    <UiBanner
      v-if="withdrawalError"
      state="error"
      :text="withdrawalError"
    />

    <template #actions>
      <UiButton
        variant="secondary"
        :disabled="withdrawing"
        @click="withdrawal = undefined"
      >
        Назад
      </UiButton>
      <UiButton
        variant="danger"
        :loading="withdrawing"
        @click="emit('withdraw', withdrawal)"
      >
        Отозвать
      </UiButton>
    </template>
  </UiModal>
</template>

<style scoped>
.booking-edit-form__note {
  padding: var(--space-12-spacing);
  border-radius: var(--radius-12);
  background: var(--color-surface-muted);
}
.booking-form__body > .ui-badge {
  align-self: flex-start;
}
.booking-edit-form__interval {
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
</style>
