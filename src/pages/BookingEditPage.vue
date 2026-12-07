<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'

import BookingEditForm from '../components/BookingEditForm.vue'
import PageHeader from '../components/PageHeader.vue'
import UiEmptyState from '../components/UiEmptyState.vue'

import { useBookingEditor } from '../composables/useBookingEditor.ts'
import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'
import { ApiError } from '../api.ts'

import type { BookingEditInput, ScheduleBooking } from '../types/schedule.ts'

const props = defineProps<{ id: string }>()

const route = useRoute()
const router = useRouter()

const connection = useConnectionStore()
const { offline } = storeToRefs(connection)

const session = useSessionStore()
const { user, loading: sessionLoading, error: sessionError } = storeToRefs(session)

const {
  detail, loadError, refresh, saving, saveError, save,
  withdraw, withdrawing, withdrawalError, withdrawalStale, resetWithdrawal,
} = useBookingEditor(toRef(props, 'id'))
const missing = computed(() => loadError.value instanceof ApiError && loadError.value.status === 404)

const closedTitles = {
  confirmed: 'Заявка подтверждена',
  rejected: 'Заявка отклонена',
  cancelled: 'Заявка отменена',
}

function openSchedule (date?: string) {
  router.replace({ name: 'schedule', query: date ? { date } : {} })
}

function submit (input: BookingEditInput) {
  save(input, openSchedule)
}

function confirmWithdrawal (original: ScheduleBooking) {
  withdraw(original, () => router.replace({ name: 'my-bookings' }))
}
</script>

<template>
  <main class="booking-edit-page">
    <PageHeader
      title="Изменить заявку"
      @back="openSchedule(detail?.booking.date)"
    />
    <UiEmptyState
      v-if="offline"
      title="Вы офлайн"
      description="Для изменения заявки нужно подключение к сети."
      icon="alert-triangle"
      action-label="Подключиться"
      @action="connection.retry()"
    />
    <UiEmptyState
      v-else-if="sessionError"
      title="Не удалось проверить сессию"
      description="Проверьте подключение и попробуйте ещё раз."
      action-label="Повторить"
      @action="session.refresh()"
    />
    <UiEmptyState
      v-else-if="!sessionLoading && !user"
      title="Войдите, чтобы изменить заявку"
      description="Заявка доступна в аккаунте, из которого её отправили."
      icon="lock"
      action-label="Войти"
      @action="router.replace({ name: 'login', query: { returnTo: route.fullPath } })"
    />
    <UiEmptyState
      v-else-if="missing"
      title="Заявка не найдена"
      description="Проверьте ссылку или выберите заявку в расписании."
      action-label="В расписание"
      @action="openSchedule()"
    />
    <UiEmptyState
      v-else-if="loadError"
      title="Не удалось загрузить заявку"
      description="Проверьте подключение и попробуйте ещё раз."
      action-label="Повторить"
      @action="refresh()"
    />
    <template v-else-if="user && detail">
      <UiEmptyState
        v-if="detail.booking.status !== 'pending'"
        :title="closedTitles[detail.booking.status]"
        description="Изменить можно только заявку на согласовании."
        action-label="В расписание"
        @action="openSchedule(detail.booking.date)"
      />
      <UiEmptyState
        v-else-if="withdrawalStale"
        title="Заявка изменилась"
        description="Проверьте обновлённые данные перед отзывом."
        action-label="Открыть заявку"
        @action="resetWithdrawal"
      />
      <BookingEditForm
        v-else
        :key="`${user.id}:${id}`"
        :booking="detail.booking"
        :rooms="detail.rooms"
        :saving="saving"
        :error="saveError?.message"
        :withdrawing="withdrawing"
        :withdrawal-error="withdrawalError?.message"
        @save="submit"
        @start-withdrawal="resetWithdrawal"
        @withdraw="confirmWithdrawal"
      />
    </template>
    <p
      v-else
      class="booking-edit-page__loading"
    >
      Загружаем заявку…
    </p>
  </main>
</template>

<style scoped>
.booking-edit-page {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  width: min(100%, 560px);
  margin-inline: auto;
  background: var(--color-bg);
}
.booking-edit-page > :deep(.ui-empty-state) {
  margin: auto var(--space-16-spacing);
}
.booking-edit-page__loading {
  margin: auto;
  font: var(--typography-body-default);
  color: var(--color-text-secondary);
}
</style>
