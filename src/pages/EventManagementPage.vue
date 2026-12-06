<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import EventDetails from '../components/EventDetails.vue'
import EventEditSheet from '../components/EventEditSheet.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import UiActionBar from '../components/UiActionBar.vue'
import UiBanner from '../components/UiBanner.vue'
import UiButton from '../components/UiButton.vue'
import UiModal from '../components/UiModal.vue'
import WeekNavigation from '../components/WeekNavigation.vue'

import { useEventEditor } from '../composables/useEventEditor.ts'
import { useEventManagementGrid } from '../composables/useEventManagementGrid.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { fullDate, localDate } from '../lib/calendar.ts'

import type { BookingEditInput, ScheduleEvent } from '../types/schedule.ts'

const route = useRoute()
const router = useRouter()
const { date, schedule, loading, error: scheduleError, refresh } = useScheduleLayout()
const dayLabel = computed(() => localDate(date.value).toFormat('d MMMM'))

const {
  items, moveCount, outdated, firstConflict, canMove, stage, remove, clear, originalEvent,
  apply, applying, applyError, canApply,
} = useEventManagementGrid(date, schedule)
const outdatedMove = computed(() => outdated.value[0])

const { save, cancel, pending, error, stale, reset } = useEventEditor()
const selected = shallowRef<{ event: ScheduleEvent, original: ScheduleEvent }>()
const view = ref<'details' | 'edit' | 'cancel'>('details')

function roomName (event: ScheduleEvent) {
  return schedule.value?.rooms.find(room => room.id === event.roomId)?.name ?? event.roomId
}

function openEvent (event: ScheduleEvent) {
  const original = originalEvent(event.id)
  if (!original || applying.value) return

  reset()
  selected.value = { event, original }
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
  const selection = selected.value
  if (!selection) return

  const saved = await save(selection.original, changes)
  if (saved) remove([selection.original.id])
  if (selected.value !== selection) return

  if (saved) {
    closeEvent()
    date.value = saved.date
  } else if (stale.value) {
    closeEvent()
  }
}

async function confirmCancellation () {
  const selection = selected.value
  if (!selection) return

  const cancelled = await cancel(selection.original)
  if (cancelled) remove([selection.original.id])
  if (selected.value !== selection) return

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
  <template v-if="moveCount && !applying">
    <UiBanner
      v-if="outdatedMove"
      state="stale"
      :text="`${fullDate(outdatedMove.date)} · Мероприятие «${outdatedMove.title}» изменилось или уже отменено.`"
      action-label="Сбросить перенос"
      @action="remove([outdatedMove.id])"
    />
    <UiBanner
      v-else-if="firstConflict"
      state="stale"
      :text="`${fullDate(firstConflict.date)} · «${firstConflict.title}» пересекается с «${firstConflict.otherTitle}».`"
      :action-label="firstConflict.date === date ? '' : 'Открыть день'"
      @action="date = firstConflict.date"
    />
    <UiBanner
      v-else-if="applyError"
      state="error"
      :text="applyError.message"
    />
  </template>

  <ScheduleGrid
    :rooms="schedule?.rooms ?? []"
    :items="items"
    :loading="loading"
    :can-move="canMove"
    @select="openEvent"
    @move="stage"
  />

  <UiActionBar
    v-if="moveCount"
    class="management-actions"
  >
    <UiButton
      class="management-actions__reset"
      variant="secondary"
      :disabled="applying"
      @click="clear"
    >
      Сбросить
    </UiButton>
    <UiButton
      :disabled="!canApply"
      :loading="applying"
      @click="apply()"
    >
      Применить изменения · {{ moveCount }}
    </UiButton>
  </UiActionBar>

  <template v-if="selected">
    <EventEditSheet
      v-if="view === 'edit'"
      open
      :event="selected.event"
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
      :description="`«${selected.original.title}»`"
      :dismissible="!pending"
      @update:open="backToDetails"
    >
      <p class="cancellation-interval">
        {{ fullDate(selected.original.date) }} · {{ selected.original.startTime }}–{{ selected.original.endTime }} · {{ roomName(selected.original) }}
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
      :event="selected.event"
      :room-name="roomName(selected.event)"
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
.management-actions .management-actions__reset {
  flex: none;
}
</style>
