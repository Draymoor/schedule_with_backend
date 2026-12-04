<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import BookingFields from './BookingFields.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'
import UiModal from './UiModal.vue'
import UiSheet from './UiSheet.vue'

import { bookingEditSchema } from '../lib/booking-form.ts'
import { fullDate } from '../lib/calendar.ts'

import type { BookingSlot, OrganizerBooking, ScheduleEvent, ScheduleRoom } from '../types/schedule.ts'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  booking: OrganizerBooking
  placement: BookingSlot
  rooms: ScheduleRoom[]
  conflicts: (ScheduleEvent | OrganizerBooking)[]
  saving: boolean
  error?: string
  rejecting: boolean
  rejectionError?: string
}>()
const emit = defineEmits<{ save: [placement: BookingSlot], startRejection: [], reject: [] }>()

const formId = useId()
const { title, date, roomId, startTime, endTime } = props.booking
const form = ref({ title, ...props.placement })
const validation = computed(() => bookingEditSchema.safeParse(form.value))

const confirmingRejection = ref(false)
const originalInterval = computed(() => {
  const room = props.rooms.find(room => room.id === roomId)
  return `${fullDate(date)} · ${startTime}–${endTime} · ${room?.name ?? roomId}`
})

function openRejection () {
  emit('startRejection')
  confirmingRejection.value = true
}

function save () {
  const result = validation.value
  if (props.saving || !result.success) return

  const { date, roomId, startTime, endTime } = result.data
  emit('save', { date, roomId, startTime, endTime })
}
</script>

<template>
  <UiSheet
    v-if="!confirmingRejection"
    v-model:open="open"
    :title="booking.title"
    :dismissible="!saving"
  >
    <dl class="placement-applicant">
      <dt>Заявитель</dt>
      <dd>{{ booking.applicantName }}</dd>
    </dl>

    <section
      v-if="conflicts.length"
      class="placement-conflict"
    >
      <h3>Пересечения при открытии заявки</h3>
      <ul>
        <li
          v-for="item in conflicts"
          :key="`${'status' in item ? 'booking' : 'event'}:${item.id}`"
        >
          {{ 'status' in item ? 'Заявка' : 'Мероприятие' }} «{{ item.title }}» · {{ item.startTime }}–{{ item.endTime }}
        </li>
      </ul>
    </section>

    <form
      :id="formId"
      class="placement-form"
      novalidate
      @submit.prevent="save"
    >
      <BookingFields
        v-model="form"
        hide-title
        :rooms="rooms"
        :disabled="saving"
        :validation="validation"
      />
    </form>

    <UiButton
      variant="danger"
      :disabled="saving"
      @click="openRejection"
    >
      Отклонить заявку
    </UiButton>

    <UiBanner
      v-if="error"
      state="error"
      :text="error"
    />

    <template #actions>
      <UiButton
        variant="secondary"
        :disabled="saving"
        @click="open = false"
      >
        Отмена
      </UiButton>
      <UiButton
        type="submit"
        :form="formId"
        :disabled="!validation.success"
        :loading="saving"
      >
        Сохранить
      </UiButton>
    </template>
  </UiSheet>

  <UiModal
    v-else
    v-model:open="confirmingRejection"
    title="Отклонить заявку?"
    :description="`«${booking.title}» · ${booking.applicantName}`"
    :dismissible="!rejecting"
  >
    <p class="placement-interval">
      {{ originalInterval }}
    </p>
    <UiBanner
      v-if="rejectionError"
      state="error"
      :text="rejectionError"
    />

    <template #actions>
      <UiButton
        variant="secondary"
        :disabled="rejecting"
        @click="confirmingRejection = false"
      >
        Отмена
      </UiButton>
      <UiButton
        variant="danger"
        :loading="rejecting"
        @click="emit('reject')"
      >
        Отклонить
      </UiButton>
    </template>
  </UiModal>
</template>

<style scoped>
.placement-applicant {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-12-spacing);
  margin: 0;
}
.placement-applicant dt,
.placement-interval,
.placement-form {
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.placement-applicant dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  text-align: right;
}
.placement-conflict {
  padding: var(--space-12-spacing);
  border-radius: var(--radius-12);
  background: var(--color-collision-bg);
  overflow-wrap: anywhere;
}
.placement-conflict h3 {
  color: var(--color-status-pending);
  font: var(--typography-body-small);
}
.placement-conflict ul {
  display: grid;
  gap: var(--space-2-spacing);
  padding: 0;
  margin: var(--space-2-spacing) 0 0;
  list-style: none;
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
</style>
