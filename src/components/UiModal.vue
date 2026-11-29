<script setup lang="ts">
import UiDialogBase from './UiDialogBase.vue'

withDefaults(
  defineProps<{
    title: string
    description?: string
    dismissible?: boolean
    minHeight?: number
  }>(),
  {
    dismissible: true,
  }
)
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <UiDialogBase
    v-model:open="open"
    kind="modal"
    :title="title"
    :description="description"
    :dismissible="dismissible"
    :min-height="minHeight"
  >
    <slot />
    <template
      v-if="$slots.actions"
      #actions
    >
      <slot name="actions" />
    </template>
  </UiDialogBase>
</template>
