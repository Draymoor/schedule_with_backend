<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { DateTime } from 'luxon'

import AppHeader from '../components/AppHeader.vue'
import EventDetails from '../components/EventDetails.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import UiBanner from '../components/UiBanner.vue'
import UiButton from '../components/UiButton.vue'
import UiEmptyState from '../components/UiEmptyState.vue'

import { provideScheduleLayout } from '../composables/useScheduleLayout.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'
import { MOSCOW } from '../lib/calendar.ts'

const route = useRoute()
const router = useRouter()
const { date, schedule, offline, savedAt, selectedEvent, exporting } = provideScheduleLayout()

const session = useSessionStore()
const { user, loading, pending, error, logoutError } = storeToRefs(session)
const canExport = computed(() => route.name === 'schedule' && !!user.value && !offline.value)
watch([() => route.name, () => user.value?.id], () => { exporting.value = false })

const { retry } = useConnectionStore()
const offlineText = computed(() => savedAt.value
  ? `Офлайн · Сохранено ${DateTime.fromMillis(savedAt.value, { zone: MOSCOW }).toFormat('dd.MM, HH:mm')}`
  : 'Офлайн · Доступны сохранённые дни')

const access = computed(() => {
  if (!route.meta.organizerOnly) return 'allowed'
  if (offline.value) return 'redirect'
  if (error.value) return 'error'
  if (loading.value || pending.value) return 'loading'
  return user.value?.role === 'organizer' ? 'allowed' : 'redirect'
})

watch(access, state => {
  if (state === 'redirect') {
    router.replace({ name: 'schedule', query: { ...route.query, date: date.value }, hash: route.hash })
  }
}, { immediate: true })

const selectedRoom = computed(() => schedule.value?.rooms.find(room => room.id === selectedEvent.value?.roomId))
const changeRequestRoute = computed(() => {
  const event = selectedEvent.value
  if (route.name !== 'schedule' || pending.value || !event?.ownerId || event.ownerId !== user.value?.id) return

  return { name: 'event-change-request', params: { eventId: event.id }, query: { date: event.date } }
})

watch([() => route.name, date], () => { selectedEvent.value = undefined })
</script>

<template>
  <main class="schedule-page">
    <AppHeader
      :user="user"
      :loading="loading"
      :pending="pending"
      :offline="offline"
      :can-export="canExport"
      :exporting="exporting"
      @toggle-export="exporting = !exporting"
      @login="router.push({ name: 'login' })"
      @logout="session.logout()"
    />
    <UiBanner
      v-if="logoutError"
      state="error"
      :text="logoutError.message"
      action-label="Повторить выход"
      @action="session.logout()"
    />

    <RouterView v-if="access === 'allowed'" />
    <UiEmptyState
      v-else-if="access === 'error'"
      class="schedule-access-error"
      title="Не удалось проверить сессию"
      description="Попробуйте подключиться ещё раз."
      icon="alert-triangle"
      action-label="Повторить"
      @action="session.refresh()"
    />
    <ScheduleGrid
      v-else-if="access === 'loading'"
      :rooms="[]"
      :items="[]"
      loading
    />

    <UiBanner
      v-if="offline"
      class="schedule-offline"
      state="offline"
      :text="offlineText"
      action-label="Подключиться"
      @action="retry"
    />
  </main>

  <EventDetails
    v-if="selectedEvent && access === 'allowed'"
    open
    :event="selectedEvent"
    :room-name="selectedRoom?.name"
    @update:open="selectedEvent = undefined"
  >
    <template
      v-if="changeRequestRoute"
      #actions
    >
      <UiButton @click="router.push(changeRequestRoute)">
        Запросить изменение
      </UiButton>
    </template>
  </EventDetails>
</template>

<style scoped>
.schedule-page {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100dvh;
  min-height: 360px;
}
.schedule-access-error {
  width: min(328px, calc(100% - 32px));
  margin: auto;
}
.schedule-offline {
  position: absolute;
  inset-inline: var(--space-16-spacing);
  bottom: calc(var(--space-24-spacing) + var(--space-4-spacing));
  z-index: 5;
  width: auto;
  max-width: 560px;
  margin-inline: auto;
}
@media (min-width: 768px) {
  .schedule-page {
    max-width: 1440px;
    margin: 0 auto;
    border-inline: 1px solid var(--color-border);
  }
}
</style>
