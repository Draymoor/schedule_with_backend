<script setup lang="ts">
import UiDialogBase from './UiDialogBase.vue'

withDefaults(
  defineProps<{
    title: string
    description?: string
    dismissible?: boolean
    compact?: boolean
    hideClose?: boolean
    titleSize?: 'screen' | 'display'
    actionsLayout?: 'row' | 'stack'
    contentClass?: string
    closeVariant?: 'plain' | 'muted'
  }>(),
  {
    dismissible: true,
    titleSize: 'screen',
    actionsLayout: 'row',
    closeVariant: 'plain',
  }
)
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <UiDialogBase
    v-model:open="open"
    kind="sheet"
    :title="title"
    :description="description"
    :dismissible="dismissible"
    :compact="compact"
    :hide-close="hideClose"
    :title-size="titleSize"
    :actions-layout="actionsLayout"
    :content-class="contentClass"
    :close-variant="closeVariant"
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
