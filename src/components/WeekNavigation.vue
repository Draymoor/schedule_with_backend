<script setup lang="ts">
import { computed } from 'vue'

import UiButton from './UiButton.vue'
import UiIconButton from './UiIconButton.vue'

import {
  localDate,
  shiftDate,
  today,
  weekDays,
  weekLabel,
} from '../lib/calendar.ts'

const date = defineModel<string>({ required: true })
withDefaults(
  defineProps<{ currentDay?: string; counts?: Record<string, number> }>(),
  { currentDay: today }
)
const days = computed(() => weekDays(date.value))
</script>

<template>
  <nav class="week-navigation">
    <div class="week-range">
      <p>{{ weekLabel(date) }}</p>
      <div class="week-actions">
        <UiButton
          variant="ghost"
          size="small"
          @click="date = today()"
        >
          Сегодня
        </UiButton>
        <UiIconButton
          icon="chevron-left"
          label="Предыдущая неделя"
          :size="28"
          @click="date = shiftDate(date, -7)"
        />
        <UiIconButton
          icon="chevron-right"
          label="Следующая неделя"
          :size="28"
          @click="date = shiftDate(date, 7)"
        />
      </div>
    </div>
    <div class="day-strip">
      <button
        v-for="day in days"
        :key="day"
        type="button"
        class="day-chip"
        :class="{ selected: day === date, today: day === currentDay }"
        :title="localDate(day).toFormat('cccc, d MMMM')"
        @click="date = day"
      >
        <span class="weekday">{{ localDate(day).toFormat('ccc') }}</span>
        <span class="day-number">{{ localDate(day).day }}</span>
        <span
          v-if="counts?.[day]"
          class="day-count"
        >{{ counts[day] }}</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
.week-navigation {
  background: var(--color-surface);
  flex: none;
}
.week-range {
  height: 44px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.week-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
.day-strip {
  height: 58px;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
  padding: 2px 14px;
}
.day-chip {
  position: relative;
  height: 54px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-12);
  background: var(--color-surface);
  color: var(--color-text-primary);
}
.weekday {
  font: var(--typography-label);
  text-transform: uppercase;
  color: var(--color-text-secondary);
}
.day-number {
  font: var(--typography-heading-card);
}
.day-count {
  position: absolute;
  top: -3px;
  right: -3px;
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding-inline: var(--space-4-spacing);
  border-radius: var(--radius-full);
  color: var(--color-on-accent);
  background: var(--color-accent);
  font: var(--typography-time);
}
.selected .day-count {
  background: var(--color-surface);
  color: var(--color-accent);
}
.day-chip.today {
  border-color: var(--color-accent);
}
.day-chip.today:not(.selected) .day-number {
  color: var(--color-accent);
}
.day-chip.selected {
  color: var(--color-on-accent);
  background: var(--color-accent);
  border-color: var(--color-accent);
}
.selected .weekday {
  color: var(--color-on-accent);
}
</style>
