<script setup lang="ts">
import { reactive, ref } from 'vue'

import { UiField, UiTimeField, UiCheckbox, UiTagField } from '../index.ts'

const form = reactive({
  title: 'Научный семинар',
  email: '',
  password: 'demo-password',
  date: '',
  time: '10:00',
  endTime: '24:00',
  room: '',
  description: '',
})
const checked = ref(true)
const tags = ref(['А-101', 'Семинар'])
const rooms = [
  { value: 'a101', label: 'А-101 · 30 мест' },
  { value: 'a202', label: 'А-202 · 60 мест' },
  { value: 'b303', label: 'Б-303 · недоступна', disabled: true },
]
</script>

<template>
  <section
    id="fields"
    class="demo-section"
  >
    <header class="demo-section__header">
      <h2>Поля и формы</h2>
      <p>UiField · UiTimeField · UiCheckbox · UiTagField</p>
    </header>
    <div class="demo-field-grid">
      <UiField
        v-model="form.title"
        label="Название"
        placeholder="Название мероприятия"
        hint="Короткое и понятное название"
      />
      <UiField
        v-model="form.email"
        label="Почта"
        type="email"
        placeholder="name@sfedu.ru"
      />
      <UiField
        v-model="form.password"
        label="Пароль"
        type="password"
      />
      <UiField
        v-model="form.room"
        label="Аудитория"
        type="select"
        :options="rooms"
        placeholder="Выберите аудиторию"
      />
      <UiField
        v-model="form.date"
        label="Дата"
        type="date"
      />
      <UiTimeField
        v-model="form.time"
        label="Начало"
        hint="Можно ввести 9:30 или 0930"
        required
      />
      <UiTimeField
        v-model="form.endTime"
        label="Окончание"
        hint="24:00 — конец выбранного дня"
        required
      />
      <UiTimeField
        label="Недоступное время"
        model-value="24:00"
        disabled
      />
      <UiField
        label="Поле с ошибкой"
        error="Это пример сообщения об ошибке"
        placeholder="Введите значение"
      />
      <UiField
        label="Недоступное поле"
        model-value="Только просмотр"
        disabled
      />
      <div class="demo-full-width">
        <UiField
          v-model="form.description"
          label="Описание"
          type="textarea"
          placeholder="Дополнительная информация"
          :rows="3"
        />
      </div>
    </div>
    <div class="demo-example">
      <h3>Выбор</h3>
      <div class="demo-row">
        <UiCheckbox
          v-model="checked"
          label="Добавить в личное расписание"
        />
        <UiCheckbox
          label="Недоступный вариант"
          disabled
        />
        <UiCheckbox
          label="Выбрано и недоступно"
          :model-value="true"
          disabled
        />
      </div>
    </div>
    <div class="demo-example">
      <UiTagField
        v-model="tags"
        label="Метки"
        placeholder="Введите метку и нажмите Enter"
      />
      <p class="demo-note">
        Enter добавляет метку. Крестик удаляет её. Повторяющиеся значения не добавляются.
      </p>
    </div>
    <div class="demo-result">
      <span>{{ form.title || 'Без названия' }}</span>
      <span>Время: {{ form.time || '—' }}–{{ form.endTime || '—' }}</span>
      <span>Аудитория: {{ form.room || 'не выбрана' }} · В расписании: {{ checked ? 'да' : 'нет' }}</span>
    </div>
  </section>
</template>
