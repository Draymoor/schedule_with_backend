import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { createMockServer } from './server.ts'
import { demoDate, tomorrow } from './data.ts'
import { weekStart } from '../src/lib/calendar.ts'

import type { ScheduleBooking } from '../src/types/schedule.ts'

const server = createMockServer()
const demoWeek = weekStart(demoDate)
const bookingsUrl = `/api/me/bookings?weekStart=${demoWeek}`
after(() => server.close())

async function login (name: string, cookies?: Record<string, string>) {
  const response = await server.inject({
    method: 'POST',
    url: '/api/login',
    payload: { login: name, password: `${name}123` },
    cookies,
  })
  assert.equal(response.statusCode, 200)
  const cookie = response.cookies.find(cookie => cookie.name === 'schedule_session')!
  return { response, cookies: { schedule_session: cookie.value } }
}

test('login sets an opaque session cookie and returns only the public user profile', async () => {
  const { response, cookies } = await login('anna')
  assert.deepEqual(response.json(), { user: { id: 'anna', login: 'anna', name: 'Анна Смирнова', role: 'user' } })
  assert.notEqual(cookies.schedule_session, 'anna')
  const setCookie = String(response.headers['set-cookie'])
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=Lax/i)
  assert.match(setCookie, /Path=\//i)
  assert.doesNotMatch(setCookie, /Expires=|Max-Age=/i)

  const session = await server.inject({ url: '/api/session', cookies })
  assert.deepEqual(session.json(), response.json())
  assert.equal(session.headers['cache-control'], 'no-store')
})

test('wrong login or password does not create a session or replace an existing one', async () => {
  const { cookies } = await login('anna')
  for (const credentials of [
    { login: 'anna', password: 'wrong' },
    { login: 'unknown', password: 'anna123' },
  ]) {
    const response = await server.inject({ method: 'POST', url: '/api/login', payload: credentials, cookies })
    assert.equal(response.statusCode, 401)
    assert.equal(response.headers['set-cookie'], undefined)
  }
  assert.equal((await server.inject({ url: '/api/session', cookies })).json().user.id, 'anna')
})

test('login requires both non-empty credentials', async () => {
  for (const payload of [{}, { login: 'anna' }, { password: 'anna123' }, { login: '', password: 'anna123' }, { login: 'anna', password: '' }]) {
    const response = await server.inject({ method: 'POST', url: '/api/login', payload })
    assert.equal(response.statusCode, 400)
    assert.equal(response.headers['set-cookie'], undefined)
  }
})

test('separate sessions receive only their user’s bookings', async () => {
  const anna = await login('anna')
  const ivan = await login('ivan')
  const admin = await login('admin')
  const annaBookings = weekStart(tomorrow) === demoWeek ? ['study-group', 'late-project'] : ['study-group']
  for (const [session, expected, role] of [
    [anna, annaBookings, 'user'],
    [ivan, ['presentation'], 'organizer'],
    [admin, ['equipment-check'], 'admin'],
  ] as const) {
    assert.equal(session.response.json().user.role, role)
    const profile = await server.inject({ url: '/api/session', cookies: session.cookies })
    assert.equal(profile.json().user.role, role)
    const response = await server.inject({ url: bookingsUrl, cookies: session.cookies })
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json<ScheduleBooking[]>().map(booking => booking.id), expected)
    assert.equal(response.headers['cache-control'], 'no-store')
  }
})

test('missing, unknown and user-id cookies are treated as guests', async () => {
  const cases: Record<string, string>[] = [{}, { schedule_session: 'invalid' }, { schedule_session: 'anna' }]
  for (const cookies of cases) {
    assert.deepEqual((await server.inject({ url: '/api/session', cookies })).json(), { user: null })
    const response = await server.inject({ url: bookingsUrl, cookies })
    assert.equal(response.statusCode, 401)
  }
})

test('logout clears the cookie and revokes the session on the server', async () => {
  const { cookies } = await login('anna')
  const response = await server.inject({ method: 'POST', url: '/api/logout', cookies })
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { user: null })
  assert.match(String(response.headers['set-cookie']), /schedule_session=;/)
  assert.deepEqual((await server.inject({ url: '/api/session', cookies })).json(), { user: null })
  const bookings = await server.inject({ url: bookingsUrl, cookies })
  assert.equal(bookings.statusCode, 401)
  assert.equal((await server.inject({ method: 'POST', url: '/api/logout' })).statusCode, 200)
})

test('logging into another account rotates the session without affecting other browsers', async () => {
  const first = await login('anna')
  const otherBrowser = await login('anna')
  const second = await login('ivan', first.cookies)
  assert.notEqual(second.cookies.schedule_session, first.cookies.schedule_session)
  assert.deepEqual((await server.inject({ url: '/api/session', cookies: first.cookies })).json(), { user: null })
  assert.equal((await server.inject({ url: '/api/session', cookies: second.cookies })).json().user.id, 'ivan')
  assert.equal((await server.inject({ url: '/api/session', cookies: otherBrowser.cookies })).json().user.id, 'anna')
})

test('a new mock server does not accept sessions from the previous instance', async () => {
  const { cookies } = await login('anna')
  const restarted = createMockServer()
  try {
    assert.deepEqual((await restarted.inject({ url: '/api/session', cookies })).json(), { user: null })
  } finally {
    await restarted.close()
  }
})
