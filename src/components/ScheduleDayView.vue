<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'

import CompactEventList from './CompactEventList.vue'
import ScheduleGrid from './ScheduleGrid.vue'
import UiButton from './UiButton.vue'
import UiEmptyState from './UiEmptyState.vue'
import UiField from './UiField.vue'
import UiFilterChip from './UiFilterChip.vue'
import UiSheet from './UiSheet.vue'

import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { today } from '../lib/calendar.ts'
import { needsCompactList } from '../lib/schedule-grid.ts'
import { useSessionStore } from '../stores/session.ts'

import type { ScheduleEvent, ScheduleGridDraft, ScheduleGridItem } from '../types/schedule.ts'

const props = withDefaults(defineProps<{
  items: ScheduleGridItem[]
  itemsReady?: boolean
  selectedIds?: ReadonlySet<string>
  toolbarNote?: string
  alwaysShowFilters?: boolean
}>(), { itemsReady: true })
defineEmits<{
  select: [event: ScheduleEvent]
  editBooking: [id: string]
  editDraft: [draft: ScheduleGridDraft]
}>()

const { date, schedule, loading, error, refresh, cacheMiss, search, roomId } = useScheduleLayout()
const session = useSessionStore()
const { error: sessionError } = storeToRefs(session)

const rooms = computed(() => schedule.value?.rooms ?? [])
const roomOptions = computed(() => [
  { value: '', label: 'Все аудитории' },
  ...rooms.value.map(room => ({ value: room.id, label: room.name })),
])
const filtersOpen = ref(false)
const filterCount = computed(() => Number(!!search.value.trim()) + Number(!!roomId.value))
const visibleRooms = computed(() => rooms.value.filter(room => !roomId.value || room.id === roomId.value))
const visibleItems = computed(() => {
  const roomIds = new Set(visibleRooms.value.map(room => room.id))
  const query = search.value.trim().toLocaleLowerCase('ru')
  return props.items.filter(item => {
    if (!roomIds.has(item.roomId)) return false
    const text = 'responsible' in item ? `${item.title} ${item.responsible}` : item.title
    return text.toLocaleLowerCase('ru').includes(query)
  })
})
const showList = computed(() => needsCompactList(visibleItems.value, visibleRooms.value))

const gridLoading = computed(() => loading.value && !schedule.value && !sessionError.value)
const empty = computed(() => !!schedule.value && props.itemsReady && !visibleItems.value.length)

function resetFilters () {
  search.value = ''
  roomId.value = ''
}
</script>

<template>
  <div class="schedule-toolbar">
    <span>Аудитории</span>
    <CompactEventList
      v-if="showList"
      :date="date"
      :items="visibleItems"
      :rooms="visibleRooms"
      :selected-ids="selectedIds"
      @select="$emit('select', $event)"
      @edit-booking="$emit('editBooking', $event)"
      @edit-draft="$emit('editDraft', $event)"
    />
    <span
      v-else-if="toolbarNote"
      class="schedule-toolbar__note"
    >{{ toolbarNote }}</span>
    <UiFilterChip
      v-if="alwaysShowFilters || filterCount"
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
      :selected-ids="selectedIds"
      @select="$emit('select', $event)"
      @edit-booking="$emit('editBooking', $event)"
      @edit-draft="$emit('editDraft', $event)"
    />
    <div
      v-if="sessionError || error || cacheMiss || empty"
      class="schedule-empty"
    >
      <UiEmptyState
        v-if="sessionError"
        title="Не удалось проверить сессию"
        description="Попробуйте подключиться ещё раз."
        icon="alert-triangle"
        action-label="Повторить"
        @action="session.refresh()"
      />
      <UiEmptyState
        v-else-if="error"
        title="Не удалось загрузить расписание"
        description="Проверьте подключение и попробуйте ещё раз."
        icon="alert-triangle"
        action-label="Повторить"
        @action="refresh()"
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
          @action="date = today()"
        />
      </template>
    </div>
  </div>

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

<style scoped src="../styles/schedule-day-view.css"></style>
