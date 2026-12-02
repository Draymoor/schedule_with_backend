<script setup lang="ts">
import { computed, ref } from 'vue'

import BookingFields from './BookingFields.vue'
import UiActionBar from './UiActionBar.vue'
import UiBanner from './UiBanner.vue'
import UiButton from './UiButton.vue'
import UiIconButton from './UiIconButton.vue'

import { bookingEditSchema, intervalDuration } from '../lib/booking-form.ts'
import { localDate } from '../lib/calendar.ts'

import type { BookingDraft } from '../types/booking-draft.ts'
import type { BookingEditInput, ScheduleRoom } from '../types/schedule.ts'

const props = defineProps<{
  draft: BookingDraft
  rooms: ScheduleRoom[]
  saving: boolean
  stored: boolean
  error?: string
}>()
const emit = defineEmits<{ change: [draft: BookingDraft], submit: [] }>()

const locked = computed(() => props.saving || !!props.draft.requestId)
const fields = computed<BookingEditInput>({
  get: () => ({ ...props.draft.fields, title: props.draft.title }),
  set (input) {
    if (locked.value) return
    const { title, ...fields } = input
    emit('change', { ...props.draft, title, fields })
  },
})

const slotValidation = computed(() => bookingEditSchema.safeParse(fields.value))
const showErrors = ref(false)

const editingSlot = computed(() => props.draft.editingIndex !== null)
const hasUncommittedSlot = computed(() => {
  if (editingSlot.value) return true

  const { fields, slots } = props.draft
  if (fields.roomId || fields.startTime || fields.endTime) return true

  // У первого интервала сегодняшняя дата уже заполнена. После добавления даты очищаются.
  return slots.length > 0 && fields.date !== ''
})

const canSubmit = computed(() => {
  const { requestId, slots, title } = props.draft
  if (props.saving || !slots.length) return false
  if (requestId) return true
  if (hasUncommittedSlot.value) return false

  return slots.every(slot => bookingEditSchema.safeParse({ ...slot, title }).success)
})

const emptyFields = { date: '', roomId: '', startTime: '', endTime: '' }

function commitSlot () {
  if (locked.value) return
  showErrors.value = true

  const result = slotValidation.value
  if (!result.success) return

  const { title, ...slot } = result.data
  const slots = [...props.draft.slots]

  if (props.draft.editingIndex === null) {
    slots.push(slot)
  } else {
    slots[props.draft.editingIndex] = slot
  }

  showErrors.value = false
  emit('change', { ...props.draft, title, slots, fields: { ...emptyFields }, editingIndex: null })
}

function editSlot (index: number) {
  const slot = props.draft.slots[index]
  if (locked.value || hasUncommittedSlot.value || !slot) return

  showErrors.value = true
  emit('change', { ...props.draft, fields: { ...slot }, editingIndex: index })
}

function cancelSlot () {
  if (locked.value) return
  showErrors.value = false
  emit('change', { ...props.draft, fields: { ...emptyFields }, editingIndex: null })
}

function removeSlot (index: number) {
  if (locked.value) return

  const slots = props.draft.slots.filter((_, i) => i !== index)

  let { editingIndex, fields } = props.draft
  if (index === editingIndex) {
    editingIndex = null
    fields = { ...emptyFields }
    showErrors.value = false
  } else if (editingIndex !== null && index < editingIndex) {
    editingIndex--
  }

  emit('change', { ...props.draft, slots, editingIndex, fields })
}

function submit () {
  if (!canSubmit.value) return

  emit('submit')
}
</script>

<template>
  <form
    class="booking-form"
    novalidate
    @submit.prevent="submit"
  >
    <div class="booking-form__body booking-batch__body">
      <BookingFields
        :key="`${draft.editingIndex}:${draft.slots.length}`"
        v-model="fields"
        class="booking-fields--batch"
        :rooms="rooms"
        :validation="slotValidation"
        :disabled="locked"
        :show-errors="showErrors"
      />

      <section class="booking-batch__slots">
        <h2>Набор заявок</h2>
        <div
          v-for="(slot, index) in draft.slots"
          :key="index"
          class="booking-batch__slot"
          :class="{ 'is-editing': index === draft.editingIndex }"
        >
          <div class="booking-batch__slot-text">
            <h3>
              {{ rooms.find(room => room.id === slot.roomId)?.name ?? slot.roomId }} ·
              <span class="booking-batch__date">{{ localDate(slot.date).toFormat('ccc, d MMMM') }}</span>
            </h3>
            <p>{{ slot.startTime }}–{{ slot.endTime }} · {{ intervalDuration(slot.startTime, slot.endTime) }}</p>
          </div>
          <UiIconButton
            icon="pencil"
            :label="`Изменить интервал ${index + 1}`"
            :disabled="locked || hasUncommittedSlot"
            @click="editSlot(index)"
          />
          <UiIconButton
            icon="x"
            :label="`Удалить интервал ${index + 1}`"
            :disabled="locked"
            @click="removeSlot(index)"
          />
        </div>

        <p v-if="!draft.slots.length">
          Заявок пока нет — добавьте хотя бы одну.
        </p>

        <template v-if="!locked">
          <UiButton
            class="booking-batch__add"
            variant="secondary"
            @click="commitSlot"
          >
            {{ editingSlot ? 'Сохранить изменения' : 'Добавить ещё' }}
          </UiButton>
          <UiButton
            v-if="hasUncommittedSlot && draft.slots.length"
            variant="ghost"
            @click="cancelSlot"
          >
            Отменить правку интервала
          </UiButton>
        </template>
      </section>

      <p v-if="hasUncommittedSlot && draft.slots.length && !locked">
        Чтобы отправить набор, сохраните или отмените правку интервала.
      </p>

      <UiBanner
        v-if="error"
        state="error"
        :text="error"
      />
    </div>

    <UiActionBar
      class="booking-form__bar booking-batch__bar"
      :autosave="stored ? 'Сохранено в черновик' : undefined"
    >
      <UiButton
        type="submit"
        :disabled="!canSubmit"
        :loading="saving"
      >
        {{ draft.requestId && !saving ? 'Повторить отправку' : 'Отправить' }}
      </UiButton>
    </UiActionBar>
  </form>
</template>

<style scoped src="../styles/booking-form.css"></style>

<style scoped>
.booking-batch__body {
  gap: var(--space-24-spacing);
  padding-top: var(--space-16-spacing);
}
.booking-batch__slots {
  display: grid;
  gap: var(--space-8-spacing);
}
.booking-batch__slots h2 {
  font: var(--typography-label);
}
.booking-batch__slot {
  display: flex;
  align-items: center;
  gap: var(--space-8-spacing);
  min-height: 72px;
  padding: var(--space-12-spacing) var(--space-16-spacing);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-12);
  background: var(--color-surface);
}
.booking-batch__slot.is-editing {
  border-color: var(--color-accent);
}
.booking-batch__slot-text {
  display: grid;
  flex: 1;
  gap: var(--space-4-spacing);
  min-width: 0;
  overflow-wrap: anywhere;
}
.booking-batch__slot h3 {
  color: var(--color-text-primary);
}
.booking-batch__date {
  display: inline-block;
}
.booking-batch__date::first-letter {
  text-transform: uppercase;
}
.booking-batch__add {
  color: var(--color-accent);
  background: var(--color-surface);
  border-color: var(--color-border);
}
.booking-batch__bar :deep(p) {
  text-align: left;
}
</style>
