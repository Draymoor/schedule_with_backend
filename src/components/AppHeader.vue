<script setup lang="ts">
import { computed } from 'vue'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from 'reka-ui'

import UiIconButton from './UiIconButton.vue'

import type { User } from '../types/session.ts'

const props = defineProps<{
  user: User | null
  loading?: boolean
  pending?: boolean
  offline?: boolean
  canExport?: boolean
  exporting?: boolean
}>()
defineEmits<{ login: []; logout: []; toggleExport: [] }>()
const roles = {
  user: 'Пользователь',
  organizer: 'Организатор',
  admin: 'Администратор',
}
const initial = computed(
  () => props.user?.name.trim().charAt(0).toLocaleUpperCase('ru') || '?'
)
</script>

<template>
  <header class="app-header">
    <h1>{{ exporting ? 'Экспорт' : 'Хронограф' }}</h1>
    <span
      v-if="loading"
      class="app-header__placeholder"
    />
    <template v-else-if="user">
      <UiIconButton
        v-if="canExport"
        icon="download"
        variant="accent"
        :label="exporting ? 'Выйти из режима экспорта' : 'Экспорт в календарь'"
        :active="exporting"
        :disabled="pending"
        @click="$emit('toggleExport')"
      />

      <DropdownMenuRoot>
        <DropdownMenuTrigger as-child>
          <button
            class="app-header__avatar"
            type="button"
            title="Меню профиля"
            :disabled="pending"
          >
            {{ initial }}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
          <DropdownMenuContent
            class="profile-menu"
            align="end"
            :side-offset="8"
          >
            <div class="profile-menu__identity">
              <strong>{{ user.name }}</strong>
              <span>{{ roles[user.role] }}</span>
            </div>
            <DropdownMenuSeparator class="profile-menu__divider" />
            <DropdownMenuItem
              class="profile-menu__item"
              :disabled="pending"
              @select="$emit('logout')"
            >
              Выйти
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
    </template>
    <button
      v-else
      type="button"
      class="app-header__login"
      :disabled="pending || offline"
      @click="$emit('login')"
    >
      Войти
    </button>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  gap: var(--space-8-spacing);
  height: 56px;
  flex: none;
  padding: 0 var(--space-16-spacing);
  background: var(--color-surface);
  position: relative;
}
.app-header h1 {
  flex: 1;
}
.app-header__avatar,
.app-header__placeholder {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--radius-full);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font: var(--typography-button);
}
.app-header__placeholder {
  background: var(--color-surface-muted);
}
.app-header__avatar:disabled {
  opacity: 0.6;
}
.app-header__login {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 62px;
  height: 32px;
  text-decoration: none;
  color: var(--color-accent);
  font: var(--typography-button);
  padding: 0;
  border: 0;
  background: transparent;
}
.app-header__login:disabled {
  color: var(--color-text-tertiary);
}
</style>

<style>
/* DropdownMenuPortal renders outside the header; only profile-menu is global. */
.profile-menu {
  z-index: 35;
  width: 196px;
  padding: 6px;
  border-radius: var(--radius-12);
  background: var(--color-surface);
  box-shadow:
    inset 0 0 0 1px var(--color-border),
    var(--shadow-sheet);
}
.profile-menu__identity {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px;
}
.profile-menu__identity strong {
  font: var(--typography-button);
}
.profile-menu__identity span {
  font: var(--typography-body-small);
  color: var(--color-text-secondary);
}
.profile-menu__item {
  display: flex;
  align-items: center;
  min-height: 40px;
  padding: 10px;
  border-radius: var(--radius-8);
  text-decoration: none;
  color: var(--color-text-primary);
  cursor: pointer;
}
.profile-menu__item[data-highlighted] {
  outline: none;
  background: var(--color-surface-muted);
}
.profile-menu__item[data-disabled] {
  color: var(--color-text-tertiary);
  pointer-events: none;
}
.profile-menu__divider {
  height: 1px;
  background: var(--color-border);
}
</style>
