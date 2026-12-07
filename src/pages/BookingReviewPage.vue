<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { refAutoReset } from '@vueuse/core'

import BookingPlacementSheet from '../components/BookingPlacementSheet.vue'
import BookingPublicationSheet from '../components/BookingPublicationSheet.vue'
import BookingReviewBar from '../components/BookingReviewBar.vue'
import ScheduleGrid from '../components/ScheduleGrid.vue'
import UiBanner from '../components/UiBanner.vue'
import UiButton from '../components/UiButton.vue'
import WeekNavigation from '../components/WeekNavigation.vue'

import { useOrganizerBookings } from '../composables/useOrganizerBookings.ts'
import { useBookingPlacement } from '../composables/useBookingPlacement.ts'
import { useBookingPublication } from '../composables/useBookingPublication.ts'
import { useBookingRejection } from '../composables/useBookingRejection.ts'
import { useBookingReviewGrid } from '../composables/useBookingReviewGrid.ts'
import { useScheduleLayout } from '../composables/useScheduleLayout.ts'
import { weekStart } from '../lib/calendar.ts'
import { formatCount } from '../lib/format-count.ts'

import type { BookingSlot } from '../types/schedule.ts'

const route = useRoute()
const router = useRouter()
const { date, schedule, loading, error: scheduleError, refresh: refreshSchedule, openEvent } = useScheduleLayout()

const week = computed(() => weekStart(date.value))
const { bookings, loading: bookingsLoading, error, refresh } = useOrganizerBookings(week)

const counts = computed(() => {
  const result: Record<string, number> = {}
  for (const booking of bookings.value) {
    result[booking.date] = (result[booking.date] ?? 0) + 1
  }
  return result
})
const otherDays = computed(() => Object.keys(counts.value).filter(day => day !== date.value).length)
const count = computed(() => bookingsLoading.value || error.value ? undefined : counts.value[date.value] ?? 0)

const {
  requests, moveCount, outdated, canMove, stage, remove, clear, publicationConflict,
} = useBookingReviewGrid(date, bookings, schedule)
const outdatedMove = computed(() => count.value === undefined ? undefined : outdated.value[0])
const items = computed(() => [...(schedule.value?.events ?? []), ...requests.value])
const conflicts = computed(() => requests.value.filter(request => request.hasConflict).length)
const publishable = computed(() => {
  if (!schedule.value || scheduleError.value || count.value === undefined) return undefined

  return requests.value.filter(request => request.canPublish).length
})

const { publish, pending, error: publishError, conflictMessage, reset } = useBookingPublication()
const publication = shallowRef<typeof requests.value>()
const conflictNotice = ref('')
const notice = refAutoReset('', 4000)

const { save, saving, error: placementError, stale: placementStale, reset: resetPlacement } = useBookingPlacement()
const { reject, rejecting, error: rejectionError, stale: rejectionStale, reset: resetRejection } = useBookingRejection()
const editing = shallowRef<(typeof requests.value)[number]>()

onScopeDispose(() => { editing.value = undefined })

watch(date, () => {
  editing.value = undefined
  resetPlacement()
  resetRejection()
  publication.value = undefined
  conflictNotice.value = ''
  notice.value = ''
  reset()
})

function openPlacement (id: string) {
  const booking = requests.value.find(item => item.id === id)
  if (!booking) return

  resetPlacement()
  resetRejection()
  editing.value = booking
}

async function savePlacement (placement: BookingSlot) {
  const sheet = editing.value
  if (!sheet) return

  const saved = await save(sheet.booking, placement)
  if (saved) remove([sheet.id])

  if (editing.value !== sheet) return

  if (saved) {
    editing.value = undefined
    date.value = saved.date
  } else if (placementStale.value) {
    editing.value = undefined
  }
}

async function confirmRejection () {
  const sheet = editing.value
  if (!sheet) return

  const rejected = await reject(sheet.booking)
  if (rejected) remove([sheet.id])

  if (editing.value !== sheet) return

  if (rejected) {
    editing.value = undefined
    notice.value = 'Заявка отклонена'
  } else if (rejectionStale.value) {
    editing.value = undefined
  }
}

function openPublication () {
  if (!publishable.value || pending.value) return

  reset()
  conflictNotice.value = ''
  notice.value = ''
  publication.value = requests.value
}

async function confirmPublication (ids: string[]) {
  const sheet = publication.value
  if (!sheet) return

  const items = sheet.filter(request => ids.includes(request.id)).map(request => request.publicationItem)
  const published = await publish(items)
  if (published !== undefined) remove(ids)
  if (sheet !== publication.value) return

  if (published !== undefined) {
    publication.value = undefined
    notice.value = `Опубликовано ${formatCount(published, 'мероприятие', 'мероприятия', 'мероприятий')}`
  } else if (conflictMessage.value) {
    conflictNotice.value = count.value === undefined || !schedule.value || scheduleError.value
      ? 'Не удалось проверить актуальность заявок. Обновите сетку.'
      : publicationConflict(items, conflictMessage.value)
    publication.value = undefined
  }
}

function discardMoves (id?: string) {
  conflictNotice.value = ''
  if (id) {
    remove([id])
  } else {
    clear()
  }
}
</script>

<template>
  <WeekNavigation
    v-model="date"
    :counts="counts"
  />
  <div class="review-toolbar">
    <template v-if="moveCount">
      <span>Локальные переносы · {{ moveCount }}</span>
      <UiButton
        variant="ghost"
        size="small"
        @click="discardMoves()"
      >
        Сбросить изменения
      </UiButton>
    </template>
    <template v-else>
      Аудитории
    </template>
  </div>

  <UiBanner
    v-if="scheduleError"
    state="error"
    text="Не удалось загрузить расписание"
    action-label="Повторить"
    @action="refreshSchedule()"
  />
  <UiBanner
    v-if="error"
    state="error"
    text="Не удалось загрузить входящие заявки"
    action-label="Повторить"
    @action="refresh()"
  />
  <UiBanner
    v-if="outdatedMove && !pending"
    state="stale"
    :text="`Заявка «${outdatedMove.title}» изменилась или уже рассмотрена.`"
    action-label="Сбросить перенос"
    @action="discardMoves(outdatedMove.id)"
  />
  <UiBanner
    v-else-if="conflictNotice"
    state="stale"
    :text="conflictNotice"
  />
  <UiBanner
    v-if="(placementStale || rejectionStale) && !editing"
    state="stale"
    text="Заявка изменилась или уже рассмотрена. Проверьте обновлённую сетку."
  />

  <ScheduleGrid
    :rooms="schedule?.rooms ?? []"
    :items="items"
    :loading="loading"
    :can-move="canMove"
    @move="stage"
    @select="openEvent"
    @edit-booking="openPlacement"
  />

  <BookingReviewBar
    :count="count"
    :other-days="otherDays"
    :conflicts="conflicts"
    :publishable="publishable"
    @exit="router.push({ name: 'schedule', query: { ...route.query, date }, hash: route.hash })"
    @publish="openPublication"
  />

  <div
    v-if="notice"
    class="review-notice"
  >
    {{ notice }}
  </div>

  <BookingPlacementSheet
    v-if="editing"
    open
    :booking="editing.booking"
    :placement="editing.publicationItem.placement"
    :rooms="schedule?.rooms ?? []"
    :conflicts="editing.conflicts"
    :saving="saving"
    :error="placementError?.message"
    :rejecting="rejecting"
    :rejection-error="rejectionError?.message"
    @save="savePlacement"
    @start-rejection="resetRejection"
    @reject="confirmRejection"
    @update:open="editing = undefined"
  />

  <BookingPublicationSheet
    v-if="publication"
    open
    :bookings="publication"
    :rooms="schedule?.rooms ?? []"
    :pending="pending"
    :error="publishError?.message ?? ''"
    :unavailable="publishable === undefined"
    @confirm="confirmPublication"
    @update:open="publication = undefined"
  />
</template>

<style scoped>
.review-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  height: 40px;
  padding-inline: var(--space-16-spacing);
  color: var(--color-text-secondary);
  font: var(--typography-label);
}
.review-notice {
  position: absolute;
  inset-inline: var(--space-16-spacing);
  bottom: 112px;
  z-index: 4;
  max-width: 560px;
  margin-inline: auto;
  padding: var(--space-12-spacing) var(--space-16-spacing);
  border-radius: var(--radius-12);
  box-shadow: var(--shadow-sheet);
  color: var(--color-on-accent);
  background: var(--color-text-primary);
  font: var(--typography-button);
  text-align: center;
  pointer-events: none;
}
</style>
