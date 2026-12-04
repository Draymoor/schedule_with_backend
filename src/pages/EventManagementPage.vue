<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import EventDetails from '../components/EventDetails.vue'
import EventEditSheet from '../components/EventEditSheet.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import UiBanner from '../components/UiBanner.vue'
import UiButton from '../components/UiButton.vue'
import UiModal from '../components/UiModal.vue'
import WeekNavigation from '../components/WeekNavigation.vue'

import { useEventEditor } from '../composables/useEventEditor.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { fullDate, localDate } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleEvent } from '../types/schedule.ts'

const route = useRoute()
const router = useRouter()
const { date, schedule, loading, error: scheduleError, refresh } = useScheduleLayout()
const dayLabel = computed(() => localDate(date.value).toFormat('d MMMM'))

const { save, cancel, pending, error, stale, reset } = useEventEditor()
const selected = shallowRef<ScheduleEvent>()
const view = ref<'details' | 'edit' | 'cancel'>('details')
const selectedRoom = computed(() => schedule.value?.rooms.find(room => room.id === selected.value?.roomId))

function openEvent (event: ScheduleEvent) {
  reset()
  selected.value = event
}

function closeEvent () {
  selected.value = undefined
  view.value = 'details'
}

function backToDetails () {
  if (pending.value) return

  reset()
  view.value = 'details'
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

async function confirmCancellation () {
  const original = selected.value
  if (!original) return

  const cancelled = await cancel(original)
  if (selected.value !== original) return

  if (cancelled || stale.value) closeEvent()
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
      v-if="view === 'edit'"
      open
      :event="selected"
      :rooms="schedule?.rooms ?? []"
      :saving="pending"
      :error="error?.message"
      @save="saveChanges"
      @update:open="closeEvent"
    />
    <UiModal
      v-else-if="view === 'cancel'"
      open
      title="Отменить мероприятие?"
      :description="`«${selected.title}»`"
      :dismissible="!pending"
      @update:open="backToDetails"
    >
      <p class="cancellation-interval">
        {{ fullDate(selected.date) }} · {{ selected.startTime }}–{{ selected.endTime }} · {{ selectedRoom?.name ?? selected.roomId }}
      </p>
      <UiBanner
        v-if="error"
        state="error"
        :text="error.message"
      />

      <template #actions>
        <UiButton
          variant="secondary"
          :disabled="pending"
          @click="backToDetails"
        >
          Назад
        </UiButton>
        <UiButton
          variant="danger"
          :loading="pending"
          @click="confirmCancellation"
        >
          Отменить
        </UiButton>
      </template>
    </UiModal>
    <EventDetails
      v-else
      open
      :event="selected"
      :room-name="selectedRoom?.name"
      @update:open="closeEvent"
    >
      <template #actions>
        <UiButton @click="view = 'edit'">
          Изменить
        </UiButton>
        <UiButton
          variant="danger"
          @click="view = 'cancel'"
        >
          Отменить мероприятие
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
.cancellation-interval {
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
</style>
