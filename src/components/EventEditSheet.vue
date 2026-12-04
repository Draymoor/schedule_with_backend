<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import BookingFields from './BookingFields.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'
import UiSheet from './UiSheet.vue'

import { bookingEditSchema } from '../lib/booking-form.ts'

import type { BookingEditInput, ScheduleEvent, ScheduleRoom } from '../types/schedule.ts'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  event: ScheduleEvent
  rooms: ScheduleRoom[]
  saving: boolean
  error?: string
}>()
const emit = defineEmits<{ save: [changes: BookingEditInput] }>()

const formId = useId()
const { title, date, roomId, startTime, endTime } = props.event
const form = ref({ title, date, roomId, startTime, endTime })
const validation = computed(() => bookingEditSchema.safeParse(form.value))

function save () {
  const result = validation.value
  if (props.saving || !result.success) return

  emit('save', result.data)
}
</script>

<template>
  <UiSheet
    v-model:open="open"
    title="Изменить мероприятие"
    :dismissible="!saving"
  >
    <form
      :id="formId"
      novalidate
      @submit.prevent="save"
    >
      <BookingFields
        v-model="form"
        :rooms="rooms"
        :disabled="saving"
        :validation="validation"
      />
    </form>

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
</template>
