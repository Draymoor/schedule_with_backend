<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { DateTime } from 'luxon'

import AppHeader from '../components/AppHeader.vue'
import WeekNavigation from '../components/WeekNavigation.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import EventDetails from '../components/EventDetails.vue'
import OrganizerScheduleMenu from '../components/OrganizerScheduleMenu.vue'
import { UiFilterChip, UiEmptyState, UiSheet, UiField, UiButton, UiBanner, UiFab } from '../components/index.ts'

import { useSchedule } from '../composables/useSchedule.ts'
import { useSessionStore } from '../stores/session.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { localDate, today } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleGridDraft } from '../types/schedule.ts'

const BookingReview = defineAsyncComponent(() => import('../components/BookingReview.vue'))

const router = useRouter()
const route = useRoute()
const { retry: retryConnection } = useConnectionStore()

const session = useSessionStore()
const { refresh: refreshSession, logout } = session
const {
  user,
  loading: sessionLoading,
  pending: sessionPending,
  error: sessionError,
  logoutError,
} = storeToRefs(session)

const reviewing = computed(() => route.query.mode === 'review' && user.value?.role === 'organizer' && !sessionPending.value)
const includeMyBookings = computed(() => !reviewing.value)

const selectedDate = computed({
  get () {
    const date = route.query.date
    if (typeof date === 'string' && localDate(date).toISODate() === date) return date
    return today()
  },
  set (date: string) {
    router.replace({ name: 'schedule', query: { ...route.query, date } })
  },
})
const selectedEvent = ref<ScheduleEvent | null>(null)

const detailsOpen = ref(false)
const filtersOpen = ref(false)
const search = ref('')
const roomId = ref('')

const {
  schedule,
  offline,
  savedAt,
  cacheMiss,
  loading: scheduleLoading,
  error: scheduleError,
  refresh: refreshSchedule,
  bookingsLoading,
  bookingsError,
  refreshBookings,
} = useSchedule(selectedDate, includeMyBookings)

const offlineText = computed(() => savedAt.value
  ? `Офлайн · Сохранено ${DateTime.fromMillis(savedAt.value, { zone: 'Europe/Moscow' }).toFormat('dd.MM, HH:mm')}`
  : 'Офлайн · Доступны сохранённые дни')

const rooms = computed(() => schedule.value?.rooms ?? [])
const roomOptions = computed(() => [
  { value: '', label: 'Все аудитории' },
  ...rooms.value.map(room => ({ value: room.id, label: room.name })),
])

const filterCount = computed(() => Number(!!search.value.trim()) + Number(!!roomId.value))
const visibleRooms = computed(() => rooms.value.filter(room => !roomId.value || room.id === roomId.value))
const visibleItems = computed(() => {
  const day = schedule.value
  if (!day) return []

  const query = search.value.trim().toLocaleLowerCase('ru')
  return [...day.events, ...day.bookings, ...day.drafts].filter(item => {
    if (roomId.value && item.roomId !== roomId.value) return false
    const text = 'responsible' in item ? `${item.title} ${item.responsible}` : item.title
    return text.toLocaleLowerCase('ru').includes(query)
  })
})
const gridLoading = computed(() => scheduleLoading.value && !schedule.value && !sessionError.value)
const scheduleEmpty = computed(() => {
  if (!schedule.value || bookingsLoading.value || bookingsError.value) return false

  return visibleItems.value.length === 0
})
const selectedRoom = computed(() => rooms.value.find(room => room.id === selectedEvent.value?.roomId))

function resetFilters () {
  search.value = ''
  roomId.value = ''
}

function openEvent (event: ScheduleEvent) {
  selectedEvent.value = event
  detailsOpen.value = true
}

function openDraft ({ draftId, slot }: ScheduleGridDraft) {
  router.push({
    name: 'booking-new',
    query: { draft: draftId, slot },
    state: { fromSchedule: true },
  })
}

function openReview () {
  router.push({ name: 'schedule', query: { ...route.query, date: selectedDate.value, mode: 'review' } })
}

function exitReview () {
  router.replace({ name: 'schedule', query: { ...route.query, date: selectedDate.value, mode: undefined } })
}

</script>

<template>
  <main class="schedule-page">
    <AppHeader
      :user="user"
      :loading="sessionLoading"
      :pending="sessionPending"
      :offline="offline"
      @login="router.push({ name: 'login' })"
      @logout="logout()"
    />
    <UiBanner
      v-if="logoutError"
      state="error"
      :text="logoutError.message"
      action-label="Повторить выход"
      @action="logout()"
    />
    <BookingReview
      v-if="reviewing"
      v-model:date="selectedDate"
      :schedule="schedule"
      :loading="scheduleLoading"
      :failed="!!scheduleError"
      @select="openEvent"
      @retry-schedule="refreshSchedule()"
      @exit="exitReview"
    />

    <template v-else>
      <WeekNavigation v-model="selectedDate" />
      <UiBanner
        v-if="bookingsError"
        state="error"
        text="Не удалось загрузить личные бронирования"
        action-label="Повторить"
        @action="refreshBookings()"
      />
      <div class="schedule-toolbar">
        <span>Аудитории</span>
        <span class="schedule-toolbar__note">Пример расписания</span>
        <UiFilterChip
          label="Фильтры"
          :count="filterCount"
          :selected="filterCount > 0"
          :removable="filterCount > 0"
          @click="filtersOpen = true"
          @remove="resetFilters"
        />
      </div>
      <div class="schedule-body">
        <ScheduleGrid
          v-if="schedule || gridLoading"
          :rooms="visibleRooms"
          :items="visibleItems"
          :loading="gridLoading"
          @select="openEvent"
          @edit-booking="router.push({ name: 'booking-edit', params: { id: $event } })"
          @edit-draft="openDraft"
        />
        <div
          v-if="sessionError || scheduleError || cacheMiss || scheduleEmpty"
          class="schedule-empty"
        >
          <UiEmptyState
            v-if="sessionError"
            title="Не удалось проверить сессию"
            description="Попробуйте подключиться ещё раз."
            icon="alert-triangle"
            action-label="Повторить"
            @action="refreshSession()"
          />
          <UiEmptyState
            v-else-if="scheduleError"
            title="Не удалось загрузить расписание"
            description="Проверьте подключение и попробуйте ещё раз."
            icon="alert-triangle"
            action-label="Повторить"
            @action="refreshSchedule()"
          />
          <UiEmptyState
            v-else-if="cacheMiss"
            title="Нет сохранённого расписания"
            description="Этот день ещё не загружали. Выберите сохранённый день или подключитесь к сети."
            icon="calendar"
          />
          <template v-else>
            <UiEmptyState
              v-if="filterCount"
              title="Мероприятия не найдены"
              description="Попробуйте изменить условия поиска."
              icon="funnel"
              action-label="Сбросить фильтры"
              @action="resetFilters"
            />
            <UiEmptyState
              v-else
              title="На этот день мероприятий нет"
              description="Выберите другой день или вернитесь к сегодняшнему расписанию."
              icon="calendar"
              action-label="Сегодня"
              @action="selectedDate = today()"
            />
          </template>
        </div>
      </div>

      <template v-if="user && !offline">
        <UiFab
          v-if="user.role === 'user' && !scheduleLoading"
          class="schedule-fab"
          label="Мои заявки"
          @click="router.push({ name: 'my-bookings', query: { entry: 'fab' } })"
        />
        <OrganizerScheduleMenu
          v-else-if="user.role === 'organizer' && !sessionPending"
          v-show="!scheduleLoading"
          class="schedule-fab"
          @review="openReview"
        />
      </template>
    </template>

    <UiBanner
      v-if="offline"
      class="schedule-offline"
      state="offline"
      :text="offlineText"
      action-label="Подключиться"
      @action="retryConnection"
    />
  </main>

  <UiSheet
    v-model:open="filtersOpen"
    title="Фильтры"
    description="Поиск по названию мероприятия, ответственному и аудитории."
    compact
  >
    <UiField
      v-model="search"
      label="Поиск"
      placeholder="Название или ответственный"
    />
    <UiField
      v-model="roomId"
      label="Аудитория"
      type="select"
      :options="roomOptions"
    />
    <template #actions>
      <UiButton
        variant="secondary"
        @click="resetFilters"
      >
        Сбросить
      </UiButton>
      <UiButton @click="filtersOpen = false">
        Готово
      </UiButton>
    </template>
  </UiSheet>

  <EventDetails
    v-if="selectedEvent"
    v-model:open="detailsOpen"
    :event="selectedEvent"
    :room-name="selectedRoom?.name"
  />
</template>

<style scoped src="../styles/schedule-page.css"></style>
