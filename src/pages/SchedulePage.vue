<script setup lang="ts">
import { computed, ref } from 'vue'

import AppHeader from '../components/AppHeader.vue'
import WeekNavigation from '../components/WeekNavigation.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import EventDetails from '../components/EventDetails.vue'
import { UiFilterChip, UiEmptyState, UiSheet, UiField, UiButton } from '../components/index.ts'

import { demoDate, events, rooms } from '../data/schedule.ts'

import type { ScheduleEvent } from '../types/schedule.ts'

const selectedDate = ref(demoDate)
const selectedEvent = ref<ScheduleEvent | null>(null)
const detailsOpen = ref(false)
const filtersOpen = ref(false)
const search = ref('')
const roomId = ref('')

const roomOptions = [
  { value: '', label: 'Все аудитории' },
  ...rooms.map(room => ({ value: room.id, label: room.name })),
]
const filterCount = computed(() => Number(!!search.value.trim()) + Number(!!roomId.value))
const visibleRooms = computed(() => rooms.filter(room => !roomId.value || room.id === roomId.value))
const visibleEvents = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('ru')
  return events.filter(event =>
    event.date === selectedDate.value &&
    (!roomId.value || event.roomId === roomId.value) &&
    `${event.title} ${event.responsible}`.toLocaleLowerCase('ru').includes(query)
  )
})
const selectedRoom = computed(() => rooms.find(room => room.id === selectedEvent.value?.roomId))

function resetFilters () {
  search.value = ''
  roomId.value = ''
}

function openEvent (event: ScheduleEvent) {
  selectedEvent.value = event
  detailsOpen.value = true
}

function handleEmptyAction () {
  if (filterCount.value) resetFilters()
  else selectedDate.value = demoDate
}
</script>

<template>
  <main class="schedule-page">
    <AppHeader />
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
        :rooms="visibleRooms"
        :events="visibleEvents"
        @select="openEvent"
      />
      <div
        v-if="!visibleEvents.length"
        class="schedule-empty"
      >
        <UiEmptyState
          :title="filterCount ? 'Мероприятия не найдены' : 'На этот день мероприятий нет'"
          :description="filterCount ? 'Попробуйте изменить условия поиска.' : 'Выберите другой день или вернитесь к сегодняшнему расписанию.'"
          :icon="filterCount ? 'funnel' : 'calendar'"
          :action-label="filterCount ? 'Сбросить фильтры' : 'Сегодня'"
          @action="handleEmptyAction"
        />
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
