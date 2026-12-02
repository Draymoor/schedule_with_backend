<script setup lang="ts">
import { computed } from 'vue'

import UiButton from './UiButton.vue'
import UiIcon from './UiIcon.vue'
import UiSheet from './UiSheet.vue'

import { localDate } from '../lib/calendar.ts'

import type { BookingBatchResult, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{ result: BookingBatchResult, rooms: ScheduleRoom[] }>()
const emit = defineEmits<{ close: [] }>()

const groups = computed(() => {
  const conflicts = new Map(props.result.conflicts.map(({ bookingId, events }) => [bookingId, events]))
  const entries = props.result.bookings.map(booking => ({
    booking,
    events: conflicts.get(booking.id) ?? [],
  }))

  return [
    { title: 'Пересечения', entries: entries.filter(entry => entry.events.length) },
    { title: 'На согласовании', entries: entries.filter(entry => !entry.events.length) },
  ]
})

// сложно читать
const summary = computed(() => {
  const total = props.result.bookings.length
  const plural = new Intl.PluralRules('ru').select(total)
  const labels = { one: 'заявка отправлена', few: 'заявки отправлены' }
  const sent = plural === 'one' || plural === 'few' ? labels[plural] : 'заявок отправлено'
  const collisions = props.result.conflicts.length
  return collisions ? `${total} ${sent} · ${collisions} с пересечением` : `${total} ${sent}`
})

function roomName (id: string) {
  return props.rooms.find(room => room.id === id)?.name ?? id
}
</script>

<template>
  <UiSheet
    open
    title="Результат проверки"
    content-class="booking-result"
    close-variant="muted"
    @update:open="emit('close')"
  >
    <p class="booking-result__summary">
      {{ summary }}
    </p>
    <template
      v-for="group in groups"
      :key="group.title"
    >
      <section
        v-if="group.entries.length"
        class="booking-result__group"
      >
        <h3>{{ group.title }} · {{ group.entries.length }}</h3>
        <article
          v-for="{ booking, events } in group.entries"
          :key="booking.id"
          class="booking-result__entry"
        >
          <h4>{{ booking.title }}</h4>
          <p class="booking-result__details">
            {{ localDate(booking.date).toFormat('ccc, d MMMM') }} · {{ booking.startTime }}–{{ booking.endTime }} · {{ roomName(booking.roomId) }}
          </p>
          <div
            v-for="event in events"
            :key="event.id"
            class="booking-result__collision"
          >
            <UiIcon
              name="alert-triangle"
              :size="14"
            />
            <div>
              <p>Пересекается с «{{ event.title }}»</p>
              <p>{{ roomName(event.roomId) }} · {{ event.startTime }}–{{ event.endTime }}</p>
            </div>
          </div>
        </article>
      </section>
    </template>

    <p class="booking-result__note">
      <template v-if="result.conflicts.length">
        Пересекающиеся заявки сохранены и ждут решения организатора.
      </template>
      Статусы — в разделе «Мои заявки».
    </p>

    <template #actions>
      <UiButton @click="emit('close')">
        В расписание
      </UiButton>
    </template>
  </UiSheet>
</template>

<style scoped>
:global(.ui-dialog.booking-result) {
  max-height: 88dvh;
}
.booking-result__summary,
.booking-result__details,
.booking-result__note {
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.booking-result__group {
  display: grid;
  gap: var(--space-16-spacing);
}
.booking-result__group h3 {
  color: var(--color-text-secondary);
  font: var(--typography-label);
}
.booking-result__entry {
  display: grid;
  gap: 6px;
  padding: var(--space-12-spacing) var(--space-16-spacing);
  box-shadow: inset 0 0 0 1px var(--color-border);
  border-radius: var(--radius-12);
  overflow-wrap: anywhere;
}
.booking-result__entry h4 {
  margin: 0;
  font: var(--typography-heading-card);
}
.booking-result__details::first-letter {
  text-transform: uppercase;
}
.booking-result__collision {
  display: flex;
  align-items: center;
  gap: var(--space-8-spacing);
  padding: var(--space-8-spacing) var(--space-12-spacing);
  border-radius: var(--radius-8);
  background: var(--color-collision-bg);
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.booking-result__collision > .ui-icon {
  color: var(--color-text-primary);
}
.booking-result__collision p:first-child {
  color: var(--color-status-pending);
}
.booking-result__note {
  padding: var(--space-12-spacing) var(--space-16-spacing);
  border-radius: var(--radius-12);
  background: var(--color-surface-muted);
}
</style>
