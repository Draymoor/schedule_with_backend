<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BookingListCard from '../components/BookingListCard.vue'
import PageHeader from '../components/PageHeader.vue'
import UiActionBar from '../components/UiActionBar.vue'
import UiButton from '../components/UiButton.vue'
import UiBanner from '../components/UiBanner.vue'
import UiIcon from '../components/UiIcon.vue'

import { useBookingList } from '../composables/useBookingList.ts'
import { useBookingDraftStore } from '../stores/booking-drafts.ts'
import { useSessionStore } from '../stores/session.ts'

const route = useRoute()
const router = useRouter()

// почему без storeToRefs
const userId = useSessionStore().user!.id

const draftStore = useBookingDraftStore()
const drafts = computed(() => draftStore.list(userId))

const { data, loading, error, refresh } = useBookingList()
const bookings = computed(() => data.value?.bookings ?? [])
const rooms = computed(() => data.value?.rooms ?? [])
const total = computed(() => bookings.value.length + drafts.value.length)

// выделить бы это в отдельный файл
const plurals = new Intl.PluralRules('ru')
function countLabel (count: number, one: string, few: string, many: string) {
  const form = plurals.select(count)
  if (form === 'one') return `${count} ${one}`
  if (form === 'few') return `${count} ${few}`
  return `${count} ${many}`
}

const summary = computed(() => {
  const parts = [countLabel(total.value, 'заявка', 'заявки', 'заявок')]
  if (drafts.value.length) {
    parts.push(countLabel(drafts.value.length, 'черновик', 'черновика', 'черновиков'))
  }

  const pending = bookings.value.filter(booking => booking.status === 'pending').length
  const verb = plurals.select(pending) === 'one' ? 'ожидает' : 'ожидают'

  parts.push(`${pending} ${verb} решения`)
  return parts.join(' · ')
})

// превратить в один watchEffect - все зависимости будут определены автоматически
// более удобно смотреть на `if (!fab) return`
const openNewFromFab = computed(() =>
  route.query.entry === 'fab' && !!data.value && !loading.value && !error.value && total.value === 0
)

watch(openNewFromFab, open => {
  if (open) router.replace({ name: 'booking-new' })
}, { immediate: true })
</script>

<template>
  <main class="my-bookings">
    <PageHeader
      title="Мои заявки"
      @back="router.push({ name: 'schedule' })"
    />
    <div class="my-bookings__content">
      <p v-if="loading">
        Загружаем заявки…
      </p>
      <UiBanner
        v-else-if="error"
        state="error"
        :text="error.message"
        action-label="Повторить"
        @action="refresh()"
      />
      <section
        v-else-if="!total && !openNewFromFab"
        class="my-bookings__empty"
      >
        <div class="my-bookings__empty-icon">
          <UiIcon
            name="plus"
            :size="24"
          />
        </div>
        <h2>Заявок пока нет</h2>
        <p>
          Создайте заявку — организатор рассмотрит её и добавит мероприятие в
          расписание.
        </p>
        <UiButton @click="router.push({ name: 'booking-new' })">
          Создать заявку
        </UiButton>
      </section>
      <template v-else-if="total">
        <p class="my-bookings__summary">
          {{ summary }}
        </p>
        <BookingListCard
          v-for="draft in drafts"
          :key="draft.id"
          :booking="{ ...(draft.slots[0] ?? draft.fields), title: draft.title, status: 'draft' }"
          :rooms="rooms"
          :to="{ name: 'booking-new', query: { draft: draft.id } }"
        />
        <BookingListCard
          v-for="booking in bookings"
          :key="booking.id"
          :booking="booking"
          :rooms="rooms"
          :to="booking.status === 'pending' ? { name: 'booking-edit', params: { id: booking.id } } : undefined"
        />
        <p class="my-bookings__note">
          Незавершённые и некорректные заявки сохраняются в черновиках
          автоматически. Продолжите с того же места.
        </p>
      </template>
    </div>
    <UiActionBar v-if="!loading && !error && total">
      <UiButton @click="router.push({ name: 'booking-new' })">
        Новая заявка
      </UiButton>
    </UiActionBar>
  </main>
</template>

<style scoped>
.my-bookings {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  width: 100%;
  min-width: 0;
  max-width: 560px;
  margin-inline: auto;
}
.my-bookings__content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  overflow: auto;
  padding: 16px;
}
.my-bookings__summary {
  color: var(--color-text-secondary);
  font: var(--typography-label);
}
.my-bookings__note {
  padding: 16px;
  border-radius: var(--radius-12);
  background: var(--color-surface-muted);
  color: var(--color-text-secondary);
  font: var(--typography-body-small);
}
.my-bookings__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  max-width: 280px;
  margin: auto;
  text-align: center;
}
.my-bookings__empty-icon {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: var(--radius-full);
  color: var(--color-accent);
  background: var(--color-surface-muted);
}
.my-bookings__empty p {
  color: var(--color-text-secondary);
}
.my-bookings__empty :deep(.ui-button) {
  width: 100%;
}
</style>
