<script setup lang="ts">
import { computed, ref } from 'vue'

import BookingFields from './BookingFields.vue'
import UiActionBar from './UiActionBar.vue'
import UiBadge from './UiBadge.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'

import { bookingEditSchema } from '../lib/booking-form.ts'

import type { BookingEditInput, ScheduleBooking, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  booking: ScheduleBooking
  rooms: ScheduleRoom[]
  saving: boolean
  error?: string
}>()
const emit = defineEmits<{ save: [input: BookingEditInput] }>()

const { title, date, roomId, startTime, endTime } = props.booking
const form = ref({ title, date, roomId, startTime, endTime })
const validation = computed(() => bookingEditSchema.safeParse(form.value))

function save () {
  if (props.saving || !validation.value.success) return
  emit('save', validation.value.data)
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
        :disabled="saving"
        :validation="validation"
      />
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

    <UiActionBar class="booking-form__bar">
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

<!-- Смешивание разных стилей -->
<style scoped src="../styles/booking-form.css"></style>

<style scoped>
.booking-edit-form__note {
  padding: var(--space-12-spacing);
  border-radius: var(--radius-12);
  background: var(--color-surface-muted);
}
.booking-form__body > .ui-badge {
  align-self: flex-start;
}
</style>
