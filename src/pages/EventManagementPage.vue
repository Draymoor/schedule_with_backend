<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import EventDetails from '../components/EventDetails.vue'
import EventEditSheet from '../components/EventEditSheet.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import UiBanner from '../components/UiBanner.vue'
import UiButton from '../components/UiButton.vue'
import WeekNavigation from '../components/WeekNavigation.vue'

import { useEventEditor } from '../composables/useEventEditor.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { localDate } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleEvent } from '../types/schedule.ts'

const route = useRoute()
const router = useRouter()
const { date, schedule, loading, error: scheduleError, refresh } = useScheduleLayout()
const dayLabel = computed(() => localDate(date.value).toFormat('d MMMM'))

const { save, saving, error, stale, reset } = useEventEditor()
const selected = shallowRef<ScheduleEvent>()
const editing = ref(false)
const selectedRoom = computed(() => schedule.value?.rooms.find(room => room.id === selected.value?.roomId))

function openEvent (event: ScheduleEvent) {
  reset()
  selected.value = event
}

function closeEvent () {
  selected.value = undefined
  editing.value = false
}

watch(date, () => {
  closeEvent()
  reset()
})
onScopeDispose(closeEvent)

async function saveChanges (changes: BookingEditInput) {
  const original = selected.value
  if (!original) return

  const saved = await save(original, changes)
  if (selected.value !== original) return

  if (saved) {
    closeEvent()
    date.value = saved.date
  } else if (stale.value) {
    closeEvent()
  }
}
</script>

<template>
  <WeekNavigation v-model="date" />
  <div class="management-toolbar">
    <span>Управление · {{ dayLabel }}</span>
    <UiButton
      variant="ghost"
      size="small"
      @click="router.push({ name: 'schedule', query: { ...route.query, date }, hash: route.hash })"
    >
      Выйти
    </UiButton>
  </div>

  <UiBanner
    v-if="scheduleError"
    state="error"
    text="Не удалось загрузить расписание"
    action-label="Повторить"
    @action="refresh()"
  />
  <UiBanner
    v-if="stale && error && !selected"
    state="stale"
    :text="error.message"
  />
  <ScheduleGrid
    :rooms="schedule?.rooms ?? []"
    :items="schedule?.events ?? []"
    :loading="loading"
    @select="openEvent"
  />

  <template v-if="selected">
    <EventEditSheet
      v-if="editing"
      open
      :event="selected"
      :rooms="schedule?.rooms ?? []"
      :saving="saving"
      :error="error?.message"
      @save="saveChanges"
      @update:open="closeEvent"
    />
    <EventDetails
      v-else
      open
      :event="selected"
      :room-name="selectedRoom?.name"
      @update:open="closeEvent"
    >
      <template #actions>
        <UiButton @click="editing = true">
          Изменить
        </UiButton>
      </template>
    </EventDetails>
  </template>
</template>

<style scoped>
.management-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding-inline: var(--space-16-spacing);
  color: var(--color-text-secondary);
  font: var(--typography-label);
}
</style>
