import assert from 'node:assert/strict'
import { test } from 'node:test'

import { demoDate, users } from './data.ts'
import { login, startServer } from './test-utils.ts'
import { shiftDate, weekStart } from '../src/lib/calendar.ts'

import type { BookingBatchResult, OrganizerBooking } from '../src/types/schedule.ts'

const route = '/api/organizer/bookings'
const monday = shiftDate(weekStart(demoDate), 14)
const weekUrl = `${route}?weekStart=${monday}`
const countUrl = `${route}/count`

test('only an organizer can read weekly requests and the pending count', async t => {
  const server = startServer(t)
  for (const url of [weekUrl, countUrl]) {
    const guest = await server.inject(url)
    assert.equal(guest.statusCode, 401, url)

    for (const name of ['anna', 'admin']) {
      const cookies = await login(server, name)
      const response = await server.inject({ url, cookies })
      assert.equal(response.statusCode, 403, `${name} ${url}`)
    }
  }
})

test('the count includes pending requests from all owners and weeks', async t => {
  for (const user of users) {
    const originalBookings = user.bookings
    t.after(() => { user.bookings = originalBookings })
    user.bookings = (['confirmed', 'rejected', 'cancelled'] as const).map(status => ({
      ...originalBookings[0]!, id: `${user.id}-${status}`, status,
    }))
  }

  const server = startServer(t)
  const anna = await login(server, 'anna')
  const ivan = await login(server, 'ivan')
  const empty = await server.inject({ url: countUrl, cookies: ivan })
  assert.equal(empty.statusCode, 200)
  assert.deepEqual(empty.json(), { count: 0 })

  for (const [cookies, date] of [[anna, shiftDate(demoDate, -7)], [ivan, shiftDate(demoDate, 7)]] as const) {
    const created = await server.inject({
      method: 'POST',
      url: '/api/me/bookings',
      cookies,
      payload: {
        requestId: date,
        title: 'Семинар',
        slots: [{ date, roomId: 'a101', startTime: '10:00', endTime: '11:00' }],
      },
    })
    assert.equal(created.statusCode, 201)
  }

  const count = await server.inject({ url: countUrl, cookies: ivan })
  assert.equal(count.statusCode, 200)
  assert.deepEqual(count.json(), { count: 2 })
})

test('a week requires a real Monday and can contain no requests', async t => {
  const server = startServer(t)
  const cookies = await login(server, 'ivan')
  for (const query of ['', '?weekStart=invalid', '?weekStart=2026-02-30', `?weekStart=${shiftDate(monday, 1)}`]) {
    const response = await server.inject({ url: route + query, cookies })
    assert.equal(response.statusCode, 400, route + query)
  }

  const empty = await server.inject({ url: weekUrl, cookies })
  assert.equal(empty.statusCode, 200)
  assert.deepEqual(empty.json(), [])
})

test('Ivan sees each pending slot with its applicant, Monday through Sunday', async t => {
  const ivan = users.find(user => user.login === 'ivan')!
  const originalBookings = ivan.bookings
  const ownBooking = { ...originalBookings[0]!, date: monday }
  const nextMonday = shiftDate(monday, 7)
  const following = { ...ownBooking, id: 'next-week', date: nextMonday }
  const reviewed = (['confirmed', 'rejected', 'cancelled'] as const).map(status => ({
    ...ownBooking, id: status, status,
  }))
  t.after(() => { ivan.bookings = originalBookings })
  ivan.bookings = [ownBooking, following, ...reviewed]

  const server = startServer(t)
  const annaCookies = await login(server, 'anna')
  const created = await server.inject({
    method: 'POST',
    url: '/api/me/bookings',
    cookies: annaCookies,
    payload: {
      requestId: 'two-slots',
      title: 'Семинар',
      slots: [
        { date: monday, roomId: 'a101', startTime: '10:00', endTime: '11:00' },
        { date: shiftDate(monday, 6), roomId: 'b201', startTime: '22:30', endTime: '24:00' },
      ],
    },
  })
  assert.equal(created.statusCode, 201)
  const { bookings } = created.json<BookingBatchResult>()
  assert.equal(new Set(bookings.map(booking => booking.id)).size, 2)

  const cookies = await login(server, 'ivan')
  const week = await server.inject({ url: weekUrl, cookies })
  assert.equal(week.statusCode, 200)
  const requests = week.json<OrganizerBooking[]>()
  const expected = [
    ...bookings.map(booking => ({ ...booking, applicantName: 'Анна Смирнова' })),
    { ...ownBooking, applicantName: ivan.name },
  ]
  assert.equal(requests.length, expected.length)
  for (const booking of expected) {
    assert.deepEqual(requests.find(item => item.id === booking.id), booking)
  }

  const next = await server.inject({ url: `${route}?weekStart=${nextMonday}`, cookies })
  assert.equal(next.statusCode, 200)
  assert.deepEqual(next.json(), [{ ...following, applicantName: ivan.name }])
})
