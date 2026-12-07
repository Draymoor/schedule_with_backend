import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import Fastify, { type FastifyReply, type FastifyRequest, type FastifyServerOptions } from 'fastify'
import cookie from '@fastify/cookie'
import { z } from 'zod'

import { events as demoEvents, rooms, users as demoUsers, type MockUser } from './data.ts'
import { bookingEditSchema, bookingSlotSchema, slotsOverlap } from '../src/lib/booking-form.ts'
import { localDate, weekStart } from '../src/lib/calendar.ts'

import type {
  BookingBatchInput, BookingBatchResult, BookingEditInput, BookingEditResponse,
  BookingPlacementInput, BookingPublicationResult, BookingSlot, EventCreateInput, EventEditInput, EventMoveResult,
  MyBookingsResponse, OrganizerBooking, PlacementBatchInput, ScheduleBooking, ScheduleEvent, ScheduleResponse,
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

const roomId = bookingSlotSchema.shape.roomId.refine(id => rooms.some(room => room.id === id), 'Аудитория не найдена')
const bookingSchema = bookingEditSchema.safeExtend({ roomId })
const requestIdSchema = z.string().trim().min(1, 'Укажите идентификатор запроса')
const eventCreateSchema = bookingSchema.safeExtend({
  requestId: requestIdSchema,
  responsibleId: z.string().trim().min(1, 'Укажите ответственного').optional(),
})
const eventEditSchema = z.object({ original: bookingSchema, changes: bookingSchema })
const placementSchema = z.object({
  original: bookingSchema,
  placement: bookingSlotSchema.safeExtend({ roomId }),
})

function placementBatchSchema (missingId: string, emptyBatch: string) {
  return z.object({
    requestId: requestIdSchema,
    items: z.array(placementSchema.extend({ id: z.string().trim().min(1, missingId) })).min(1, emptyBatch),
  })
}

const publicationSchema = placementBatchSchema('Укажите идентификатор заявки', 'Укажите хотя бы одну заявку')
const eventMoveSchema = placementBatchSchema('Укажите идентификатор мероприятия', 'Укажите хотя бы одно мероприятие')
const editableFields = bookingSchema.keyof().options

function fieldsChanged (current: BookingEditInput, original: BookingEditInput) {
  return editableFields.some(key => current[key] !== original[key])
}

function sessionResponse (user: MockUser | undefined): SessionResponse {
  return { user: user ? { id: user.id, login: user.login, name: user.name, role: user.role } : null }
}

export function createMockServer (options: FastifyServerOptions = {}) {
  const server = Fastify(options)
  const sessions = new Map<string, string>()
  const events = structuredClone(demoEvents)
  const originalEventsByBooking = new Map<string, BookingEditInput>()
  const users = structuredClone(demoUsers).map(user => ({
    ...user,
    submissions: new Map<string, { input: BookingBatchInput; result: BookingBatchResult }>(),
    publications: new Map<string, { input: PlacementBatchInput; result: BookingPublicationResult }>(),
    eventCreations: new Map<string, { input: EventCreateInput; result: ScheduleEvent }>(),
    eventMoves: new Map<string, PlacementBatchInput>(),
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
    if (!user) return reply.code(401).send({ message: 'Для доступа нужно войти' })
    if (user.role !== 'organizer') return reply.code(403).send({ message: 'Действие доступно только организатору' })
  }

  function findBooking (id: string) {
    for (const applicant of users) {
      const booking = applicant.bookings.find(item => item.id === id)
      if (booking) return { booking, applicantName: applicant.name }
    }
  }

  function findEventBooking (event: ScheduleEvent) {
    const owner = users.find(user => user.id === event.ownerId)
    return owner?.bookings.find(item => item.eventId === event.id && item.status === 'confirmed')
  }

  function updateEvent (event: ScheduleEvent, changes: BookingSlot & { title?: string }) {
    const booking = findEventBooking(event)
    if (booking) Object.assign(booking, changes)
    return Object.assign(event, changes)
  }

  function cancelEventBooking (event: ScheduleEvent) {
    const booking = findEventBooking(event)
    if (!booking) return

    booking.status = 'cancelled'
    delete booking.eventId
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

  server.post<{
    Body: EventCreateInput
    Reply: { 201: ScheduleEvent } & Record<400 | 401 | 403 | 409, { message: string }>
  }>('/api/organizer/events', { onRequest: requireOrganizer }, async (request, reply) => {
    const organizer = currentUser(request)
    if (!organizer) return reply.code(401).send({ message: 'Для создания мероприятия нужно войти' })

    const input = eventCreateSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: input.error.issues[0]!.message })

    const { requestId, responsibleId = organizer.id, ...fields } = input.data
    const previous = organizer.eventCreations.get(requestId)
    if (previous) {
      if (isDeepStrictEqual(previous.input, input.data)) return reply.code(201).send(previous.result)
      return reply.code(409).send({ message: 'Этот идентификатор уже использован для другого запроса' })
    }

    const responsible = users.find(user => user.id === responsibleId)
    if (!responsible) return reply.code(400).send({ message: 'Ответственный не найден' })
    if (events.some(event => slotsOverlap(event, fields))) {
      return reply.code(409).send({ message: 'Время пересекается с другим мероприятием в этой аудитории' })
    }

    const event = { ...fields, id: randomUUID(), ownerId: responsible.id, responsible: responsible.name }
    events.push(event)
    organizer.eventCreations.set(requestId, { input: input.data, result: { ...event } })
    return reply.code(201).send(event)
  })

  server.patch<{
    Params: { id: string }
    Body: EventEditInput
    Reply: { 200: ScheduleEvent } & Record<400 | 401 | 403 | 404 | 409, { message: string }>
  }>('/api/organizer/events/:id', { onRequest: requireOrganizer }, async (request, reply) => {
    const event = events.find(item => item.id === request.params.id)
    if (!event) return reply.code(404).send({ message: 'Мероприятие не найдено' })

    const input = eventEditSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: input.error.issues[0]!.message })

    const { original, changes } = input.data
    if (fieldsChanged(event, original)) {
      return reply.code(409).send({ message: 'Мероприятие изменилось. Обновите расписание.' })
    }

    if (events.some(other => other.id !== event.id && slotsOverlap(other, changes))) {
      return reply.code(409).send({ message: 'Время пересекается с другим мероприятием в этой аудитории' })
    }

    return updateEvent(event, changes)
  })

  server.post<{
    Body: PlacementBatchInput
    Reply: { 200: EventMoveResult } & Record<400 | 401 | 403 | 404 | 409, { message: string }>
  }>('/api/organizer/events/move', { onRequest: requireOrganizer }, async (request, reply) => {
    const validation = eventMoveSchema.safeParse(request.body)
    if (!validation.success) return reply.code(400).send({ message: validation.error.issues[0]!.message })

    const { requestId, items } = validation.data
    const organizer = currentUser(request)
    if (!organizer) return reply.code(401).send({ message: 'Для переноса мероприятий нужно войти' })

    const previous = organizer.eventMoves.get(requestId)
    if (previous) {
      if (isDeepStrictEqual(previous, validation.data)) return { movedCount: previous.items.length }
      return reply.code(409).send({ message: 'Этот идентификатор уже использован для другого переноса' })
    }

    const movingIds = new Set(items.map(item => item.id))
    if (movingIds.size !== items.length) return reply.code(400).send({ message: 'Мероприятие указано несколько раз' })

    const occupied = events.filter(event => !movingIds.has(event.id))
    const moves: { event: ScheduleEvent; placement: BookingSlot }[] = []
    for (const { id, original, placement } of items) {
      const event = events.find(event => event.id === id)
      if (!event) return reply.code(404).send({ message: `Мероприятие «${original.title}» не найдено` })
      if (fieldsChanged(event, original)) {
        return reply.code(409).send({ message: `Мероприятие «${original.title}» изменилось. Обновите расписание.` })
      }

      const conflict = occupied.find(other => slotsOverlap(other, placement))
      if (conflict) {
        return reply.code(409).send({ message: `Новое время «${event.title}» пересекается с мероприятием «${conflict.title}»` })
      }

      occupied.push({ ...event, ...placement })
      moves.push({ event, placement })
    }

    for (const { event, placement } of moves) updateEvent(event, placement)
    organizer.eventMoves.set(requestId, validation.data)
    return { movedCount: moves.length }
  })

  server.post<{
    Params: { id: string }
    Body: { original: BookingEditInput }
    Reply: { 200: { id: string } } & Record<400 | 401 | 403 | 404 | 409, { message: string }>
  }>('/api/organizer/events/:id/cancel', { onRequest: requireOrganizer }, async (request, reply) => {
    const index = events.findIndex(item => item.id === request.params.id)
    const event = events[index]
    if (!event) return reply.code(404).send({ message: 'Мероприятие не найдено' })

    const original = bookingSchema.safeParse(request.body?.original)
    if (!original.success) return reply.code(400).send({ message: original.error.issues[0]!.message })
    if (fieldsChanged(event, original.data)) {
      return reply.code(409).send({ message: 'Мероприятие изменилось. Обновите расписание.' })
    }

    cancelEventBooking(event)
    events.splice(index, 1)
    return { id: event.id }
  })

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

  server.patch<{
    Params: { id: string }
    Body: BookingPlacementInput
    Reply: { 200: OrganizerBooking } & Record<400 | 401 | 403 | 404 | 409, { message: string }>
  }>('/api/organizer/bookings/:id/placement', { onRequest: requireOrganizer }, async (request, reply) => {
    const found = findBooking(request.params.id)
    if (!found) return reply.code(404).send({ message: 'Заявка не найдена' })

    const { booking, applicantName } = found
    if (booking.status !== 'pending') {
      return reply.code(409).send({ message: 'Перенести можно только заявку на согласовании' })
    }

    const input = placementSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: input.error.issues[0]!.message })

    const { original, placement } = input.data
    if (fieldsChanged(booking, original)) {
      return reply.code(409).send({ message: 'Заявка изменилась. Обновите список заявок.' })
    }

    Object.assign(booking, placement)
    return { ...booking, status: 'pending', applicantName }
  })

  server.post<{
    Params: { id: string }
    Body: { original: BookingEditInput }
    Reply: { 200: ScheduleBooking } & Record<400 | 401 | 403 | 404 | 409, { message: string }>
  }>('/api/organizer/bookings/:id/reject', { onRequest: requireOrganizer }, async (request, reply) => {
    const found = findBooking(request.params.id)
    if (!found) return reply.code(404).send({ message: 'Заявка не найдена' })

    const { booking } = found
    if (booking.status !== 'pending') {
      return reply.code(409).send({ message: 'Отклонить можно только заявку на согласовании' })
    }

    const original = bookingSchema.safeParse(request.body?.original)
    if (!original.success) return reply.code(400).send({ message: original.error.issues[0]!.message })
    if (fieldsChanged(booking, original.data)) {
      return reply.code(409).send({ message: 'Заявка изменилась. Обновите список заявок.' })
    }

    booking.status = 'rejected'
    originalEventsByBooking.delete(booking.id)
    return booking
  })

  server.post<{
    Body: PlacementBatchInput
    Reply: { 200: BookingPublicationResult } & Record<400 | 401 | 403 | 409, { message: string }>
  }>('/api/organizer/bookings/publish', { onRequest: requireOrganizer }, async (request, reply) => {
    const validation = publicationSchema.safeParse(request.body)
    if (!validation.success) return reply.code(400).send({ message: validation.error.issues[0]!.message })

    const input = validation.data
    const { requestId, items } = input
    const organizer = currentUser(request)
    if (!organizer) return reply.code(401).send({ message: 'Для публикации заявок нужно войти' })
    const previous = organizer.publications.get(requestId)
    if (previous) {
      if (isDeepStrictEqual(previous.input, input)) return previous.result
      return reply.code(409).send({ message: 'Этот идентификатор уже использован для другой публикации' })
    }

    const requested = new Map(items.map(item => [item.id, item]))
    if (requested.size !== items.length) return reply.code(400).send({ message: 'Заявка указана несколько раз' })

    const date = items[0]!.placement.date
    if (items.some(item => item.placement.date !== date)) {
      return reply.code(400).send({ message: 'Выберите заявки на один день' })
    }

    const replacedIds = new Set<string>()
    const selected: { booking: ScheduleBooking; placement: BookingSlot; event: ScheduleEvent; source?: ScheduleEvent }[] = []
    for (const owner of users) {
      for (const booking of owner.bookings) {
        const item = requested.get(booking.id)
        if (!item) continue

        const { original, placement } = item
        if (booking.status !== 'pending' || fieldsChanged(booking, original)) {
          return reply.code(409).send({ message: 'Заявка изменилась. Обновите список заявок.' })
        }
        if (original.date !== placement.date) {
          return reply.code(400).send({ message: 'Публикация доступна в пределах дня заявки' })
        }

        let source: ScheduleEvent | undefined
        if (booking.replacesEventId) {
          source = events.find(event => event.id === booking.replacesEventId && event.ownerId === owner.id)
          const originalEvent = originalEventsByBooking.get(booking.id)
          if (!source || !originalEvent || fieldsChanged(source, originalEvent)) {
            return reply.code(409).send({ message: 'Исходное мероприятие изменилось или было отменено' })
          }
          if (replacedIds.has(source.id)) {
            return reply.code(409).send({ message: 'Выберите одну правку для каждого мероприятия' })
          }
          replacedIds.add(source.id)
        }

        const event = {
          id: source?.id ?? randomUUID(),
          ownerId: owner.id,
          responsible: source?.responsible ?? owner.name,
          title: booking.title,
          ...placement,
        }
        selected.push({ booking, placement, event, source })
      }
    }
    if (selected.length !== items.length) return reply.code(409).send({ message: 'Заявка больше не доступна для публикации' })

    const occupied = events.filter(event => !replacedIds.has(event.id))
    for (const { event } of selected) {
      if (occupied.some(other => slotsOverlap(other, event))) {
        return reply.code(409).send({ message: 'Время публикации пересекается с другим мероприятием' })
      }
      occupied.push(event)
    }

    const affectedWeeks = new Set([weekStart(date)])
    for (const { booking, placement, event, source } of selected) {
      if (source) {
        affectedWeeks.add(weekStart(source.date))
        cancelEventBooking(source)
        Object.assign(source, event)
      } else {
        events.push(event)
      }
      Object.assign(booking, placement, { status: 'confirmed', eventId: event.id })
      originalEventsByBooking.delete(booking.id)
    }

    const result = { publishedCount: selected.length, affectedWeeks: [...affectedWeeks].sort() }
    organizer.publications.set(requestId, { input, result })
    return result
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
    Reply: { 201: BookingBatchResult } & Record<400 | 401 | 404 | 409, { message: string }>
  }>('/api/me/bookings', async (request, reply) => {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ message: 'Для подачи заявки нужно войти' })

    const { requestId, title, slots, replacesEventId } = request.body ?? {}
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

    let replacedEvent: ScheduleEvent | undefined
    if (replacesEventId !== undefined) {
      if (typeof replacesEventId !== 'string' || !replacesEventId.trim()) {
        return reply.code(400).send({ message: 'Укажите идентификатор исходного мероприятия' })
      }
      if (slots.length !== 1) return reply.code(400).send({ message: 'Для изменения мероприятия укажите один интервал' })

      replacedEvent = events.find(event => event.id === replacesEventId && event.ownerId === user.id)
      if (!replacedEvent) return reply.code(404).send({ message: 'Мероприятие не найдено' })
    }

    const bookings: ScheduleBooking[] = []
    const conflicts: BookingBatchResult['conflicts'] = []
    for (const slot of slots) {
      const result = bookingSchema.safeParse({ ...slot, title })
      if (!result.success) return reply.code(400).send({ message: result.error.issues[0]!.message })

      const booking: ScheduleBooking = { ...result.data, id: randomUUID(), status: 'pending' }
      if (replacedEvent) {
        booking.replacesEventId = replacedEvent.id
        originalEventsByBooking.set(booking.id, { ...replacedEvent })
      }
      bookings.push(booking)
      const overlapping = events.filter(event => event.id !== replacesEventId && slotsOverlap(event, booking))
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

  server.post<{
    Params: { id: string }
    Body: { original: BookingEditInput }
    Reply: { 200: ScheduleBooking } & Record<400 | 401 | 404 | 409, { message: string }>
  }>('/api/me/bookings/:id/withdraw', async (request, reply) => {
    const booking = findOwnBooking(request, reply)
    if (!booking) return reply
    if (booking.status !== 'pending') {
      return reply.code(409).send({ message: 'Отозвать можно только заявку на согласовании' })
    }

    const original = bookingSchema.safeParse(request.body?.original)
    if (!original.success) return reply.code(400).send({ message: original.error.issues[0]!.message })
    if (fieldsChanged(booking, original.data)) {
      return reply.code(409).send({ message: 'Заявка изменилась. Обновите список заявок.' })
    }

    booking.status = 'cancelled'
    originalEventsByBooking.delete(booking.id)
    return booking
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
