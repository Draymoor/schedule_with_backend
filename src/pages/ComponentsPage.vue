<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'

import ButtonsDemo from '../components/demo/ButtonsDemo.vue'
import FieldsDemo from '../components/demo/FieldsDemo.vue'
import FeedbackDemo from '../components/demo/FeedbackDemo.vue'
import DialogsDemo from '../components/demo/DialogsDemo.vue'

import { UiIcon } from '../components/index.ts'
import { icons } from '../components/icons.ts'
import type { IconName } from '../components/icons.ts'

const route = useRoute()
const sections = [
  { id: 'buttons', title: 'Кнопки', icon: 'plus' },
  { id: 'fields', title: 'Поля и формы', icon: 'pencil' },
  { id: 'feedback', title: 'Состояния', icon: 'check' },
  { id: 'dialogs', title: 'Окна и панели', icon: 'calendar' },
  { id: 'icons', title: 'Иконки', icon: 'search' },
] as const
const iconNames = Object.keys(icons) as IconName[]
</script>

<template>
  <div class="components-demo">
    <header class="demo-topbar">
      <RouterLink
        to="/components"
        class="demo-brand"
      >
        <span class="demo-brand__icon"><UiIcon
          name="calendar"
          :size="20"
        /></span>
        Хронограф
      </RouterLink>
      <span class="demo-topbar__label">Библиотека интерфейса</span>
    </header>

    <div class="demo-layout">
      <aside class="demo-sidebar">
        <p class="demo-nav-title">
          Компоненты
        </p>
        <nav class="demo-nav">
          <RouterLink
            v-for="section in sections"
            :key="section.id"
            :to="{ name: 'components', hash: `#${section.id}` }"
            :class="{ 'is-current': route.hash === `#${section.id}` || (!route.hash && section.id === 'buttons') }"
          >
            <UiIcon
              :name="section.icon"
              :size="18"
            />
            {{ section.title }}
          </RouterLink>
        </nav>
        <p class="demo-sidebar__note">
          Нажимайте, вводите данные и переключайте состояния.
        </p>
      </aside>

      <main class="demo-content">
        <div class="demo-intro">
          <p class="demo-eyebrow">
            Демо
          </p>
          <h1>Компоненты интерфейса</h1>
          <p>Варианты, состояния и поведение компонентов «Хронографа».</p>
        </div>

        <ButtonsDemo />
        <FieldsDemo />
        <FeedbackDemo />
        <DialogsDemo />

        <section
          id="icons"
          class="demo-section"
        >
          <header class="demo-section__header">
            <h2>Иконки</h2>
            <p>UiIcon · {{ iconNames.length }} иконка</p>
          </header>
          <div class="demo-icon-grid">
            <div
              v-for="name in iconNames"
              :key="name"
              class="demo-icon-cell"
            >
              <UiIcon
                :name="name"
                :size="24"
              />
              <code>{{ name }}</code>
            </div>
          </div>
        </section>
        <footer class="demo-footer">
          Все изменения в примерах сбрасываются при перезагрузке страницы.
        </footer>
      </main>
    </div>
  </div>
</template>

<style src="../styles/components-demo.css"></style>
