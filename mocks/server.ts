import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import Fastify, { type FastifyReply, type FastifyRequest, type FastifyServerOptions } from 'fastify'
import cookie from '@fastify/cookie'

import { events, rooms, users as demoUsers, type MockUser } from './data.ts'
import { bookingEditSchema } from '../src/lib/booking-form.ts'
import { localDate, weekStart } from '../src/lib/calendar.ts'

import type {
  BookingBatchInput, BookingBatchResult, BookingEditInput, BookingEditResponse,
  MyBookingsResponse, OrganizerBooking, ScheduleBooking, ScheduleResponse,
} from '../src/types/schedule.ts'
import type { LoginCredentials, SessionResponse } from '../src/types/session.ts'

const sessionCookie = 'schedule_session'
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax' } as const

interface WeekQuery {
  weekStart: string
}

function weekQueryRoute (required: string[]) {
  return {
    schema: {
      querystring: {
        type: 'object',
        required,
        propertyNames: { const: 'weekStart' },
        properties: {
          weekStart: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' },
        },
      },
    },
    async preHandler (request: FastifyRequest<{ Querystring: Partial<WeekQuery> }>, reply: FastifyReply) {
      const { weekStart } = request.query
      if (weekStart !== undefined && localDate(weekStart).weekday !== 1) {
        return reply.code(400).send({ message: 'Укажите дату понедельника в формате YYYY-MM-DD' })
      }
    },
  }
}

const bookingSchema = bookingEditSchema.refine(data => rooms.some(room => room.id === data.roomId), {
  message: 'Аудитория не найдена',
  path: ['roomId'],
})

function sessionResponse (user: MockUser | undefined): SessionResponse {
  return { user: user ? { id: user.id, login: user.login, name: user.name, role: user.role } : null }
}

export function createMockServer (options: FastifyServerOptions = {}) {
  const server = Fastify(options)
  const sessions = new Map<string, string>()
  const users = structuredClone(demoUsers).map(user => ({
    ...user,
    submissions: new Map<string, { input: BookingBatchInput; result: BookingBatchResult }>(),
  }))

  server.register(cookie)
  server.addHook('onRequest', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
  })

  function currentUser (request: FastifyRequest) {
    const userId = sessions.get(request.cookies[sessionCookie] ?? '')
    return users.find(user => user.id === userId)
  }

  async function requireOrganizer (request: FastifyRequest, reply: FastifyReply) {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ message: 'Для просмотра входящих заявок нужно войти' })
    if (user.role !== 'organizer') return reply.code(403).send({ message: 'Входящие заявки доступны только организатору' })
  }

  function findOwnBooking (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const user = currentUser(request)
    if (!user) {
      reply.code(401).send({ message: 'Для доступа к заявке нужно войти' })
      return
    }

    const booking = user.bookings.find(booking => booking.id === request.params.id)
    if (!booking) reply.code(404).send({ message: 'Заявка не найдена' })
    return booking
  }

  server.get<{ Reply: SessionResponse }>('/api/session', async request =>
    sessionResponse(currentUser(request))
  )

  server.post<{
    Body: LoginCredentials
    Reply: { 200: SessionResponse; 401: { message: string } }
  }>('/api/login', {
    schema: {
      body: {
        type: 'object',
        required: ['login', 'password'],
        properties: {
          login: { type: 'string', minLength: 1 },
          password: { type: 'string', minLength: 1 },
        },
      },
    },
  }, async (request, reply) => {
    const { login, password } = request.body
    const user = users.find(user => user.login === login && user.password === password)
    if (!user) return reply.code(401).send({ message: 'Неверный логин или пароль' })

    sessions.delete(request.cookies[sessionCookie] ?? '')
    const sessionId = randomUUID()
    sessions.set(sessionId, user.id)
    reply.setCookie(sessionCookie, sessionId, cookieOptions)
    return sessionResponse(user)
  })

  server.post<{ Reply: SessionResponse }>('/api/logout', async (request, reply) => {
    sessions.delete(request.cookies[sessionCookie] ?? '')
    reply.clearCookie(sessionCookie, cookieOptions)
    return { user: null }
  })

  server.get<{
    Querystring: WeekQuery
    Reply: ScheduleResponse
  }>('/api/schedule', weekQueryRoute(['weekStart']), async request => ({
    rooms,
    events: events.filter(event => weekStart(event.date) === request.query.weekStart),
  }))

  server.get<{
    Querystring: WeekQuery
    Reply: { 200: OrganizerBooking[] } & Record<400 | 401 | 403, { message: string }>
  }>('/api/organizer/bookings', {
    ...weekQueryRoute(['weekStart']),
    onRequest: requireOrganizer,
  }, async request => {
    const incoming: OrganizerBooking[] = []
    for (const applicant of users) {
      for (const booking of applicant.bookings) {
        const { status, date } = booking
        if (status !== 'pending' || weekStart(date) !== request.query.weekStart) continue

        incoming.push({ ...booking, status, applicantName: applicant.name })
      }
    }

    return incoming
  })

  server.get<{
    Reply: { 200: { count: number } } & Record<401 | 403, { message: string }>
  }>('/api/organizer/bookings/count', { onRequest: requireOrganizer }, async () => {
    let count = 0
    for (const { bookings } of users) {
      count += bookings.filter(booking => booking.status === 'pending').length
    }

    return { count }
  })

  server.get<{
    Querystring: Partial<WeekQuery>
    Reply: { 200: ScheduleBooking[] | MyBookingsResponse; 401: { message: string } }
  }>('/api/me/bookings', weekQueryRoute([]), async (request, reply) => {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ message: 'Для просмотра бронирований нужно войти' })

    if (request.query.weekStart === undefined) return { bookings: user.bookings, rooms }
    return user.bookings.filter(booking => weekStart(booking.date) === request.query.weekStart)
  })

  server.post<{
    Body: BookingBatchInput
    Reply: { 201: BookingBatchResult } & Record<400 | 401 | 409, { message: string }>
  }>('/api/me/bookings', async (request, reply) => {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ message: 'Для подачи заявки нужно войти' })

    const { requestId, title, slots } = request.body ?? {}
    if (typeof requestId !== 'string' || !requestId.trim()) {
      return reply.code(400).send({ message: 'Укажите идентификатор запроса' })
    }

    const previous = user.submissions.get(requestId)
    if (previous) {
      if (isDeepStrictEqual(previous.input, request.body)) return reply.code(201).send(previous.result)
      return reply.code(409).send({ message: 'Этот идентификатор уже использован для другой заявки' })
    }

    if (!Array.isArray(slots) || !slots.length) {
      return reply.code(400).send({ message: 'Укажите хотя бы один интервал' })
    }

    const bookings: ScheduleBooking[] = []
    const conflicts: BookingBatchResult['conflicts'] = []
    for (const slot of slots) {
      const result = bookingSchema.safeParse({ ...slot, title })
      if (!result.success) return reply.code(400).send({ message: result.error.issues[0]!.message })

      const booking: ScheduleBooking = { ...result.data, id: randomUUID(), status: 'pending' }
      bookings.push(booking)
      const overlapping = events.filter(event =>
        event.roomId === booking.roomId && event.date === booking.date &&
        event.startTime < booking.endTime && booking.startTime < event.endTime
      )
      if (overlapping.length) conflicts.push({ bookingId: booking.id, events: overlapping })
    }

    const result = { bookings, conflicts }
    user.bookings.push(...bookings)
    user.submissions.set(requestId, { input: request.body, result: structuredClone(result) })
    return reply.code(201).send(result)
  })

  server.get<{
    Params: { id: string }
    Reply: { 200: BookingEditResponse } & Record<401 | 404, { message: string }>
  }>('/api/me/bookings/:id', async (request, reply) => {
    const booking = findOwnBooking(request, reply)
    if (!booking) return reply
    return { booking, rooms }
  })

  server.patch<{
    Params: { id: string }
    Body: BookingEditInput
    Reply: { 200: ScheduleBooking } & Record<400 | 401 | 404 | 409, { message: string }>
  }>('/api/me/bookings/:id', async (request, reply) => {
    const booking = findOwnBooking(request, reply)
    if (!booking) return reply
    if (booking.status !== 'pending') {
      return reply.code(409).send({ message: 'Изменить можно только заявку на согласовании' })
    }

    const result = bookingSchema.safeParse(request.body)
    if (!result.success) return reply.code(400).send({ message: result.error.issues[0]!.message })

    return Object.assign(booking, result.data)
  })

  return server
}

if (import.meta.main) {
  const server = createMockServer({ logger: true })
  try {
    await server.listen({ host: '127.0.0.1', port: 3001 })
  } catch (error) {
    server.log.error(error)
    process.exitCode = 1
  }
}
