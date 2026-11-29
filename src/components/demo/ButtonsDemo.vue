<script setup lang="ts">
import { ref } from 'vue'
import { UiButton, UiIconButton, UiFab, UiIcon } from '../index.ts'

const action = ref('Нажмите любую доступную кнопку')
const active = ref(false)
</script>

<template>
  <section
    id="buttons"
    class="demo-section"
  >
    <header class="demo-section__header">
      <h2>Кнопки</h2>
      <p>UiButton · UiIconButton · UiFab</p>
    </header>
    <div class="demo-example">
      <h3>Варианты</h3>
      <div class="demo-row">
        <UiButton @click="action = 'Нажата основная кнопка'">
          Основная
        </UiButton>
        <UiButton
          variant="secondary"
          @click="action = 'Нажата вторичная кнопка'"
        >
          Вторичная
        </UiButton>
        <UiButton
          variant="danger"
          @click="action = 'Нажата опасная кнопка'"
        >
          Удалить
        </UiButton>
        <UiButton
          variant="ghost"
          @click="action = 'Нажата текстовая кнопка'"
        >
          Текстовая
        </UiButton>
      </div>
    </div>
    <div class="demo-example">
      <h3>Размеры и состояния</h3>
      <div class="demo-row">
        <UiButton @click="action = 'Создать мероприятие'">
          <UiIcon name="plus" />Создать
        </UiButton>
        <UiButton
          size="small"
          variant="secondary"
          @click="action = 'Нажата маленькая кнопка'"
        >
          Маленькая
        </UiButton>
        <UiButton disabled>
          Недоступна
        </UiButton>
        <UiButton loading>
          Сохранение…
        </UiButton>
      </div>
    </div>
    <div class="demo-example">
      <h3>Кнопки с иконками</h3>
      <div class="demo-row">
        <UiIconButton
          icon="pencil"
          label="Редактировать"
          @click="action = 'Редактировать'"
        />
        <UiIconButton
          icon="x"
          label="Закрыть"
          variant="plain"
          @click="action = 'Закрыть'"
        />
        <UiIconButton
          icon="funnel"
          label="Переключить фильтр"
          variant="accent"
          :active="active"
          @click="active = !active"
        />
        <UiIconButton
          icon="download"
          label="Скачать"
          :size="28"
          @click="action = 'Скачать'"
        />
        <UiIconButton
          icon="plus"
          label="Добавить"
          :size="24"
          @click="action = 'Добавить'"
        />
        <UiIconButton
          icon="archive"
          label="Архив недоступен"
          disabled
        />
        <span class="demo-note">Фильтр: {{ active ? 'включён' : 'выключен' }}</span>
      </div>
    </div>
    <div class="demo-example">
      <h3>Основное действие</h3>
      <div class="demo-row">
        <UiFab
          label="Новое мероприятие"
          @click="action = 'Новое мероприятие'"
        />
        <UiFab
          icon="calendar-plus"
          label="Заявки"
          :count="3"
          @click="action = 'Открыть 3 заявки'"
        />
        <UiFab
          label="Создание недоступно"
          disabled
        />
      </div>
    </div>
    <p class="demo-result">
      {{ action }}
    </p>
  </section>
</template>
