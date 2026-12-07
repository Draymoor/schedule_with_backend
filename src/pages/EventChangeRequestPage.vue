<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import EventChangeRequestForm from '../components/EventChangeRequestForm.vue'
import PageHeader from '../components/PageHeader.vue'
import UiEmptyState from '../components/UiEmptyState.vue'

import { useEventChangeRequest } from '../composables/useEventChangeRequest.ts'
import { useSchedule } from '../composables/useSchedule.ts'
import { useScheduleDate } from '../composables/useScheduleDate.ts'

import type { BookingEditInput } from '../types/schedule.ts'

const props = defineProps<{ eventId: string }>()
const router = useRouter()
const date = useScheduleDate()
const { schedule, loading, error: loadError, refresh } = useSchedule(date)
const event = computed(() => schedule.value?.events.find(event => event.id === props.eventId && event.isMine))

const { submit, sending, error } = useEventChangeRequest()

function openSchedule () {
  router.replace({ name: 'schedule', query: { date: date.value } })
}

function requestChange (input: BookingEditInput) {
  if (!event.value) return

  submit(event.value, input, () => router.replace({ name: 'my-bookings' }))
}
</script>

<template>
  <main class="booking-form-page">
    <PageHeader
      title="Запросить изменение"
      @back="openSchedule"
    />

    <p v-if="loading">
      Загружаем мероприятие…
    </p>
    <UiEmptyState
      v-else-if="loadError"
      title="Не удалось загрузить мероприятие"
      description="Проверьте подключение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh()"
    />
    <EventChangeRequestForm
      v-else-if="event && schedule"
      :event="event"
      :rooms="schedule.rooms"
      :sending="sending"
      :error="error?.message"
      @submit="requestChange"
    />
    <UiEmptyState
      v-else
      title="Мероприятие недоступно"
      description="Выберите своё опубликованное мероприятие в расписании."
      action-label="В расписание"
      @action="openSchedule"
    />
  </main>
</template>
