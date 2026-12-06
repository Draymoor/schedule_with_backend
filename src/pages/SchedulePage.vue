<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'

import WeekNavigation from '../components/WeekNavigation.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import OrganizerScheduleMenu from '../components/OrganizerScheduleMenu.vue'
import { UiFilterChip, UiEmptyState, UiSheet, UiField, UiButton, UiBanner, UiFab } from '../components/index.ts'

import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { useCalendarSelection } from '../composables/useCalendarSelection.ts'
import { useMyBookings } from '../composables/useMyBookings.ts'
import { useSessionStore } from '../stores/session.ts'
import { today } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleGridDraft } from '../types/schedule.ts'

const CalendarExportSheet = defineAsyncComponent(() => import('../components/CalendarExportSheet.vue'))

const router = useRouter()
const route = useRoute()

const session = useSessionStore()
const { refresh: refreshSession } = session
const { user, pending: sessionPending, error: sessionError } = storeToRefs(session)

const {
  date: selectedDate,
  schedule,
  offline,
  cacheMiss,
  loading: scheduleLoading,
  error: scheduleError,
  refresh: refreshSchedule,
  search,
  roomId,
  openEvent,
  exporting,
} = useScheduleLayout()

const { events: exportEvents, rooms: exportRooms, selectedIds, toggle, clear } = useCalendarSelection()
const exportOpen = ref(false)
watch(exporting, active => {
  if (active) return

  exportOpen.value = false
  clear()
})

function selectEvent (event: ScheduleEvent) {
  if (exporting.value) {
    toggle(event)
  } else {
    openEvent(event)
  }
}

const {
  items: bookingItems,
  loading: bookingsLoading,
  error: bookingsError,
  refresh: refreshBookings,
} = useMyBookings(selectedDate, schedule)

const rooms = computed(() => schedule.value?.rooms ?? [])
const roomOptions = computed(() => [
  { value: '', label: 'Все аудитории' },
  ...rooms.value.map(room => ({ value: room.id, label: room.name })),
])

const filtersOpen = ref(false)
const filterCount = computed(() => Number(!!search.value.trim()) + Number(!!roomId.value))
const visibleRooms = computed(() => rooms.value.filter(room => !roomId.value || room.id === roomId.value))
const visibleItems = computed(() => {
  const day = schedule.value
  if (!day) return []

  const query = search.value.trim().toLocaleLowerCase('ru')
  const items = exporting.value ? day.events : [...day.events, ...bookingItems.value]
  return items.filter(item => {
    if (roomId.value && item.roomId !== roomId.value) return false
    const text = 'responsible' in item ? `${item.title} ${item.responsible}` : item.title
    return text.toLocaleLowerCase('ru').includes(query)
  })
})
const gridLoading = computed(() => scheduleLoading.value && !schedule.value && !sessionError.value)
const scheduleEmpty = computed(() => {
  if (!schedule.value || (!exporting.value && (bookingsLoading.value || bookingsError.value))) return false

  return visibleItems.value.length === 0
})

function resetFilters () {
  search.value = ''
  roomId.value = ''
}

function openDraft ({ draftId, slot }: ScheduleGridDraft) {
  router.push({
    name: 'booking-new',
    query: { draft: draftId, slot },
    state: { fromSchedule: true },
  })
}

function openOrganizerPage (name: 'booking-review' | 'event-management') {
  router.push({ name, query: { ...route.query, date: selectedDate.value }, hash: route.hash })
}
</script>

<template>
  <WeekNavigation v-model="selectedDate" />
  <UiBanner
    v-if="bookingsError && !exporting"
    state="error"
    text="Не удалось загрузить личные бронирования"
    action-label="Повторить"
    @action="refreshBookings()"
  />
  <div class="schedule-toolbar">
    <span>Аудитории</span>
    <span
      v-if="!exporting"
      class="schedule-toolbar__note"
    >Пример расписания</span>
    <UiFilterChip
      v-if="!exporting || filterCount"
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
      :selected-ids="exporting ? selectedIds : undefined"
      @select="selectEvent"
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
      v-if="exporting"
      class="schedule-fab"
      icon="download"
      label="Экспорт в календарь"
      :count="exportEvents.length"
      :disabled="!exportEvents.length"
      @click="exportOpen = true"
    />
    <UiFab
      v-else-if="user.role === 'user' && !scheduleLoading"
      class="schedule-fab"
      label="Мои заявки"
      @click="router.push({ name: 'my-bookings', query: { entry: 'fab' } })"
    />
    <OrganizerScheduleMenu
      v-if="user.role === 'organizer' && !sessionPending"
      v-show="!scheduleLoading && !exporting"
      class="schedule-fab"
      @review="openOrganizerPage('booking-review')"
      @manage="openOrganizerPage('event-management')"
    />
  </template>

  <CalendarExportSheet
    v-if="exporting && exportOpen"
    v-model:open="exportOpen"
    :events="exportEvents"
    :rooms="exportRooms"
    @downloaded="exporting = false"
  />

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
</template>

<style scoped src="../styles/schedule-page.css"></style>
