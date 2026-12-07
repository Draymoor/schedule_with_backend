import { shallowRef, type Ref } from 'vue'
import { onKeyStroke, useDraggable, useRafFn } from '@vueuse/core'

import { timeLabel } from '../lib/calendar.ts'

import type { BookingSlot, ScheduleGridItem } from '../types/schedule.ts'

interface GridDragOptions {
  hourHeight: number
  firstMinute: () => number
  findItem: (id: string) => ScheduleGridItem | undefined
  drop: (item: ScheduleGridItem, slot: BookingSlot) => void
}

interface Gesture {
  item: ScheduleGridItem
  start: PointerEvent
  pointer: PointerEvent
  initialScrollTop: number
  moved: boolean
}

export function useScheduleDrag (grid: Ref<HTMLElement | null>, options: GridDragOptions) {
  let gesture: Gesture | undefined
  let blockClick = false
  const preview = shallowRef<BookingSlot & { item: ScheduleGridItem, startMinutes: number, endMinutes: number }>()

  function updatePreview () {
    const root = grid.value
    if (!gesture?.moved || !root) return

    const { item, start, pointer, initialScrollTop } = gesture
    const column = document.elementFromPoint(pointer.clientX, pointer.clientY)?.closest<HTMLElement>('[data-room-id]')
    const roomId = column?.dataset.roomId
    if (!column || !roomId || !root.contains(column)) {
      preview.value = undefined
      return
    }

    const delta = (pointer.clientY - start.clientY + root.scrollTop - initialScrollTop) * 60 / options.hourHeight
    const snapped = item.startMinutes + Math.round(delta / 15) * 15
    const duration = item.endMinutes - item.startMinutes
    const startMinutes = Math.max(options.firstMinute(), Math.min(24 * 60 - duration, snapped))
    if (roomId === preview.value?.roomId && startMinutes === preview.value.startMinutes) return

    const endMinutes = startMinutes + duration
    preview.value = {
      item,
      roomId,
      date: item.date,
      startMinutes,
      endMinutes,
      startTime: timeLabel(startMinutes).padStart(5, '0'),
      endTime: timeLabel(endMinutes).padStart(5, '0'),
    }
  }

  function edgeSpeed (position: number, min: number, max: number) {
    const margin = 32
    if (position < min + margin) return -Math.min(1, (min + margin - position) / margin)
    if (position > max - margin) return Math.min(1, (position - max + margin) / margin)
    return 0
  }

  const { pause, resume } = useRafFn(({ delta }) => {
    const root = grid.value
    if (!root || !gesture || !preview.value) return

    const corner = root.querySelector('.schedule-grid__corner')?.getBoundingClientRect()
    if (!corner) return

    const bounds = root.getBoundingClientRect()
    const speed = 0.6 * Math.min(delta, 32)
    const dx = edgeSpeed(gesture.pointer.clientX, corner.right, bounds.left + root.clientLeft + root.clientWidth)
    const dy = edgeSpeed(gesture.pointer.clientY, corner.bottom, bounds.top + root.clientTop + root.clientHeight)
    if (dx || dy) root.scrollBy(dx * speed, dy * speed)
  }, { immediate: false })

  function finish () {
    blockClick = gesture?.moved ?? false
    gesture = undefined
    preview.value = undefined
    pause()
  }

  onKeyStroke('Escape', () => {
    if (gesture) finish()
  })

  useDraggable(grid, {
    onStart (_, event) {
      if (!event.isPrimary || !(event.target instanceof Element)) return false
      blockClick = false

      const card = event.target.closest<HTMLElement>('[data-move-id]')
      const item = card?.dataset.moveId && options.findItem(card.dataset.moveId)
      if (!item || !grid.value) return false
      if (event.pointerType === 'touch' && !event.target.closest('.event-card__drag-handle')) return false

      gesture = {
        item,
        start: event,
        pointer: event,
        initialScrollTop: grid.value.scrollTop,
        moved: false,
      }
    },
    onMove (_, event) {
      if (!gesture || gesture.start.pointerId !== event.pointerId) return

      gesture.pointer = event
      if (!gesture.moved) {
        const distance = Math.hypot(event.clientX - gesture.start.clientX, event.clientY - gesture.start.clientY)
        if (distance < 5) return
        gesture.moved = true
        resume()
      }
      updatePreview()
    },
    onEnd (_, event) {
      if (!gesture) return
      if (!gesture.moved || event.type === 'pointercancel' || gesture.start.pointerId !== event.pointerId) {
        finish()
        return
      }

      const { item } = gesture
      gesture.pointer = event
      updatePreview()

      const slot = preview.value
      finish()

      if (!slot || !options.findItem(item.id)) return

      const { roomId, date, startTime, endTime } = slot
      if (roomId === item.roomId && startTime === item.startTime) return

      options.drop(item, { roomId, date, startTime, endTime })
    },
  })

  function suppressDragClick (event: MouseEvent) {
    if (!blockClick || !event.detail) return

    blockClick = false
    event.stopPropagation()
    event.preventDefault()
  }

  return { preview, updatePreview, suppressDragClick }
}
