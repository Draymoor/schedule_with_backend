import assert from 'node:assert/strict'
import { test } from 'node:test'

import { publishableBookingIds, publicationProblem } from '../src/lib/booking-publication.ts'

const seminar = { id: 'seminar', title: 'Семинар' }
const lecture = { id: 'lecture', title: 'Лекция' }
const slot = { date: '2026-12-07', startTime: '10:00', endTime: '11:00' }
const seminarMove = {
  ...slot,
  roomId: 'b201',
  id: 'move-seminar',
  title: 'Перенос семинара',
  replacesEventId: seminar.id,
  eventConflicts: [lecture],
  hasStaleMove: false,
}
const lectureMove = {
  ...slot,
  roomId: 'a101',
  id: 'move-lecture',
  title: 'Перенос лекции',
  replacesEventId: lecture.id,
  eventConflicts: [seminar],
  hasStaleMove: false,
}

test('swapping occupied rooms requires both changes to stay selected', () => {
  const swaps = [seminarMove, lectureMove]
  assert.deepEqual(publishableBookingIds(swaps), new Set(swaps.map(booking => booking.id)))
  assert.equal(publicationProblem(swaps), '')
  assert.match(publicationProblem([seminarMove]), /«Лекция»/)
})

test('an unavailable change leaves its source occupied throughout a chain of requests', () => {
  const waiting = { id: 'waiting', eventConflicts: [seminar], hasStaleMove: false }
  const independent = { id: 'independent', eventConflicts: [], hasStaleMove: false }
  for (const blocked of [
    { ...lectureMove, eventConflicts: [{ id: 'exam', title: 'Экзамен' }] },
    { ...lectureMove, hasStaleMove: true },
  ]) {
    const bookings = [waiting, seminarMove, blocked, independent]
    assert.deepEqual(publishableBookingIds(bookings), new Set([independent.id]))
  }
})

test('two alternative changes for one event can each be selected on their own', () => {
  const first = { ...seminarMove, eventConflicts: [seminar] }
  const second = { ...first, id: 'rename', title: 'Новое название', roomId: 'a101' }
  assert.deepEqual(publishableBookingIds([first, second]), new Set([first.id, second.id]))
  assert.match(publicationProblem([first, second]), /изменяют одно мероприятие/)
  assert.equal(publicationProblem([first]), '')
  assert.equal(publicationProblem([second]), '')
})

test('final slots in the same room may touch but must not overlap', () => {
  const first = { ...seminarMove, eventConflicts: [] }
  const next = { ...lectureMove, eventConflicts: [], roomId: first.roomId, startTime: '11:00', endTime: '12:00' }
  assert.equal(publicationProblem([first, next]), '')
  assert.match(publicationProblem([first, { ...next, startTime: '10:45' }]), /пересекаются в одной аудитории/)
})
