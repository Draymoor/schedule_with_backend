import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate, users } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { weekStart } from '../src/lib/calendar.ts'

import type { BookingEditResponse, MyBookingsResponse, OrganizerBooking } from '../src/types/schedule.ts'

const owner = users.find(user => user.login === 'anna')!
const booking = owner.bookings.find(item => item.id === 'study-group')!
const { original } = publicationItem(booking)
const detailUrl = `/api/me/bookings/${booking.id}`
const withdraw = { method: 'POST', url: detailUrl + '/withdraw', payload: { original } } as const
const incoming = '/api/organizer/bookings'
const weekQuery = `?weekStart=${weekStart(demoDate)}`

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

test('only the owner can withdraw a booking', async t => {
  const server = startServer(t)
  const guest = await server.inject(withdraw)
  assert.equal(guest.statusCode, 401)

  const organizer = await login(server, 'ivan')
  const foreign = await server.inject({ ...withdraw, cookies: organizer })
  const missing = await server.inject({ ...withdraw, cookies: organizer, url: '/api/me/bookings/missing/withdraw' })
  assert.equal(foreign.statusCode, 404)
  assert.equal(missing.statusCode, 404)
  assert.deepEqual(foreign.json(), missing.json())

  const anna = await login(server)
  const detail = await read<BookingEditResponse>(server, detailUrl, anna)
  assert.deepEqual(detail.booking, booking)
})

test('withdrawal removes one pending booking from review and keeps it in the owner’s history', async t => {
  const server = startServer(t)
  const anna = await login(server)
  const organizer = await login(server, 'ivan')
  const before = await read<OrganizerBooking[]>(server, incoming + weekQuery, organizer)
  const count = await read<{ count: number }>(server, incoming + '/count', organizer)

  const cancelled = { ...booking, status: 'cancelled' }
  const result = await server.inject({ ...withdraw, cookies: anna })
  assert.equal(result.statusCode, 200)
  assert.deepEqual(result.json(), cancelled)
  const repeated = await server.inject({ ...withdraw, cookies: anna })
  assert.equal(repeated.statusCode, 409)

  const history = await read<MyBookingsResponse>(server, '/api/me/bookings', anna)
  assert.deepEqual(history.bookings.find(item => item.id === booking.id), cancelled)
  const remaining = await read<OrganizerBooking[]>(server, incoming + weekQuery, organizer)
  assert.deepEqual(remaining, before.filter(item => item.id !== booking.id))
  const after = await read<{ count: number }>(server, incoming + '/count', organizer)
  assert.equal(after.count, count.count - 1)
})

test('invalid and outdated withdrawal snapshots leave the booking pending', async t => {
  const server = startServer(t)
  const cookies = await login(server)
  const invalid = await server.inject({ ...withdraw, cookies, payload: {} })
  assert.equal(invalid.statusCode, 400)

  const stale = await server.inject({ ...withdraw, cookies, payload: { original: { ...original, roomId: 'b201' } } })
  assert.equal(stale.statusCode, 409)
  const detail = await read<BookingEditResponse>(server, detailUrl, cookies)
  assert.deepEqual(detail.booking, booking)
})

for (const status of ['confirmed', 'rejected']) {
  test(`withdrawal preserves a booking already ${status} by the organizer`, async t => {
    const server = startServer(t)
    const anna = await login(server)
    const cookies = await login(server, 'ivan')
    const decision = status === 'confirmed'
      ? { url: incoming + '/publish', payload: { requestId: 'publish-first', items: [publicationItem(booking)] } }
      : { url: `${incoming}/${booking.id}/reject`, payload: { original } }
    const reviewed = await server.inject({ method: 'POST', ...decision, cookies })
    assert.equal(reviewed.statusCode, 200)

    const before = await read<BookingEditResponse>(server, detailUrl, anna)
    assert.equal(before.booking.status, status)
    const schedule = await read(server, '/api/schedule' + weekQuery)
    const result = await server.inject({ ...withdraw, cookies: anna })
    assert.equal(result.statusCode, 409)

    const after = await read<BookingEditResponse>(server, detailUrl, anna)
    assert.deepEqual(after, before)
    const currentSchedule = await read(server, '/api/schedule' + weekQuery)
    assert.deepEqual(currentSchedule, schedule)
  })
}
