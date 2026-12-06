import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import { demoDate, events, users } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingEditResponse, ScheduleResponse } from '../src/types/schedule.ts'

const request = { method: 'POST', url: '/api/organizer/events/move' } as const
const lecture = events.find(event => event.id === 'lecture')!
const lectureItem = publicationItem(lecture)
const bookings = users.flatMap(user => user.bookings)
const study = publicationItem(bookings.find(booking => booking.id === 'study-group')!)
const presentation = publicationItem(bookings.find(booking => booking.id === 'presentation')!)

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

function schedule (server: ReturnType<typeof startServer>, date = demoDate) {
  return read<ScheduleResponse>(server, `/api/schedule?weekStart=${weekStart(date)}`)
}

async function publishedPair (t: TestContext) {
  const server = startServer(t)
  const anna = await login(server)
  const ivan = await login(server, 'ivan')
  const items = [study, { ...presentation, placement: { ...study.placement, roomId: 'b202' } }]
  const published = await server.inject({
    method: 'POST', url: '/api/organizer/bookings/publish', cookies: ivan, payload: { requestId: 'publish', items },
  })
  assert.equal(published.statusCode, 200)

  async function readState () {
    const { events } = await schedule(server)
    const { booking: first } = await read<BookingEditResponse>(server, `/api/me/bookings/${study.id}`, anna)
    const { booking: second } = await read<BookingEditResponse>(server, `/api/me/bookings/${presentation.id}`, ivan)
    return { events, first, second }
  }

  const before = await readState()
  const first = publicationItem(before.events.find(event => event.id === before.first.eventId)!)
  const second = publicationItem(before.events.find(event => event.id === before.second.eventId)!)
  return { server, ivan, before, readState, first, second }
}

test('only an organizer can submit event moves with unique IDs, snapshots and valid intervals', async t => {
  const server = startServer(t)
  const item = { ...lectureItem, placement: { ...lectureItem.placement, roomId: 'b202' } }
  const payload = { requestId: 'move', items: [item] }
  const guest = await server.inject({ ...request, payload })
  assert.equal(guest.statusCode, 401)
  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const denied = await server.inject({ ...request, cookies, payload })
    assert.equal(denied.statusCode, 403, name)
  }

  const before = await schedule(server)
  const cookies = await login(server, 'ivan')
  for (const invalid of [
    {}, { ...payload, requestId: ' ' }, { ...payload, items: [] }, { ...payload, items: [item, item] },
    { ...payload, items: [{ ...item, id: ' ' }] }, { ...payload, items: [{ id: item.id, original: item.original }] },
    { ...payload, items: [{ id: item.id, placement: item.placement }] },
    ...[{ roomId: 'missing' }, { date: '2027-02-29' }, { startTime: '24:00' }, { endTime: '09:40' }, { endTime: '24:01' }]
      .map(change => ({ ...payload, items: [{ ...item, placement: { ...item.placement, ...change } }] })),
  ]) {
    const response = await server.inject({ ...request, cookies, payload: invalid })
    assert.equal(response.statusCode, 400, JSON.stringify(invalid))
  }

  const after = await schedule(server)
  assert.deepEqual(after, before)
})

test('events can swap occupied rooms together and each owner’s confirmed booking follows its event', async t => {
  const { server, ivan, before, readState, first, second } = await publishedPair(t)
  const items = [{ ...first, placement: second.placement }, { ...second, placement: first.placement }]
  const response = await server.inject({ ...request, cookies: ivan, payload: { requestId: 'swap', items } })
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { movedCount: 2 })

  const after = await readState()
  for (const { id, placement } of items) {
    const original = before.events.find(event => event.id === id)
    assert.deepEqual(after.events.filter(event => event.id === id), [{ ...original, ...placement }])
  }
  assert.deepEqual(after.first, { ...before.first, ...second.placement })
  assert.deepEqual(after.second, { ...before.second, ...first.placement })
})

test('a missing, stale or conflicting event leaves every event and linked booking in its original slot', async t => {
  const { server, ivan, before, readState, first, second } = await publishedPair(t)
  const moveFirst = { ...first, placement: { ...first.placement, roomId: 'b201' } }
  const conflicts = [
    { ...second, placement: lectureItem.placement },
    { ...second, placement: { ...moveFirst.placement, startTime: '17:15', endTime: '18:45' } },
    ...[{ title: 'Старое название' }, { roomId: 'a101' }, { date: shiftDate(demoDate, 1) },
      { startTime: '16:15' }, { endTime: '17:45' }]
      .map(change => ({ ...second, original: { ...second.original, ...change } })),
  ]
  for (const other of [{ ...second, id: 'missing' }, ...conflicts]) {
    const payload = { requestId: 'move', items: [moveFirst, other] }
    const response = await server.inject({ ...request, cookies: ivan, payload })
    assert.equal(response.statusCode, other.id === 'missing' ? 404 : 409, JSON.stringify(other))
    const actual = await readState()
    assert.deepEqual(actual, before)
  }

  const corrected = await server.inject({ ...request, cookies: ivan, payload: { requestId: 'move', items: [moveFirst] } })
  assert.equal(corrected.statusCode, 200)
})

test('one batch can move standalone events on separate weeks, touch another interval and end at midnight', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const consultation = events.find(event => event.id === 'consultation')!
  const { original } = publicationItem(consultation)
  const laterDate = shiftDate(demoDate, 7)
  const changes = { ...original, date: laterDate }
  const edited = await server.inject({
    method: 'PATCH', url: `/api/organizer/events/${consultation.id}`, cookies, payload: { original, changes },
  })
  assert.equal(edited.statusCode, 200)

  const laterItem = publicationItem({ ...consultation, ...changes })
  const firstSlot = { ...lectureItem.placement, roomId: 'a101', startTime: '10:30', endTime: '12:00' }
  const secondSlot = { ...laterItem.placement, startTime: '22:30', endTime: '24:00' }
  const items = [{ ...lectureItem, placement: firstSlot }, { ...laterItem, placement: secondSlot }]
  const response = await server.inject({ ...request, cookies, payload: { requestId: 'weeks', items } })
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { movedCount: 2 })

  for (const [event, slot] of [[lecture, firstSlot], [consultation, secondSlot]] as const) {
    const week = await schedule(server, slot.date)
    assert.deepEqual(week.events.filter(item => item.id === event.id), [{ ...event, ...slot }])
  }
})

test('a pending booking allows a move, and retries preserve a subsequent change', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const placement = study.placement
  const payload = { requestId: 'first', items: [{ ...lectureItem, placement }] }
  const move = { ...request, cookies, payload }
  const results = await Promise.all([server.inject(move), server.inject(move)])
  for (const result of results) {
    assert.equal(result.statusCode, 200)
    assert.deepEqual(result.json(), { movedCount: 1 })
  }

  const current = publicationItem({ ...lecture, ...placement })
  const restored = await server.inject({
    ...request, cookies, payload: { requestId: 'restore', items: [{ ...current, placement: lectureItem.placement }] },
  })
  assert.equal(restored.statusCode, 200)

  const nextSession = await login(server, 'ivan')
  const repeated = await server.inject({ ...request, cookies: nextSession, payload })
  assert.equal(repeated.statusCode, 200)
  assert.deepEqual(repeated.json(), { movedCount: 1 })

  const reused = await server.inject({
    ...request, cookies: nextSession, payload: { ...payload, items: [{ ...lectureItem, placement: { ...placement, roomId: 'b201' } }] },
  })
  assert.equal(reused.statusCode, 409)
  const after = await schedule(server)
  assert.deepEqual(after.events.filter(event => event.id === lecture.id), [lecture])
})
