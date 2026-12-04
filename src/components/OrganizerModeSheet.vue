<script setup lang="ts">
import UiBanner from './UiBanner.vue'
import UiIcon from './UiIcon.vue'
import UiSheet from './UiSheet.vue'

const open = defineModel<boolean>('open', { default: false })
defineProps<{ count?: number, failed: boolean }>()
defineEmits<{ retry: [], review: [], manage: [] }>()
</script>

<template>
  <UiSheet
    v-model:open="open"
    title="Управление расписанием"
    hide-close
    content-class="organizer-mode-sheet"
  >
    <button
      type="button"
      class="mode-option"
      @click="$emit('manage')"
    >
      <span class="mode-option__text">
        <span>Управление мероприятиями</span>
        <small>Изменить, перенести или отменить мероприятие</small>
      </span>
      <UiIcon name="chevron-right" />
    </button>

    <button
      type="button"
      class="mode-option"
      @click="$emit('review')"
    >
      <span class="mode-option__text">
        <span>Разбор заявок<template v-if="count !== undefined"> · {{ count }}</template></span>
        <small>Пакетная обработка входящих бронирований</small>
      </span>
      <UiIcon name="chevron-right" />
    </button>

    <UiBanner
      v-if="failed"
      state="error"
      text="Не удалось загрузить количество заявок."
      action-label="Повторить"
      @action="$emit('retry')"
    />
  </UiSheet>
</template>

<style scoped>
.mode-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-16-spacing);
  min-height: 38px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-primary);
  font: var(--typography-body-default);
  text-align: left;
}
.mode-option__text {
  display: flex;
  flex-direction: column;
  gap: var(--space-2-spacing);
}
.mode-option small {
  font: var(--typography-body-small);
  color: var(--color-text-secondary);
}
:global(.ui-dialog.organizer-mode-sheet) {
  padding: var(--space-16-spacing);
  padding-bottom: max(var(--space-16-spacing), env(safe-area-inset-bottom));
  gap: 10px;
}
:global(.organizer-mode-sheet .ui-dialog__grabber) {
  width: var(--space-32-sizing);
  background: var(--color-border-strong);
}
:global(.organizer-mode-sheet .ui-dialog__body) {
  gap: 10px;
}
</style>
