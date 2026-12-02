<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import BookingBatchForm from '../components/BookingBatchForm.vue'
import BookingBatchResultSheet from '../components/BookingBatchResult.vue'
import PageHeader from '../components/PageHeader.vue'
import UiBanner from '../components/UiBanner.vue'
import UiEmptyState from '../components/UiEmptyState.vue'

import { ApiError, requestJson } from '../api.ts'
import { useBookingList } from '../composables/useBookingList.ts'
import { today, weekStart } from '../lib/calendar.ts'
import { useBookingDraftStore } from '../stores/booking-drafts.ts'
import { useSessionStore } from '../stores/session.ts'

import type { BookingDraft } from '../types/booking-draft.ts'
import type { BookingBatchInput, BookingBatchResult, MyBookingsResponse } from '../types/schedule.ts'

const route = useRoute()
const router = useRouter()
const client = useQueryClient()

const session = useSessionStore()
const owner = session.user!.id

const drafts = useBookingDraftStore()
const { data, error: loadError, refresh } = useBookingList()

const draft = shallowRef<BookingDraft>()
const saveStatus = ref<'saved' | 'unsaved'>()
const result = shallowRef<BookingBatchResult>()

// почему не key в родительском компоненте
watch(() => route.query.draft, id => {
  if (typeof id === 'string') {
    if (draft.value?.id === id) return
    draft.value = drafts.list(owner).find(item => item.id === id)

    if (draft.value) {
      saveStatus.value = drafts.hasUnsavedChanges(owner, id) ? 'unsaved' : 'saved'
    } else {
      saveStatus.value = undefined
    }
    return
  }

  if (!result.value) {
    saveStatus.value = undefined

    draft.value = {
      id: crypto.randomUUID(),
      title: '',
      fields: { roomId: '', date: today(), startTime: '', endTime: '' },
      slots: [],
      editingIndex: null,
    }
  }
}, { immediate: true })

function saveDraft (next: BookingDraft) {
  saveStatus.value = drafts.save(owner, next) ? 'saved' : 'unsaved'
  draft.value = next
  if (route.query.draft !== next.id) {
    router.replace({ name: 'booking-new', query: { draft: next.id } })
  }
}

const submission = useMutation({
  mutationFn: (input: BookingBatchInput) =>
    requestJson<BookingBatchResult>('/me/bookings', { method: 'POST', json: input }),
  networkMode: 'always',
  retry: false,
  onSuccess: async (created, input) => {
    const sent = drafts.list(owner).find(item => item.requestId === input.requestId)
    if (sent) drafts.remove(owner, sent.id)

    client.setQueryData<MyBookingsResponse>(['bookings', owner], current => {
      if (!current) return
      const knownIds = new Set(current.bookings.map(booking => booking.id))
      const newBookings = created.bookings.filter(booking => !knownIds.has(booking.id))
      return { ...current, bookings: [...newBookings, ...current.bookings] }
    })
    const weeks = new Set(created.bookings.map(booking => weekStart(booking.date)))
    await Promise.all(Array.from(weeks, week =>
      client.resetQueries({ queryKey: ['bookings', week, owner], exact: true })
    ))
  },
  onError: async (error, input) => {
    if (!(error instanceof ApiError) || error.status >= 500) return
    const sent = drafts.list(owner).find(item => item.requestId === input.requestId)
    if (sent) {
      const unlocked = { ...sent }
      delete unlocked.requestId
      const saved = drafts.save(owner, unlocked)

      if (draft.value?.id === sent.id) {
        draft.value = unlocked
        saveStatus.value = saved ? 'saved' : 'unsaved'
      }
    }
    if (error.status === 401 && session.user?.id === owner) await session.refresh()
  },
})
const { isPending: sending, error: submitError } = submission

function submit () {
  const current = draft.value
  if (!current || !current.slots.length || sending.value || result.value) return

  const requestId = current.requestId ?? current.id
  saveDraft({ ...current, requestId })
  submission.mutate({ title: current.title, slots: current.slots, requestId }, {
    onSuccess: response => {
      if (draft.value?.id !== current.id) return
      saveStatus.value = undefined
      result.value = response
      router.replace({ name: 'booking-new' })
    },
  })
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
      @back="router.replace({ name: 'my-bookings' })"
    />
    <UiEmptyState
      v-if="!draft"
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
        :draft="draft"
        :rooms="data.rooms"
        :saving="sending || !!result"
        :stored="saveStatus === 'saved'"
        :error="submitError?.message"
        @change="saveDraft"
        @submit="submit"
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
