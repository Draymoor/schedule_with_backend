<script setup lang="ts">
import { ref } from 'vue'
import { UiBadge, UiTag, UiFilterChip, UiBanner, UiSkeleton, UiEmptyState, UiButton } from '../index.ts'

const statuses = ['confirmed', 'pending', 'rejected', 'draft', 'collision'] as const
const roles = ['user', 'organizer', 'admin'] as const
const selected = ref(true)
const tagVisible = ref(true)
const message = ref('Сообщения о действиях появятся здесь')

function resetFilters () {
  selected.value = false
  message.value = 'Фильтры сброшены'
}
</script>

<template>
  <section
    id="feedback"
    class="demo-section"
  >
    <header class="demo-section__header">
      <h2>Состояния</h2>
      <p>UiBadge · UiTag · UiFilterChip · UiBanner · UiSkeleton · UiEmptyState</p>
    </header>
    <div class="demo-example">
      <h3>Статусы и роли</h3>
      <div class="demo-row">
        <UiBadge
          v-for="status in statuses"
          :key="status"
          :value="status"
        />
      </div>
      <div class="demo-row">
        <UiBadge
          v-for="role in roles"
          :key="role"
          kind="role"
          :value="role"
        />
      </div>
    </div>
    <div class="demo-example">
      <h3>Метки и фильтры</h3>
      <div class="demo-row">
        <UiTag
          v-if="tagVisible"
          label="Удаляемая метка"
          @remove="tagVisible = false"
        />
        <UiButton
          v-else
          size="small"
          variant="ghost"
          @click="tagVisible = true"
        >
          Вернуть метку
        </UiButton>
        <UiTag
          label="Постоянная метка"
          :removable="false"
        />
        <UiTag
          label="Недоступная метка"
          disabled
        />
        <UiFilterChip
          label="Аудитории"
          :selected="selected"
          :count="2"
          removable
          @click="selected = !selected"
          @remove="selected = false"
        />
        <UiFilterChip
          label="Преподаватели"
          @click="message = 'Нажат фильтр преподавателей'"
        />
        <UiFilterChip
          label="Недоступный фильтр"
          disabled
        />
      </div>
    </div>
    <div class="demo-example">
      <h3>Сообщения</h3>
      <UiBanner
        state="offline"
        text="Нет соединения. Показаны сохранённые данные."
      />
      <UiBanner
        state="error"
        text="Не удалось загрузить расписание."
        action-label="Повторить"
        @action="message = 'Запрошена повторная загрузка'"
      />
      <UiBanner
        state="stale"
        text="Расписание могло измениться."
        action-label="Обновить"
        @action="message = 'Запрошено обновление расписания'"
      />
    </div>
    <div class="demo-example">
      <h3>Загрузка</h3>
      <div class="demo-skeleton-row">
        <UiSkeleton type="card" />
        <UiSkeleton type="slot" />
      </div>
    </div>
    <div class="demo-example">
      <h3>Пустое состояние</h3>
      <UiEmptyState
        title="Мероприятия не найдены"
        description="Попробуйте изменить условия поиска."
        icon="funnel"
        action-label="Сбросить фильтры"
        @action="resetFilters"
      />
    </div>
    <p class="demo-result">
      {{ message }}
    </p>
  </section>
</template>
