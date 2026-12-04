import type { BookingDraft } from '../types/booking-draft.ts'
import type { BookingSlot } from '../types/schedule.ts'

const emptyFields = { date: '', roomId: '', startTime: '', endTime: '' }
const slotKeys = ['date', 'roomId', 'startTime', 'endTime'] as const

export function draftSlotFields (draft: BookingDraft, index: number | null): BookingSlot | undefined {
  if (index === draft.editingIndex) return draft.fields

  const pending = draft.pendingEdits?.find(edit => edit.index === index)
  return pending?.fields ?? (index === null ? undefined : draft.slots[index])
}

export function selectDraftSlot (draft: BookingDraft, index: number | null): BookingDraft {
  const fields = draftSlotFields(draft, index)
  if (!fields || index === draft.editingIndex) return draft

  const pendingEdits = (draft.pendingEdits ?? []).filter(edit => edit.index !== index)
  const saved = draft.editingIndex === null ? emptyFields : draft.slots[draft.editingIndex]
  if (saved && slotKeys.some(key => saved[key] !== draft.fields[key])) {
    pendingEdits.push({ index: draft.editingIndex, fields: draft.fields })
  }

  return { ...draft, fields, editingIndex: index, pendingEdits }
}

export function finishDraftSlot (draft: BookingDraft): BookingDraft {
  const previous = draft.pendingEdits?.at(-1)
  return {
    ...draft,
    fields: previous?.fields ?? emptyFields,
    editingIndex: previous?.index ?? null,
    pendingEdits: draft.pendingEdits?.slice(0, -1),
  }
}

export function removeDraftSlot (draft: BookingDraft, index: number): BookingDraft {
  const slots = draft.slots.filter((_, i) => i !== index)
  const pendingEdits = draft.pendingEdits
    ?.filter(edit => edit.index !== index)
    .map(edit => edit.index !== null && edit.index > index ? { ...edit, index: edit.index - 1 } : edit)

  const next = { ...draft, slots, pendingEdits }
  if (draft.editingIndex === index) return finishDraftSlot(next)
  if (draft.editingIndex !== null && draft.editingIndex > index) next.editingIndex = draft.editingIndex - 1
  return next
}
