import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate, users } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { weekStart } from '../src/lib/calendar.ts'

import type {
  BookingBatchResult, BookingEditResponse, OrganizerBooking, PlacementBatchInput, ScheduleResponse,
} from '../src/types/schedule.ts'

const route = '/api/organizer/bookings/publish'
const weekQuery = `?weekStart=${weekStart(demoDate)}`
const allBookings = users.flatMap(user => user.bookings)

const study = publicationItem(allBookings.find(booking => booking.id === 'study-group')!)
const presentation = publicationItem(allBookings.find(booking => booking.id === 'presentation')!)
const nextDay = publicationItem(allBookings.find(booking => booking.id === 'late-project')!)
const movedStudy = { ...study, placement: { ...study.placement, roomId: 'b201', startTime: '22:30', endTime: '24:00' } }
const input: PlacementBatchInput = { requestId: 'publish-test', items: [movedStudy, presentation] }
const request = { method: 'POST', url: route, payload: input } as const

async function readState (server: ReturnType<typeof startServer>, cookies: Awaited<ReturnType<typeof login>>) {
  const schedule = await server.inject('/api/schedule' + weekQuery)
  const incoming = await server.inject({ url: '/api/organizer/bookings' + weekQuery, cookies })
  const count = await server.inject({ url: '/api/organizer/bookings/count', cookies })
  assert.equal(schedule.statusCode, 200)
  assert.equal(incoming.statusCode, 200)
  assert.equal(count.statusCode, 200)
  return {
    events: schedule.json<ScheduleResponse>().events,
    pending: incoming.json<OrganizerBooking[]>(),
    count: count.json<{ count: number }>().count,
  }
}

test('only an organizer can publish bookings', async t => {
  const server = startServer(t)
  const guest = await server.inject(request)
  assert.equal(guest.statusCode, 401)

  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const forbidden = await server.inject({ ...request, cookies })
    assert.equal(forbidden.statusCode, 403, name)
  }
})

test('publishing links each confirmed booking to one public event, including after a retry in another session', async t => {
  const server = startServer(t)
  const anna = await login(server, 'anna')
  const ivan = await login(server, 'ivan')
  const before = await readState(server, ivan)

  const published = await server.inject({ ...request, cookies: ivan })
  assert.equal(published.statusCode, 200)
  assert.deepEqual(published.json(), { publishedCount: 2, affectedWeeks: [weekStart(demoDate)] })

  const otherSession = await login(server, 'ivan')
  const retry = await server.inject({ ...request, cookies: otherSession })
  assert.equal(retry.statusCode, 200)
  assert.deepEqual(retry.json(), published.json())

  const after = await readState(server, ivan)
  assert.equal(after.count, before.count - 2)
  assert.deepEqual(after.pending, before.pending.filter(booking => !input.items.some(item => item.id === booking.id)))
  const added = after.events.filter(event => !before.events.some(original => original.id === event.id))
  assert.equal(after.events.length, before.events.length + 2)
  assert.equal(new Set(added.map(event => event.id)).size, 2)

  for (const [item, ownerId, responsible, cookies] of [
    [movedStudy, 'anna', 'Анна Смирнова', anna], [presentation, 'ivan', 'Иван Соколов', ivan],
  ] as const) {
    const detail = await server.inject({ url: `/api/me/bookings/${item.id}`, cookies })
    assert.equal(detail.statusCode, 200)
    const { booking } = detail.json<BookingEditResponse>()
    const event = added.find(event => event.id === booking.eventId)
    assert.ok(event)
    assert.notEqual(event.id, item.id)
    const fields = { title: item.original.title, ...item.placement }
    assert.deepEqual(event, { ...fields, id: event.id, ownerId, responsible })
    assert.deepEqual(booking, { ...fields, id: item.id, status: 'confirmed', eventId: event.id })
  }

  for (const payload of [{ ...input, items: [study, presentation] }, { ...input, requestId: 'new-publication' }]) {
    const invalidRetry = await server.inject({ ...request, cookies: ivan, payload })
    assert.equal(invalidRetry.statusCode, 409)
  }
  const unchanged = await readState(server, ivan)
  assert.deepEqual(unchanged, after)

  const isolated = startServer(t)
  const isolatedSession = await login(isolated, 'ivan')
  const independent = await readState(isolated, isolatedSession)
  assert.deepEqual(independent, before)
})

test('invalid input and stale booking snapshots leave the entire batch pending', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const before = await readState(server, cookies)
  for (const payload of [
    {}, { ...input, requestId: ' ' }, { ...input, items: [] }, { ...input, items: [study, study] },
    { ...input, items: [study, nextDay] }, { ...input, items: [{ id: study.id, original: study.original }] },
    { ...input, items: [{ id: study.id, placement: study.placement }] },
    ...[{ roomId: 'missing' }, { date: nextDay.original.date }, { endTime: '16:10' }, { endTime: '24:01' }]
      .map(change => ({ ...input, items: [{ ...study, placement: { ...study.placement, ...change } }] })),
  ]) {
    const response = await server.inject({ ...request, cookies, payload })
    assert.equal(response.statusCode, 400, JSON.stringify(payload))
  }

  for (const changes of [
    { title: 'Другое название' }, { roomId: 'a101' }, { date: nextDay.original.date },
    { startTime: '18:15' }, { endTime: '19:30' },
  ]) {
    const original = { ...presentation.original, ...changes }
    const placement = { ...presentation.placement, date: original.date }
    const payload = { ...input, items: [{ id: presentation.id, original, placement }] }
    const response = await server.inject({ ...request, cookies, payload })
    assert.equal(response.statusCode, 409, JSON.stringify(changes))
  }

  for (const stale of [
    { ...presentation, id: 'missing' },
    { ...presentation, original: { ...presentation.original, title: 'Прежнее название' } },
  ]) {
    const response = await server.inject({ ...request, cookies, payload: { ...input, items: [movedStudy, stale] } })
    assert.equal(response.statusCode, 409)
  }

  const unchanged = await readState(server, cookies)
  assert.deepEqual(unchanged, before)
  const corrected = await server.inject({ ...request, cookies })
  assert.equal(corrected.statusCode, 200)
})

test('public and within-batch overlaps reject every item, while adjacent intervals can be published', async t => {
  const server = startServer(t)
  const anna = await login(server, 'anna')
  const cookies = await login(server, 'ivan')
  const slots = [['10:30', '11:30'], ['11:30', '12:00'], ['11:00', '11:45'], ['09:30', '10:00']]
    .map(([startTime, endTime]) => ({ date: demoDate, roomId: 'a101', startTime, endTime }))
  const created = await server.inject({
    method: 'POST',
    url: '/api/me/bookings',
    cookies: anna,
    payload: { requestId: 'slots', title: 'Встреча', slots },
  })
  assert.equal(created.statusCode, 201)
  const [first, adjacent, overlapsFirst, overlapsSeminar] = created.json<BookingBatchResult>().bookings.map(publicationItem)
  const before = await readState(server, cookies)
  for (const items of [
    [first, { ...adjacent, placement: overlapsSeminar.placement }],
    [first, { ...adjacent, placement: overlapsFirst.placement }],
    [{ ...first, placement: adjacent.placement }, adjacent],
  ]) {
    const payload = { ...input, items }
    const response = await server.inject({ ...request, cookies, payload })
    assert.equal(response.statusCode, 409)
  }
  const unchanged = await readState(server, cookies)
  assert.deepEqual(unchanged, before)

  const moved = { ...overlapsSeminar, placement: adjacent.placement }
  const accepted = await server.inject({ ...request, cookies, payload: { ...input, items: [first, moved] } })
  assert.equal(accepted.statusCode, 200)
  assert.deepEqual(accepted.json(), { publishedCount: 2, affectedWeeks: [weekStart(demoDate)] })

  const after = await readState(server, cookies)
  assert.deepEqual(after.pending, before.pending.filter(booking => booking.id !== first.id && booking.id !== moved.id))

  const later = await server.inject({ ...request, cookies, payload: { requestId: 'later', items: [overlapsFirst] } })
  assert.equal(later.statusCode, 409)

  const newBooking = await server.inject({
    method: 'POST',
    url: '/api/me/bookings',
    cookies: anna,
    payload: { requestId: 'later-booking', title: 'Проверка', slots: [slots[0]] },
  })
  assert.equal(newBooking.statusCode, 201)
  const { conflicts } = newBooking.json<BookingBatchResult>()
  assert.equal(conflicts.length, 1)
  assert.deepEqual(conflicts[0].events.map(event => event.title), ['Встреча'])
})
