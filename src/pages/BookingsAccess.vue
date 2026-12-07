<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'

import PageHeader from '../components/PageHeader.vue'
import UiEmptyState from '../components/UiEmptyState.vue'

import { useConnectionStore } from '../stores/connection.ts'
import { useSessionStore } from '../stores/session.ts'

const route = useRoute()
const router = useRouter()

const connection = useConnectionStore()
const { offline } = storeToRefs(connection)

const session = useSessionStore()
const { user, loading, error } = storeToRefs(session)

const formProps = computed<{ draftId: string } | undefined>(previous => {
  if (route.name !== 'booking-new') return

  const id = route.query.draft
  if (typeof id === 'string') return { draftId: id }

  // После отправки очищаем URL, пока открытая форма показывает результат.
  if (previous && router.options.history.state.submittedDraftId === previous.draftId) return previous

  return { draftId: crypto.randomUUID() }
})
</script>

<template>
  <RouterView
    v-if="user && !offline"
    :key="`${user.id}:${formProps?.draftId ?? route.params.eventId ?? ''}`"
    v-bind="formProps"
  />

  <main
    v-else
    class="bookings-access"
  >
    <PageHeader
      :title="route.name === 'booking-new' ? 'Новая заявка' : 'Мои заявки'"
      @back="router.replace({ name: 'schedule' })"
    />

    <UiEmptyState
      v-if="offline"
      title="Вы офлайн"
      description="Для работы с заявками нужно подключение к сети."
      action-label="Подключиться"
      @action="connection.retry()"
    />

    <UiEmptyState
      v-else-if="error"
      title="Не удалось проверить сессию"
      description="Проверьте подключение и попробуйте ещё раз."
      action-label="Повторить"
      @action="session.refresh()"
    />

    <p v-else-if="loading">
      Загружаем заявки…
    </p>

    <UiEmptyState
      v-else
      title="Войдите, чтобы открыть заявки"
      description="Заявки и черновики доступны в вашем аккаунте."
      icon="lock"
      action-label="Войти"
      @action="router.replace({ name: 'login', query: { returnTo: route.fullPath } })"
    />
  </main>
</template>

<style scoped>
.bookings-access {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  max-width: 560px;
  margin-inline: auto;
}
.bookings-access > :last-child {
  margin: auto var(--space-16-spacing);
}
</style>
