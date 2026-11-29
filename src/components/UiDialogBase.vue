<script setup lang="ts">
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'

import UiIconButton from './UiIconButton.vue'

const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    kind: 'sheet' | 'modal'
    dismissible?: boolean
    compact?: boolean
    hideClose?: boolean
    titleSize?: 'screen' | 'display'
    actionsLayout?: 'row' | 'stack'
    minHeight?: number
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

function guardDismiss (event: Event) {
  if (!props.dismissible) event.preventDefault()
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="ui-dialog-layer">
        <DialogContent
          class="ui-dialog"
          :class="[
            `ui-dialog--${kind}`,
            contentClass,
            {
              'ui-dialog--compact': compact,
              'ui-dialog--display': titleSize === 'display',
              'ui-dialog--stack-actions': actionsLayout === 'stack',
            },
          ]"
          :style="
            minHeight ? { minHeight: `min(${minHeight}px, 80dvh)` } : undefined
          "
          @escape-key-down="guardDismiss"
          @interact-outside="guardDismiss"
        >
          <div
            v-if="kind === 'sheet'"
            class="ui-dialog__grabber"
          />
          <header class="ui-dialog__header">
            <DialogTitle class="ui-dialog__title">
              {{ title }}
            </DialogTitle>
            <DialogClose
              v-if="kind === 'sheet' && dismissible && !hideClose"
              as-child
            >
              <UiIconButton
                icon="x"
                label="Закрыть"
                :variant="closeVariant"
              />
            </DialogClose>
          </header>
          <div class="ui-dialog__body">
            <DialogDescription
              v-if="description"
              class="ui-dialog__description"
            >
              {{ description }}
            </DialogDescription>
            <slot />
          </div>
          <footer
            v-if="$slots.actions"
            class="ui-dialog__actions"
          >
            <slot name="actions" />
          </footer>
        </DialogContent>
      </DialogOverlay>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
/* Portal content and slotted actions share this global ui-dialog namespace. */
.ui-dialog-layer {
  position: fixed;
  inset: 0;
  z-index: 40;
  isolation: isolate;
}
.ui-dialog-layer::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--color-overlay);
  opacity: var(--opacity-overlay);
}
.ui-dialog {
  position: fixed;
  z-index: 1;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-16-spacing);
  width: 100%;
  max-width: 560px;
  max-height: 80dvh;
  padding: var(--space-20-spacing) var(--space-16-spacing)
    var(--space-16-spacing);
  background: var(--color-surface);
  box-shadow: var(--shadow-sheet);
  outline: none;
}
.ui-dialog--sheet {
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  border-radius: var(--radius-16) var(--radius-16) 0 0;
  padding-bottom: max(var(--space-16-spacing), env(safe-area-inset-bottom));
}
.ui-dialog--modal {
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(300px, calc(100% - 32px));
  gap: var(--space-12-spacing);
  padding: var(--space-20-spacing);
  border-radius: var(--radius-16);
}
.ui-dialog__grabber {
  align-self: center;
  flex: none;
  width: 36px;
  height: 4px;
  border-radius: var(--radius-full);
  background: var(--color-border);
}
.ui-dialog__header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-12-spacing);
}
.ui-dialog__title {
  margin: 0;
  font: var(--typography-heading-screen);
}
.ui-dialog--modal .ui-dialog__title {
  font: var(--typography-heading-card);
}
.ui-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-16-spacing);
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
}
.ui-dialog__body > * {
  flex-shrink: 0;
}
.ui-dialog__description {
  margin: 0;
  color: var(--color-text-secondary);
  font: var(--typography-body-default);
}
.ui-dialog__actions {
  display: flex;
  flex: none;
  justify-content: flex-end;
  gap: var(--space-12-spacing);
}
.ui-dialog--sheet .ui-dialog__actions > * {
  flex: 1;
}
.ui-dialog--modal .ui-dialog__actions {
  gap: var(--space-8-spacing);
}
.ui-dialog--compact {
  gap: var(--space-8-spacing);
  padding-top: var(--space-16-spacing);
}
.ui-dialog--compact .ui-dialog__grabber {
  margin-bottom: var(--space-8-spacing);
}
.ui-dialog--compact .ui-dialog__title {
  font: var(--typography-heading-card);
}
.ui-dialog--compact .ui-dialog__body {
  gap: var(--space-8-spacing);
}
.ui-dialog--display .ui-dialog__title {
  font: var(--typography-display-title);
}
.ui-dialog--stack-actions .ui-dialog__actions {
  flex-direction: column;
  gap: var(--space-8-spacing);
}
.ui-dialog--stack-actions .ui-dialog__actions > * {
  flex: none;
  width: 100%;
}
</style>
