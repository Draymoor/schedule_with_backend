import assert from 'node:assert/strict'
import { test } from 'node:test'

import { withTimeMinutes } from '../src/lib/calendar.ts'
import { cardHeight, needsCompactList } from '../src/lib/schedule-grid.ts'

import type { ScheduleGridItem } from '../src/types/schedule.ts'

const rooms = [{ id: 'a', name: 'А-101' }, { id: 'b', name: 'Б-201' }]

function event (roomId: string, startTime: string, endTime: string): ScheduleGridItem {
  return withTimeMinutes({
    id: `${roomId}-${startTime}`,
    title: 'Семинар',
    date: '2026-12-07',
    ownerId: null,
    isMine: false,
    responsible: 'Кафедра',
    roomId,
    startTime,
    endTime,
  })
}

test('a one-hour card has 66 pixels of height after the gap', () => {
  assert.equal(cardHeight(event('a', '10:00', '11:00')), 66)
})

test('compact list appears below 36 pixels in a visible room', () => {
  const short = event('a', '09:00', '09:34')
  const tall = event('b', '09:00', '09:35')
  assert.equal(needsCompactList([short, tall], rooms), true)
  assert.equal(needsCompactList([short, tall], rooms.slice(1)), false)
  assert.equal(needsCompactList([], rooms), false)
})

test('compact list requires four concurrent lanes in one room and reuses a lane at the end of a slot', () => {
  const three = [event('a', '09:00', '10:00'), event('a', '09:10', '10:10'), event('a', '09:20', '10:20')]
  assert.equal(needsCompactList(three, rooms), false)
  assert.equal(needsCompactList([...three, event('a', '09:59', '11:00')], rooms), true)
  assert.equal(needsCompactList([...three, event('a', '10:00', '11:00')], rooms), false)
  assert.equal(needsCompactList([...three, event('b', '09:59', '11:00')], rooms), false)
})
