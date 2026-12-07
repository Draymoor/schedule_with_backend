<script setup lang="ts">
import { computed, ref } from 'vue'

import BookingFields from './BookingFields.vue'
import UiActionBar from './UiActionBar.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'

import { bookingEditSchema, matchesOriginal, slotFields } from '../lib/booking-form.ts'

import type { BookingEditInput, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  event: BookingEditInput
  rooms: ScheduleRoom[]
  sending: boolean
  error?: string
}>()
const emit = defineEmits<{ submit: [changes: BookingEditInput] }>()

const form = ref({ title: props.event.title, ...slotFields(props.event) })
const validation = computed(() => bookingEditSchema.safeParse(form.value))
const changes = computed(() => {
  const input = validation.value.data
  if (!input || props.sending || matchesOriginal(input, props.event)) return

  return input
})

function submit () {
  if (changes.value) emit('submit', changes.value)
}
</script>

<template>
  <form
    class="booking-form"
    novalidate
    @submit.prevent="submit"
  >
    <div class="booking-form__body">
      <BookingFields
        v-model="form"
        :rooms="rooms"
        :disabled="sending"
        :validation="validation"
      />

      <p>Изменения появятся в расписании после согласования организатором.</p>
      <UiBanner
        v-if="error"
        state="error"
        :text="error"
      />
    </div>

    <UiActionBar class="booking-form__bar">
      <UiButton
        type="submit"
        :disabled="!changes"
        :loading="sending"
      >
        Отправить на согласование
      </UiButton>
    </UiActionBar>
  </form>
</template>
