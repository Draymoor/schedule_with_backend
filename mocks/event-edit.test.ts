import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import { demoDate, events } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingEditInput, BookingEditResponse, MyBookingsResponse, ScheduleBooking, ScheduleResponse } from '../src/types/schedule.ts'

const route = '/api/organizer/events'
const lecture = events.find(event => event.id === 'lecture')!
const weekQuery = `?weekStart=${weekStart(demoDate)}`

function fields ({ title, date, roomId, startTime, endTime }: BookingEditInput) {
  return { title, date, roomId, startTime, endTime }
}

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

async function publishStudyGroup (t: TestContext) {
  const server = startServer(t)
  const anna = await login(server)
  const ivan = await login(server, 'ivan')
  const bookingUrl = '/api/me/bookings/study-group'
  const { booking } = await read<BookingEditResponse>(server, bookingUrl, anna)
  const item = publicationItem(booking)

  const published = await server.inject({
    method: 'POST',
    url: '/api/organizer/bookings/publish',
    cookies: ivan,
    payload: { requestId: 'publish-study-group', items: [item] },
  })
  assert.equal(published.statusCode, 200)

  const { booking: confirmed } = await read<BookingEditResponse>(server, bookingUrl, anna)
  const { events } = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  const event = events.find(item => item.id === confirmed.eventId)
  assert.ok(event)
  const request = { method: 'PATCH', url: `${route}/${event.id}`, cookies: ivan } as const
  return { server, request, event, original: item.original, confirmed, anna, bookingUrl }
}

test('editing a published event requires an organizer and an existing event', async t => {
  const server = startServer(t)
  const original = fields(lecture)
  const payload = { original, changes: { ...original, title: 'Новое название' } }
  const request = { method: 'PATCH', url: `${route}/${lecture.id}`, payload } as const
  const guest = await server.inject(request)
  assert.equal(guest.statusCode, 401)

  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const denied = await server.inject({ ...request, cookies })
    assert.equal(denied.statusCode, 403, name)
  }
  const cookies = await login(server, 'ivan')
  const missing = await server.inject({ ...request, url: `${route}/missing`, cookies })
  assert.equal(missing.statusCode, 404)
})

test('a standalone event can be renamed in place, moved between adjacent events or over a pending request', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const request = { method: 'PATCH', url: `${route}/${lecture.id}`, cookies } as const
  let original = fields(lecture)
  for (const change of [
    { title: 'Открытая лекция' },
    { roomId: 'a101', startTime: '10:30', endTime: '12:00' },
    { roomId: 'a102', startTime: '16:00', endTime: '17:30' },
  ]) {
    const changes = { ...original, ...change }
    const response = await server.inject({ ...request, payload: { original, changes } })
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json(), { ...lecture, ...changes })
    original = changes
  }
  const schedule = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  assert.deepEqual(schedule.events.filter(event => event.id === lecture.id), [{ ...lecture, ...original }])
})

test('invalid, stale and overlapping edits preserve the published event and its confirmed booking', async t => {
  const { server, request, original, anna, bookingUrl, confirmed } = await publishStudyGroup(t)
  const before = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  const changes = { ...original, title: 'Практическое занятие' }
  for (const payload of [
    { original }, { changes }, { original: { title: 'Снимок' }, changes },
    ...[{ title: ' ' }, { roomId: 'missing' }, { date: '2027-02-29' }, { endTime: '16:10' }, { endTime: '24:01' }]
      .map(change => ({ original, changes: { ...changes, ...change } })),
  ]) {
    const result = await server.inject({ ...request, payload })
    assert.equal(result.statusCode, 400, JSON.stringify(payload))
  }

  for (const change of [
    { title: 'Встреча' }, { date: shiftDate(original.date, 1) }, { roomId: 'b201' },
    { startTime: '16:15' }, { endTime: '17:45' },
  ]) {
    const stale = await server.inject({ ...request, payload: { original: { ...original, ...change }, changes } })
    assert.equal(stale.statusCode, 409, JSON.stringify(change))
  }
  const conflict = await server.inject({
    ...request, payload: { original, changes: { ...changes, startTime: '10:45', endTime: '11:15' } },
  })
  assert.equal(conflict.statusCode, 409)

  const after = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  const detail = await read<BookingEditResponse>(server, bookingUrl, anna)
  assert.deepEqual(after, before)
  assert.deepEqual(detail.booking, confirmed)
})

test('concurrent moves across weeks keep one event and one linked booking at the winning interval', async t => {
  const { server, request, original, event, confirmed, anna } = await publishStudyGroup(t)
  const date = shiftDate(original.date, 7)
  const changes = { title: 'Вечерняя практика', date, roomId: 'b202', startTime: '23:45', endTime: '24:00' }
  const alternatives = [changes, { ...changes, roomId: 'b201' }]
  const results = await Promise.all(alternatives.map(changes =>
    server.inject({ ...request, payload: { original, changes } })
  ))
  assert.deepEqual(results.map(result => result.statusCode).sort(), [200, 409])
  const winner = results.findIndex(result => result.statusCode === 200)
  const updatedEvent = { ...event, ...alternatives[winner] }
  const updatedBooking = { ...confirmed, ...alternatives[winner] }
  assert.deepEqual(results[winner]!.json(), updatedEvent)

  const newWeekQuery = `?weekStart=${weekStart(date)}`
  for (const query of [weekQuery, newWeekQuery]) {
    const schedule = await read<ScheduleResponse>(server, '/api/schedule' + query)
    const bookings = await read<ScheduleBooking[]>(server, '/api/me/bookings' + query, anna)
    assert.deepEqual(schedule.events.filter(item => item.id === event.id), query === newWeekQuery ? [updatedEvent] : [])
    assert.deepEqual(bookings.filter(item => item.id === confirmed.id), query === newWeekQuery ? [updatedBooking] : [])
  }
})

test('only an organizer can cancel a standalone event', async t => {
  const server = startServer(t)
  const request = { method: 'POST', url: `${route}/${lecture.id}/cancel`, payload: { original: fields(lecture) } } as const
  const guest = await server.inject(request)
  assert.equal(guest.statusCode, 401)
  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const forbidden = await server.inject({ ...request, cookies })
    assert.equal(forbidden.statusCode, 403, name)
  }

  const cookies = await login(server, 'ivan')
  const before = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  const cancelled = await server.inject({ ...request, cookies })
  assert.equal(cancelled.statusCode, 200)
  assert.deepEqual(cancelled.json(), { id: lecture.id })

  const missing = await server.inject({ ...request, cookies })
  assert.equal(missing.statusCode, 404)
  const after = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  assert.deepEqual(after.events, before.events.filter(item => item.id !== lecture.id))
})

test('cancellation rejects invalid and outdated snapshots while preserving a later edit', async t => {
  const { server, request, event, original, confirmed, anna, bookingUrl } = await publishStudyGroup(t)
  const cancel = { method: 'POST', url: `${request.url}/cancel`, cookies: request.cookies } as const
  const invalid = await server.inject({ ...cancel, payload: { original: { title: original.title } } })
  assert.equal(invalid.statusCode, 400)

  const changes = { ...original, title: 'Встреча перед экзаменом' }
  const edit = await server.inject({ ...request, payload: { original, changes } })
  assert.equal(edit.statusCode, 200)
  const stale = await server.inject({ ...cancel, payload: { original } })
  assert.equal(stale.statusCode, 409)

  const schedule = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  const detail = await read<BookingEditResponse>(server, bookingUrl, anna)
  assert.deepEqual(schedule.events.find(item => item.id === event.id), { ...event, ...changes })
  assert.deepEqual(detail.booking, { ...confirmed, ...changes })
})

test('competing cancellations release the slot once and keep the cancelled booking in the owner’s lists', async t => {
  const { server, request, event, original, confirmed, anna, bookingUrl } = await publishStudyGroup(t)
  const cancel = { method: 'POST', url: `${request.url}/cancel`, cookies: request.cookies, payload: { original } } as const
  const results = await Promise.all([server.inject(cancel), server.inject(cancel)])
  assert.deepEqual(results.map(result => result.statusCode).sort(), [200, 404])

  const schedule = await read<ScheduleResponse>(server, '/api/schedule' + weekQuery)
  assert.ok(!schedule.events.some(item => item.id === event.id))
  const expected = { id: confirmed.id, ...original, status: 'cancelled' }
  const detail = await read<BookingEditResponse>(server, bookingUrl, anna)
  const list = await read<MyBookingsResponse>(server, '/api/me/bookings', anna)
  const week = await read<ScheduleBooking[]>(server, '/api/me/bookings' + weekQuery, anna)
  assert.deepEqual(detail.booking, expected)
  assert.deepEqual(list.bookings.filter(item => item.id === confirmed.id), [expected])
  assert.deepEqual(week.filter(item => item.id === confirmed.id), [expected])

  const reused = await server.inject({
    ...request, url: `${route}/${lecture.id}`, payload: { original: fields(lecture), changes: original },
  })
  assert.equal(reused.statusCode, 200)
})
