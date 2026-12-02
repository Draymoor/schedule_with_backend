<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    kind?: 'status' | 'role'
    value:
      | 'confirmed'
      | 'pending'
      | 'rejected'
      | 'cancelled'
      | 'draft'
      | 'collision'
      | 'user'
      | 'organizer'
      | 'admin'
    label?: string
  }>(),
  { kind: 'status' }
)
const labels = {
  confirmed: 'Подтверждено',
  pending: 'На согласовании',
  rejected: 'Отклонено',
  cancelled: 'Отменено',
  draft: 'Черновик',
  collision: 'Пересечение',
  user: 'Пользователь',
  organizer: 'Организатор',
  admin: 'Администратор',
}
const text = computed(() => props.label ?? labels[props.value])
</script>

<template>
  <span
    class="ui-badge"
    :class="[`ui-badge--${kind}`, `ui-badge--${value}`]"
  >
    {{ text }}
  </span>
</template>

<style scoped>
.ui-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-height: 20px;
  padding: 3px var(--space-8-spacing);
  border-radius: var(--radius-full);
  font: var(--typography-label);
  white-space: nowrap;
}
.ui-badge--role {
  min-height: 18px;
  padding-block: var(--space-2-spacing);
}
.ui-badge--confirmed {
  color: var(--color-status-confirmed);
  background: var(--color-status-confirmed-bg);
}
.ui-badge--pending,
.ui-badge--organizer {
  color: var(--color-status-pending);
  background: var(--color-status-pending-bg);
}
.ui-badge--rejected {
  color: var(--color-status-rejected);
  background: var(--color-status-rejected-bg);
}
.ui-badge--draft,
.ui-badge--cancelled {
  color: var(--color-status-draft);
  background: var(--color-status-draft-bg);
}
.ui-badge--collision {
  color: var(--color-status-pending);
  background: var(--color-collision-bg);
}
.ui-badge--user {
  color: var(--color-text-primary);
  background: var(--color-border);
}
.ui-badge--admin {
  color: var(--color-accent);
  background: var(--color-accent-soft);
}
</style>
