<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BookingBatchForm from '../components/BookingBatchForm.vue'
import BookingBatchResultSheet from '../components/BookingBatchResult.vue'
import PageHeader from '../components/PageHeader.vue'
import UiBanner from '../components/UiBanner.vue'
import UiEmptyState from '../components/UiEmptyState.vue'

import { useBookingList } from '../composables/useBookingList.ts'
import { useBookingSubmission } from '../composables/useBookingSubmission.ts'
import { selectDraftSlot } from '../lib/booking-draft.ts'

import type { BookingDraft } from '../types/booking-draft.ts'

const props = defineProps<{ draftId: string }>()

const route = useRoute()
const router = useRouter()

const { data, error: loadError, refresh } = useBookingList()
const {
  draft, saveDraft, saveStatus, submit, sending, error: submitError, result,
} = useBookingSubmission(props.draftId, route.query.draft === undefined)

const formDraft = computed(() => {
  const current = draft.value
  const slot = route.query.slot
  if (!current || typeof slot !== 'string') return current
  if (slot === 'fields') return selectDraftSlot(current, null)
  if (!/^(0|[1-9]\d*)$/.test(slot)) return current

  return selectDraftSlot(current, Number(slot))
})

function changeDraft (next: BookingDraft) {
  saveDraft(next)

  if (route.query.draft !== next.id || route.query.slot !== undefined) {
    router.replace({ name: 'booking-new', query: { draft: next.id } })
  }
}

function goBack () {
  if (router.options.history.state.fromSchedule && router.options.history.state.back) {
    router.back()
  } else {
    router.replace({ name: 'my-bookings' })
  }
}

function clearDraftQuery () {
  router.replace({ name: 'booking-new', state: { submittedDraftId: props.draftId } })
}

function openSchedule () {
  const date = result.value?.bookings[0]?.date
  router.replace({ name: 'schedule', query: date ? { date } : {} })
}
</script>

<template>
  <main class="booking-new-page">
    <PageHeader
      title="Новая заявка"
      @back="goBack"
    />
    <UiEmptyState
      v-if="!formDraft"
      title="Черновик не найден"
      description="Выберите черновик в списке своих заявок."
      action-label="Мои заявки"
      @action="router.replace({ name: 'my-bookings' })"
    />
    <UiEmptyState
      v-else-if="loadError && !data"
      title="Не удалось загрузить аудитории"
      description="Проверьте подключение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh()"
    />
    <template v-else-if="data">
      <UiBanner
        v-if="saveStatus === 'unsaved'"
        state="error"
        text="Не удалось сохранить черновик на устройстве. Данные доступны в этой вкладке."
      />
      <BookingBatchForm
        :draft="formDraft"
        :rooms="data.rooms"
        :saving="sending || !!result"
        :stored="saveStatus === 'saved'"
        :error="submitError?.message"
        @change="changeDraft"
        @submit="submit(clearDraftQuery)"
      />
      <BookingBatchResultSheet
        v-if="result"
        :result="result"
        :rooms="data.rooms"
        @close="openSchedule"
      />
    </template>
    <p v-else>
      Загружаем аудитории…
    </p>
  </main>
</template>

<style scoped>
.booking-new-page {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  max-width: 560px;
  margin-inline: auto;
  background: var(--color-bg);
}
.booking-new-page > :deep(.ui-empty-state),
.booking-new-page > p {
  margin: auto var(--space-16-spacing);
}
</style>
