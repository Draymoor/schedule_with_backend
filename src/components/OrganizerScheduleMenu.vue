<script setup lang="ts">
import { ref } from 'vue'

import OrganizerModeSheet from './OrganizerModeSheet.vue'
import UiFab from './UiFab.vue'

import { useOrganizerBookingCount } from '../composables/useOrganizerBookingCount.ts'

defineEmits<{ review: [], manage: [] }>()

const { count, failed, refresh } = useOrganizerBookingCount()

const open = ref(false)
</script>

<template>
  <div class="organizer-schedule-menu">
    <UiFab
      icon="pencil"
      label="Управление расписанием"
      :count="count"
      @click="open = true"
    />

    <OrganizerModeSheet
      v-model:open="open"
      :count="count"
      :failed="failed"
      @retry="refresh()"
      @review="$emit('review')"
      @manage="$emit('manage')"
    />
  </div>
</template>

<style scoped>
.organizer-schedule-menu {
  display: flex;
}
</style>
