import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate } from './data.ts'
import { login, publicationItem, startServer } from './test-utils.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingEditInput, BookingEditResponse, BookingSlot, OrganizerBooking, ScheduleBooking } from '../src/types/schedule.ts'

const id = 'study-group'
const route = '/api/organizer/bookings'
const ownerUrl = `/api/me/bookings/${id}`
const original: BookingEditInput = {
  title: 'Подготовка к экзамену', date: demoDate, roomId: 'a102', startTime: '16:00', endTime: '17:30',
}
const placement: BookingSlot = {
  date: shiftDate(weekStart(demoDate), 7), roomId: 'b201', startTime: '22:30', endTime: '24:00',
}
const request = { method: 'PATCH', url: `${route}/${id}/placement`, payload: { original, placement } } as const

async function read<T> (server: ReturnType<typeof startServer>, url: string, cookies?: Awaited<ReturnType<typeof login>>) {
  const response = await server.inject({ url, cookies })
  assert.equal(response.statusCode, 200, url)
  return response.json<T>()
}

test('only an organizer can move a pending booking', async t => {
  const server = startServer(t)
  const guest = await server.inject(request)
  assert.equal(guest.statusCode, 401)
  for (const name of ['anna', 'admin']) {
    const cookies = await login(server, name)
    const forbidden = await server.inject({ ...request, cookies })
    assert.equal(forbidden.statusCode, 403, name)
  }

  const cookies = await login(server, 'ivan')
  const missing = await server.inject({ ...request, cookies, url: `${route}/missing/placement` })
  assert.equal(missing.statusCode, 404)

  const item = publicationItem({ id, ...original })
  const published = await server.inject({
    method: 'POST', url: `${route}/publish`, cookies, payload: { requestId: 'accept', items: [item] },
  })
  assert.equal(published.statusCode, 200)
  const reviewed = await server.inject({ ...request, cookies })
  assert.equal(reviewed.statusCode, 409)
})

test('moving a booking across weeks updates both private lists and preserves the public schedule and count', async t => {
  const server = startServer(t)
  const anna = await login(server, 'anna')
  const ivan = await login(server, 'ivan')
  const weeks = [weekStart(original.date), weekStart(placement.date)]
  function readSharedState () {
    return Promise.all([
      read(server, `${route}/count`, ivan),
      ...weeks.map(week => read(server, `/api/schedule?weekStart=${week}`)),
    ])
  }
  const before = await readSharedState()
  const moved = { id, title: original.title, ...placement, status: 'pending' }
  const incoming = { ...moved, applicantName: 'Анна Смирнова' }
  const response = await server.inject({
    ...request, cookies: ivan, payload: { original, placement: { ...placement, title: 'Новое название' } },
  })
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), incoming)

  const repeated = await server.inject({ ...request, cookies: ivan })
  assert.equal(repeated.statusCode, 409)
  for (const week of weeks) {
    const query = `?weekStart=${week}`
    const owned = await read<ScheduleBooking[]>(server, '/api/me/bookings' + query, anna)
    const pending = await read<OrganizerBooking[]>(server, route + query, ivan)
    assert.deepEqual(owned.filter(item => item.id === id), week === placement.date ? [moved] : [])
    assert.deepEqual(pending.filter(item => item.id === id), week === placement.date ? [incoming] : [])
  }
  const after = await readSharedState()
  assert.deepEqual(after, before)
})

test('invalid input and stale snapshots leave the owner’s booking intact', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const anna = await login(server, 'anna')
  const before = await read<BookingEditResponse>(server, ownerUrl, anna)
  for (const payload of [
    { original }, { placement }, { original: { ...original, title: '' }, placement },
    ...[{ roomId: 'unknown' }, { date: '2027-02-29' }, { startTime: '23:50' }, { endTime: '24:01' }]
      .map(change => ({ original, placement: { ...placement, ...change } })),
  ]) {
    const response = await server.inject({ ...request, cookies, payload })
    assert.equal(response.statusCode, 400, JSON.stringify(payload))
  }
  for (const change of [
    { title: 'Встреча' }, { date: placement.date }, { roomId: 'a101' }, { startTime: '16:30' }, { endTime: '17:45' },
  ]) {
    const response = await server.inject({ ...request, cookies, payload: { original: { ...original, ...change }, placement } })
    assert.equal(response.statusCode, 409, JSON.stringify(change))
  }

  const unchanged = await read<BookingEditResponse>(server, ownerUrl, anna)
  assert.deepEqual(unchanged, before)

  const renamed = { ...original, title: 'Другое название' }
  const updated = await server.inject({ method: 'PATCH', url: ownerUrl, cookies: anna, payload: renamed })
  assert.equal(updated.statusCode, 200)
  const stale = await server.inject({ ...request, cookies })
  assert.equal(stale.statusCode, 409)
  const after = await read<BookingEditResponse>(server, ownerUrl, anna)
  assert.deepEqual(after.booking, { ...before.booking, ...renamed })
})

test('two competing placements preserve the winning interval', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const anna = await login(server, 'anna')
  const options = [placement, { ...placement, roomId: 'b202' }]
  const results = await Promise.all(options.map(slot =>
    server.inject({ ...request, cookies, payload: { original, placement: slot } })
  ))
  assert.deepEqual(results.map(result => result.statusCode).sort(), [200, 409])
  const winner = results.findIndex(result => result.statusCode === 200)
  const detail = await read<BookingEditResponse>(server, ownerUrl, anna)
  assert.deepEqual(detail.booking, { id, title: original.title, ...options[winner], status: 'pending' })
})

test('moving onto a public event keeps the request pending and blocks publication', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  const overlap = { date: demoDate, roomId: 'a101', startTime: '09:30', endTime: '10:00' }
  const saved = await server.inject({ ...request, cookies, payload: { original, placement: overlap } })
  assert.equal(saved.statusCode, 200)
  const item = { id, title: original.title, ...overlap }
  assert.deepEqual(saved.json(), { ...item, status: 'pending', applicantName: 'Анна Смирнова' })
  const published = await server.inject({
    method: 'POST', url: `${route}/publish`, cookies, payload: { requestId: 'overlap', items: [publicationItem(item)] },
  })
  assert.equal(published.statusCode, 409)
})
