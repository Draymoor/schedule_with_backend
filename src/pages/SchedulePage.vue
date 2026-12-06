<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'

import ScheduleBrowse from '../components/ScheduleBrowse.vue'
import ScheduleExport from '../components/ScheduleExport.vue'
import WeekNavigation from '../components/WeekNavigation.vue'

import { useScheduleLayout } from '../composables/useScheduleLayout.ts'

const { date, exporting } = useScheduleLayout()
const content = useTemplateRef('content')

function getGrid () {
  return content.value?.querySelector<HTMLElement>('.schedule-grid')
}

watch(exporting, async () => {
  const previous = getGrid()
  if (!previous) return

  // Сетка заканчивается в 24:00, а первый час зависит от карточек режима.
  const offsetFromEnd = previous.scrollHeight - previous.scrollTop
  const left = previous.scrollLeft
  await nextTick()

  const current = getGrid()
  if (current) current.scrollTo(left, current.scrollHeight - offsetFromEnd)
})
</script>

<template>
  <WeekNavigation v-model="date" />

  <div
    ref="content"
    class="schedule-content"
  >
    <KeepAlive include="ScheduleBrowse">
      <ScheduleExport
        v-if="exporting"
        @done="exporting = false"
      />
      <ScheduleBrowse
        v-else
        :date="date"
      />
    </KeepAlive>
  </div>
</template>

<style scoped>
.schedule-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.schedule-content > :deep(.schedule-fab) {
  position: absolute;
  right: var(--space-16-spacing);
  bottom: var(--space-16-spacing);
  z-index: 4;
}
</style>
