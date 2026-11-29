<script setup lang="ts">
import { ref } from 'vue'
import { UiSheet, UiModal, UiButton, UiField, UiCheckbox, UiActionBar, PageHeader } from '../index.ts'

const sheetOpen = ref(false)
const modalOpen = ref(false)
const confirmationOpen = ref(false)
const compact = ref(false)
const stacked = ref(false)
const title = ref('Научный семинар')
const message = ref('Изменений нет')

function save () {
  sheetOpen.value = false
  message.value = `Сохранено в демо: ${title.value || 'Без названия'}`
}

function confirm () {
  confirmationOpen.value = false
  message.value = 'Действие подтверждено'
}

function reset () {
  title.value = 'Научный семинар'
  message.value = 'Изменения сброшены'
}
</script>

<template>
  <section
    id="dialogs"
    class="demo-section"
  >
    <header class="demo-section__header">
      <h2>Окна и панели</h2>
      <p>UiSheet · UiModal · UiDialogBase · PageHeader · UiActionBar</p>
    </header>
    <div class="demo-example">
      <h3>Диалоги</h3>
      <div class="demo-row">
        <UiButton @click="sheetOpen = true">
          Открыть панель
        </UiButton>
        <UiButton
          variant="secondary"
          @click="modalOpen = true"
        >
          Открыть модальное окно
        </UiButton>
        <UiButton
          variant="secondary"
          @click="confirmationOpen = true"
        >
          Обязательное подтверждение
        </UiButton>
      </div>
      <div class="demo-row">
        <UiCheckbox
          v-model="compact"
          label="Компактная панель"
        />
        <UiCheckbox
          v-model="stacked"
          label="Кнопки друг под другом"
        />
      </div>
      <p class="demo-note">
        Панель и обычное окно закрываются по Escape и клику снаружи. Подтверждение — только кнопкой.
      </p>
    </div>
    <div class="demo-example">
      <h3>Заголовок и панель действий</h3>
      <div class="demo-frame">
        <PageHeader
          title="Редактирование мероприятия"
          @back="message = 'Нажата кнопка назад'"
        />
        <div class="demo-frame__body">
          <UiField
            v-model="title"
            label="Название мероприятия"
          />
        </div>
        <UiActionBar :autosave="message">
          <UiButton
            variant="secondary"
            @click="reset"
          >
            Отменить
          </UiButton>
          <UiButton @click="save">
            Сохранить
          </UiButton>
        </UiActionBar>
      </div>
    </div>
  </section>

  <UiSheet
    v-model:open="sheetOpen"
    title="Новое мероприятие"
    description="Пример панели с полем и действиями."
    :compact="compact"
    :actions-layout="stacked ? 'stack' : 'row'"
  >
    <UiField
      v-model="title"
      label="Название мероприятия"
    />
    <UiButton
      variant="secondary"
      @click="confirmationOpen = true"
    >
      Открыть вложенное окно
    </UiButton>
    <template #actions>
      <UiButton
        variant="secondary"
        @click="sheetOpen = false"
      >
        Отменить
      </UiButton>
      <UiButton @click="save">
        Сохранить
      </UiButton>
    </template>
  </UiSheet>

  <UiModal
    v-model:open="modalOpen"
    title="Модальное окно"
    description="Короткое сообщение и действие пользователя."
  >
    <p>Это демонстрация обычного диалога.</p>
    <template #actions>
      <UiButton @click="modalOpen = false">
        Понятно
      </UiButton>
    </template>
  </UiModal>

  <UiModal
    v-model:open="confirmationOpen"
    title="Подтвердить действие?"
    description="В этом примере закрытие снаружи и по Escape отключено."
    :dismissible="false"
  >
    <template #actions>
      <UiButton
        variant="secondary"
        @click="confirmationOpen = false"
      >
        Отмена
      </UiButton>
      <UiButton @click="confirm">
        Подтвердить
      </UiButton>
    </template>
  </UiModal>
</template>
