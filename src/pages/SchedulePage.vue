<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppHeader from '../components/AppHeader.vue'
import WeekNavigation from '../components/WeekNavigation.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import EventDetails from '../components/EventDetails.vue'
import { UiFilterChip, UiEmptyState, UiSheet, UiField, UiButton, UiBanner } from '../components/index.ts'

import { useSchedule } from '../composables/useSchedule.ts'
import { useSession } from '../composables/useSession.ts'
import { today } from '../lib/calendar.ts'

import type { ScheduleEvent } from '../types/schedule.ts'

const router = useRouter()
const {
  user,
  loading: sessionLoading,
  pending: sessionPending,
  error: sessionError,
  refresh: refreshSession,
  logout,
  logoutError,
} = useSession()
const selectedDate = ref(today())
const selectedEvent = ref<ScheduleEvent | null>(null)
const detailsOpen = ref(false)
const filtersOpen = ref(false)
const search = ref('')
const roomId = ref('')

const {
  schedule,
  loading: scheduleLoading,
  error: scheduleError,
  refresh: refreshSchedule,
} = useSchedule(selectedDate)
const rooms = computed(() => schedule.value?.rooms ?? [])
const roomOptions = computed(() => [
  { value: '', label: 'Все аудитории' },
  ...rooms.value.map(room => ({ value: room.id, label: room.name })),
])
const filterCount = computed(() => Number(!!search.value.trim()) + Number(!!roomId.value))
const visibleRooms = computed(() => rooms.value.filter(room => !roomId.value || room.id === roomId.value))
const visibleEvents = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('ru')
  return (schedule.value?.events ?? []).filter(event =>
    (!roomId.value || event.roomId === roomId.value) &&
    `${event.title} ${event.responsible}`.toLocaleLowerCase('ru').includes(query)
  )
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

</script>

<template>
  <main class="schedule-page">
    <AppHeader
      :user="user"
      :loading="sessionLoading"
      :pending="sessionPending"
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
    <WeekNavigation v-model="selectedDate" />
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
        v-if="schedule"
        :rooms="visibleRooms"
        :events="visibleEvents"
        @select="openEvent"
      />
      <div
        v-if="sessionError || scheduleLoading || scheduleError || !visibleEvents.length"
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
          v-else-if="scheduleLoading"
          title="Загружаем расписание"
          description="Получаем аудитории и события за выбранный день."
        />
        <UiEmptyState
          v-else-if="scheduleError"
          title="Не удалось загрузить расписание"
          description="Проверьте подключение и попробуйте ещё раз."
          icon="alert-triangle"
          action-label="Повторить"
          @action="refreshSchedule()"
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
