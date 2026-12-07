import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import { demoDate, events, users } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingBatchResult, BookingSlot, MyBookingsResponse, ScheduleResponse } from '../src/types/schedule.ts'

const seminar = events.find(event => event.id === 'seminar')!
const study = publicationItem(users.flatMap(user => user.bookings).find(booking => booking.id === 'study-group')!)
const seminarSlot = publicationItem(seminar).placement

async function setup (t: TestContext) {
  const server = startServer(t)
  const owner = await login(server)
  const organizer = await login(server, 'ivan')

  async function propose (replacesEventId: string, title: string, slot: BookingSlot) {
    const response = await server.inject({
      method: 'POST',
      url: '/api/me/bookings',
      cookies: owner,
      payload: { requestId: title, replacesEventId, title, slots: [slot] },
    })
    assert.equal(response.statusCode, 201)
    const [booking] = response.json<BookingBatchResult>().bookings
    assert.ok(booking)
    return publicationItem(booking)
  }

  function publish (requestId: string, items: ReturnType<typeof publicationItem>[]) {
    return server.inject({
      method: 'POST', url: '/api/organizer/bookings/publish', cookies: organizer, payload: { requestId, items },
    })
  }

  async function schedule (date = demoDate) {
    const response = await server.inject(`/api/schedule?weekStart=${weekStart(date)}`)
    assert.equal(response.statusCode, 200)
    return response.json<ScheduleResponse>().events
  }

  async function history () {
    const response = await server.inject({ url: '/api/me/bookings', cookies: owner })
    assert.equal(response.statusCode, 200)
    return response.json<MyBookingsResponse>().bookings
  }

  return { server, organizer, propose, publish, schedule, history }
}

test('publishing a change across weeks preserves the event ID and replaces its confirmed booking', async t => {
  const { server, organizer, propose, publish, schedule, history } = await setup(t)
  const published = await publish('first', [study])
  assert.equal(published.statusCode, 200)
  const before = await schedule()
  const source = before.find(event => event.title === study.original.title)!

  const date = shiftDate(demoDate, 7)
  const nextWeekBefore = await schedule(date)
  const change = await propose(source.id, 'Семинар на следующей неделе', { ...study.placement, date })
  const saved = await publish('move', [change])
  assert.equal(saved.statusCode, 200)
  assert.deepEqual(saved.json(), { publishedCount: 1, affectedWeeks: [weekStart(source.date), weekStart(date)] })
  const oldWeek = await schedule()
  const newWeek = await schedule(date)
  assert.deepEqual(oldWeek, before.filter(event => event.id !== source.id))
  assert.deepEqual(newWeek.find(event => event.id === source.id), { ...source, ...change.original })
  assert.deepEqual(newWeek.filter(event => event.id !== source.id), nextWeekBefore)

  const accepted = await history()
  const previous = { id: study.id, ...study.original, status: 'cancelled' }
  assert.deepEqual(accepted.find(item => item.id === study.id), previous)
  const replacement = accepted.find(item => item.id === change.id)!
  assert.equal(replacement.status, 'confirmed')
  assert.equal(replacement.eventId, source.id)

  const cancelled = await server.inject({
    method: 'POST',
    url: `/api/organizer/events/${source.id}/cancel`,
    cookies: organizer,
    payload: { original: change.original },
  })
  assert.equal(cancelled.statusCode, 200)
  const retry = await publish('move', [change])
  assert.equal(retry.statusCode, 200)
  assert.deepEqual(retry.json(), saved.json())
  const remaining = await schedule(date)
  assert.deepEqual(remaining, nextWeekBefore)
  const after = await history()
  assert.deepEqual(after.find(item => item.id === study.id), previous)
  const withdrawn = after.find(item => item.id === change.id)!
  assert.equal(withdrawn.status, 'cancelled')
  assert.equal(withdrawn.eventId, undefined)
})

test('publication checks final slots and rejects competing replacements without applying any item', async t => {
  const { propose, publish, schedule, history } = await setup(t)
  const move = await propose(seminar.id, 'Поздний семинар', { ...seminarSlot, startTime: '15:00', endTime: '16:00' })
  const rename = await propose(seminar.id, 'Утренний семинар', seminarSlot)
  const before = await schedule()
  const pending = await history()
  const lecture = publicationItem(events.find(event => event.id === 'lecture')!)

  for (const items of [
    [study, move, rename],
    [study, { ...move, placement: lecture.placement }],
    [study, { ...move, placement: study.placement }],
  ]) {
    const conflict = await publish('batch', items)
    assert.equal(conflict.statusCode, 409)
    const current = await schedule()
    const currentBookings = await history()
    assert.deepEqual(current, before)
    assert.deepEqual(currentBookings, pending)
  }

  const saved = await publish('batch', [{ ...study, placement: seminarSlot }, move])
  assert.equal(saved.statusCode, 200)
  assert.deepEqual(saved.json(), { publishedCount: 2, affectedWeeks: [weekStart(demoDate)] })
  const updated = await schedule()
  assert.deepEqual(updated.find(event => event.id === seminar.id), { ...seminar, ...move.original })
  const occupying = updated.find(event => event.title === study.original.title)
  assert.ok(occupying)
  assert.deepEqual(publicationItem(occupying).placement, seminarSlot)

  const inPlace = await propose(seminar.id, 'Новое название', move.placement)
  const renamed = await publish('rename', [inPlace])
  assert.equal(renamed.statusCode, 200)
  const finalEvents = await schedule()
  assert.deepEqual(finalEvents.filter(event => event.id === seminar.id), [{ ...seminar, ...inPlace.original }])
})

test('an edited or removed source prevents the whole batch from being published', async t => {
  const { server, organizer, propose, publish, schedule, history } = await setup(t)
  const change = await propose(seminar.id, 'Переименованный семинар', seminarSlot)
  const { original } = publicationItem(seminar)
  const changes = { ...original, startTime: '08:30' }
  const url = `/api/organizer/events/${seminar.id}`
  const pending = await history()

  for (const action of [
    { method: 'PATCH', url, payload: { original, changes } },
    { method: 'POST', url: url + '/cancel', payload: { original: changes } },
  ] as const) {
    const modified = await server.inject({ ...action, cookies: organizer })
    assert.equal(modified.statusCode, 200)
    const before = await schedule()
    const conflict = await publish('stale', [study, change])
    assert.equal(conflict.statusCode, 409)
    const after = await schedule()
    const afterBookings = await history()
    assert.deepEqual(after, before)
    assert.deepEqual(afterBookings, pending)
  }
})
