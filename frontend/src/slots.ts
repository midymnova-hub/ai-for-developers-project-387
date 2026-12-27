import type { Slot } from './sdk'

const MOSCOW_TIMEZONE = 'Europe/Moscow'
const CALENDAR_WINDOW_DAYS = 14

const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MOSCOW_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const dayLabelFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const timeFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export type SlotDay = {
  key: string
  label: string
  slots: Slot[]
}

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIMEZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function formatMoscowTime(iso: string): string {
  return timeFormatter.format(new Date(iso))
}

export function formatMoscowTimeRange(startIso: string, endIso: string): string {
  return `${formatMoscowTime(startIso)}–${formatMoscowTime(endIso)}`
}

function formatMoscowDate(iso: string): string {
  return dateFormatter.format(new Date(iso))
}

export function formatMoscowDateTimeRange(startIso: string, endIso: string): string {
  return `${formatMoscowDate(startIso)}, ${formatMoscowTimeRange(startIso, endIso)} (МСК)`
}

function moscowDayLabel(date: Date): string {
  return dayLabelFormatter.format(date)
}

function calendarDateForKey(key: string, offsetDays: number): Date {
  const [year, month, day] = key.split('-').map(Number)
  // UTC noon stays on the same calendar date in Europe/Moscow (UTC+3).
  return new Date(Date.UTC(year, month - 1, day + offsetDays, 12))
}

export function buildSlotCalendar(slots: Slot[], now: Date = new Date()): SlotDay[] {
  const slotsByKey = new Map<string, Slot[]>()
  for (const slot of slots) {
    const key = dayKeyFormatter.format(new Date(slot.start))
    const daySlots = slotsByKey.get(key)
    if (daySlots === undefined) {
      slotsByKey.set(key, [slot])
    } else {
      daySlots.push(slot)
    }
  }

  const todayKey = dayKeyFormatter.format(now)
  const days: SlotDay[] = []
  for (let offset = 0; offset < CALENDAR_WINDOW_DAYS; offset++) {
    const date = calendarDateForKey(todayKey, offset)
    const key = dayKeyFormatter.format(date)
    days.push({
      key,
      label: moscowDayLabel(date),
      slots: slotsByKey.get(key) ?? [],
    })
  }
  return days
}

export function filterUpcomingBookings<T extends { start: string }>(
  bookings: T[],
  now: Date = new Date(),
): T[] {
  const nowTime = now.getTime()
  return bookings.filter((booking) => new Date(booking.start).getTime() >= nowTime)
}
