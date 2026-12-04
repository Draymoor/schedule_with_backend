import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate, tomorrow } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { weekStart } from '../src/lib/calendar.ts'

import type { BookingEditResponse, MyBookingsResponse, OrganizerBooking, ScheduleBooking } from '../src/types/schedule.ts'

const id = 'study-group'
const route = '/api/organizer/bookings'
const original = {
  title: 'Подготовка к экзамену', date: demoDate, roomId: 'a102', startTime: '16:00', endTime: '17:30',
}
const request = { method: 'POST', url: `${route}/${id}/reject`, payload: { original } } as const
const weekQuery = `?weekStart=${weekStart(demoDate)}`

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

test('only an organizer can reject a booking', async t => {
  const server = startServer(t)
  const guest = await server.inject(request)
  assert.equal(guest.statusCode, 401)

  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const forbidden = await server.inject({ ...request, cookies })
    assert.equal(forbidden.statusCode, 403, name)
  }

  const cookies = await login(server, 'ivan')
  const missing = await server.inject({ ...request, cookies, url: `${route}/missing/reject` })
  assert.equal(missing.statusCode, 404)
})

test('rejection removes one pending request and keeps it in the owner’s list', async t => {
  const server = startServer(t)
  const anna = await login(server, 'anna')
  const ivan = await login(server, 'ivan')
  const before = await read<OrganizerBooking[]>(server, route + weekQuery, ivan)
  const count = await read<{ count: number }>(server, route + '/count', ivan)
  const schedule = await read(server, '/api/schedule' + weekQuery)

  const response = await server.inject({ ...request, cookies: ivan })
  assert.equal(response.statusCode, 200)
  const rejected = response.json<ScheduleBooking>()
  assert.equal(rejected.id, id)
  assert.equal(rejected.status, 'rejected')

  const repeated = await server.inject({ ...request, cookies: ivan })
  assert.equal(repeated.statusCode, 409)

  const owned = await read<MyBookingsResponse>(server, '/api/me/bookings', anna)
  assert.deepEqual(owned.bookings.find(booking => booking.id === id), { ...original, id, status: 'rejected' })
  const after = await read<OrganizerBooking[]>(server, route + weekQuery, ivan)
  assert.deepEqual(after, before.filter(booking => booking.id !== id))
  const remaining = await read<{ count: number }>(server, route + '/count', ivan)
  assert.equal(remaining.count, count.count - 1)
  const currentSchedule = await read(server, '/api/schedule' + weekQuery)
  assert.deepEqual(currentSchedule, schedule)
})

test('invalid and stale snapshots leave the booking pending', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const anna = await login(server, 'anna')
  for (const payload of [{}, { original: { title: original.title } }, { original: { ...original, endTime: '24:01' } }]) {
    const response = await server.inject({ ...request, cookies, payload })
    assert.equal(response.statusCode, 400, JSON.stringify(payload))
  }

  for (const change of [
    { title: 'Другой семинар' }, { date: tomorrow }, { roomId: 'a101' }, { startTime: '16:15' }, { endTime: '18:00' },
  ]) {
    const payload = { original: { ...original, ...change } }
    const response = await server.inject({ ...request, cookies, payload })
    assert.equal(response.statusCode, 409, JSON.stringify(change))
  }
  const detail = await read<BookingEditResponse>(server, `/api/me/bookings/${id}`, anna)
  assert.deepEqual(detail.booking, { ...original, id, status: 'pending' })
})

test('an already published booking and its event survive a stale rejection', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const anna = await login(server, 'anna')
  const item = publicationItem({ id, ...original })
  const published = await server.inject({
    method: 'POST', url: route + '/publish', cookies, payload: { requestId: 'publish-first', items: [item] },
  })
  assert.equal(published.statusCode, 200)

  const detailUrl = `/api/me/bookings/${id}`
  const before = await read<BookingEditResponse>(server, detailUrl, anna)
  const schedule = await read(server, '/api/schedule' + weekQuery)
  const response = await server.inject({ ...request, cookies })
  assert.equal(response.statusCode, 409)
  const after = await read<BookingEditResponse>(server, detailUrl, anna)
  assert.deepEqual(after, before)
  const currentSchedule = await read(server, '/api/schedule' + weekQuery)
  assert.deepEqual(currentSchedule, schedule)
})
