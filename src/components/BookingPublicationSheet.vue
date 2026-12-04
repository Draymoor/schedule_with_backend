<script setup lang="ts">
import { computed, ref } from 'vue'

import UiBadge from './UiBadge.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'
import UiIconButton from './UiIconButton.vue'
import UiSheet from './UiSheet.vue'

import { slotsOverlap } from '../lib/booking-form.ts'
import { formatCount } from '../lib/format-count.ts'

import type { OrganizerBooking, ScheduleRoom } from '../types/schedule.ts'

type PublicationBooking = OrganizerBooking & { canPublish: boolean, hasStaleMove: boolean }

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  bookings: PublicationBooking[]
  rooms: ScheduleRoom[]
  pending: boolean
  error: string
  unavailable: boolean
}>()
const emit = defineEmits<{ confirm: [ids: string[]] }>()

const excluded = ref(new Set<string>())
const selected = computed(() => props.bookings.filter(booking => booking.canPublish && !excluded.value.has(booking.id)))
const title = computed(() => `Опубликовать ${formatCount(selected.value.length, 'мероприятие', 'мероприятия', 'мероприятий')}`)
const ordered = computed(() => [...props.bookings].sort((a, b) => Number(b.canPublish) - Number(a.canPublish)))

const overlapMessage = computed(() => {
  const bookings = selected.value
  for (const [index, first] of bookings.entries()) {
    const second = bookings.slice(index + 1).find(other => slotsOverlap(first, other))
    if (second) {
      return `«${first.title}» и «${second.title}» пересекаются в одной аудитории. Снимите одну из заявок с публикации.`
    }
  }
  return ''
})
const canPublish = computed(() => !props.pending && !props.unavailable && selected.value.length > 0 && !overlapMessage.value)

function toggle (booking: PublicationBooking) {
  if (props.pending || !booking.canPublish) return

  if (excluded.value.has(booking.id)) {
    excluded.value.delete(booking.id)
  } else {
    excluded.value.add(booking.id)
  }
}

function publicationStatus (booking: PublicationBooking) {
  if (booking.hasStaleMove) return { value: 'draft' as const, label: 'Заявка изменилась' }
  if (!booking.canPublish) return { value: 'collision' as const, label: 'Пересечение' }
  if (excluded.value.has(booking.id)) return { value: 'draft' as const, label: 'Не будет размещена' }
  return { value: 'confirmed' as const, label: 'Будет размещена' }
}

function bookingDescription (booking: OrganizerBooking) {
  const roomName = props.rooms.find(room => room.id === booking.roomId)?.name ?? booking.roomId
  return `${booking.startTime}–${booking.endTime} · ${roomName}`
}

function togglePublicationLabel (booking: OrganizerBooking) {
  const action = excluded.value.has(booking.id) ? 'Вернуть в публикацию' : 'Снять с публикации'
  return `${action} — ${booking.title}`
}

function publish () {
  if (!canPublish.value) return

  emit('confirm', selected.value.map(booking => booking.id))
}
</script>

<template>
  <UiSheet
    v-model:open="open"
    :title="title"
    content-class="publication-sheet"
    hide-close
    :dismissible="!pending"
  >
    <p class="publication-note">
      Заявки, пересекающиеся с опубликованными мероприятиями, остаются в очереди
    </p>

    <div class="publication-list">
      <article
        v-for="booking in ordered"
        :key="booking.id"
        class="publication-card"
      >
        <div class="publication-card__info">
          <h3>{{ booking.title }}</h3>
          <p>{{ bookingDescription(booking) }}</p>
          <UiBadge v-bind="publicationStatus(booking)" />
        </div>

        <UiIconButton
          v-if="booking.canPublish"
          :icon="excluded.has(booking.id) ? 'plus' : 'x'"
          :label="togglePublicationLabel(booking)"
          variant="plain"
          :size="28"
          :disabled="pending"
          @click="toggle(booking)"
        />
      </article>
    </div>

    <p
      v-if="overlapMessage"
      class="publication-overlap"
    >
      {{ overlapMessage }}
    </p>

    <UiBanner
      v-if="error || unavailable"
      state="error"
      :text="error || 'Не удалось проверить актуальность заявок. Закройте окно и повторите загрузку.'"
    />

    <template #actions>
      <UiButton
        variant="secondary"
        :disabled="pending"
        @click="open = false"
      >
        Отмена
      </UiButton>
      <UiButton
        :loading="pending"
        :disabled="!canPublish"
        @click="publish"
      >
        Подтвердить
      </UiButton>
    </template>
  </UiSheet>
</template>

<style scoped>
:global(.ui-dialog.publication-sheet) {
  padding-top: var(--space-16-spacing);
}
:global(.publication-sheet .ui-dialog__grabber) {
  width: var(--space-32-sizing);
  background: var(--color-border-strong);
}
.publication-note,
.publication-card p {
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.publication-list {
  display: grid;
  gap: var(--space-8-spacing);
}
.publication-card {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-8-spacing);
  padding: var(--space-12-spacing);
  box-shadow: inset 0 0 0 1px var(--color-border);
  border-radius: var(--radius-12);
}
.publication-card__info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-4-spacing);
  min-width: 0;
  overflow-wrap: anywhere;
}
.publication-card .ui-badge {
  min-height: 22px;
}
.publication-card .ui-badge--collision {
  background: var(--color-status-pending-bg);
}
.publication-overlap {
  padding: var(--space-12-spacing);
  color: var(--color-status-pending);
  background: var(--color-collision-bg);
  border-radius: var(--radius-8);
  font: var(--typography-body-small);
}
</style>
