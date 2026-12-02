<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

import UiButton from '../components/UiButton.vue'
import UiField from '../components/UiField.vue'
import UiBanner from '../components/UiBanner.vue'

import { useLoginForm } from '../composables/useLoginForm.ts'
import { useConnectionStore } from '../stores/connection.ts'

const router = useRouter()
const route = useRoute()
const { retry: retryConnection } = useConnectionStore()

const {
  username,
  password,
  pending,
  offline,
  disabled,
  error,
  fieldErrors,
  credentialsInvalid,
  clearErrors,
  submit,
} = useLoginForm()

async function login () {
  const success = await submit()
  if (!success) return

  // многовато параметров, как будто одного `returnTo` хватит
  const bookingId = route.query.bookingId
  const returnTo = route.query.returnTo

  if (typeof bookingId === 'string' && bookingId) {
    await router.replace({ name: 'booking-edit', params: { id: bookingId } })
  } else if (typeof returnTo === 'string' && /^\/bookings(?:\/new)?(?:\?|$)/.test(returnTo)) {
    await router.replace(returnTo)
  } else {
    await router.replace({ name: 'schedule' })
  }
}
</script>

<template>
  <main class="login-page">
    <div class="login-page__content">
      <header class="login-page__heading">
        <h1>Вход</h1>
        <p>Расписание мероприятий</p>
      </header>
      <UiBanner
        v-if="offline"
        state="offline"
        text="Для входа нужно подключение к сети."
        action-label="Подключиться"
        @action="retryConnection"
      />
      <form
        class="login-page__form"
        novalidate
        @submit.prevent="login"
        @input="clearErrors"
      >
        <UiField
          v-model="username"
          label="Логин"
          autocomplete="username"
          placeholder="Ваш логин"
          :disabled="disabled"
          :error="fieldErrors.login"
          :invalid="credentialsInvalid"
          required
        />
        <UiField
          v-model="password"
          label="Пароль"
          type="password"
          autocomplete="current-password"
          placeholder="••••••••"
          :disabled="disabled"
          :error="fieldErrors.password"
          :invalid="credentialsInvalid"
          required
        />
        <p
          v-if="error"
          class="login-page__error"
        >
          {{ error }}
        </p>
        <UiButton
          type="submit"
          :loading="pending"
          :disabled="disabled"
        >
          {{ pending ? 'Вход…' : 'Войти' }}
        </UiButton>
      </form>
      <button
        type="button"
        class="login-page__cancel"
        :disabled="pending"
        @click="router.replace({ name: 'schedule' })"
      >
        Отмена
      </button>
    </div>
  </main>
</template>

<style scoped>
.login-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100dvh;
  padding: var(--space-24-spacing);
}
.login-page__content {
  width: 100%;
  max-width: 312px;
  display: flex;
  flex-direction: column;
  gap: var(--space-24-spacing);
}
.login-page__heading {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.login-page__heading h1 {
  font: var(--typography-display-title);
}
.login-page__heading p {
  color: var(--color-text-secondary);
}
.login-page__form {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-16-spacing);
}
.login-page__form :deep(.ui-button) {
  width: 100%;
}
.login-page :deep(.ui-field) {
  gap: 6px;
}
.login-page :deep(.ui-field__label) {
  font: var(--typography-body-small);
}
.login-page__error {
  color: var(--color-status-rejected);
  font: var(--typography-body-small);
}
.login-page__cancel {
  align-self: flex-start;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font: var(--typography-button);
  text-decoration: none;
}
.login-page__cancel:disabled {
  color: var(--color-text-tertiary);
}
</style>
