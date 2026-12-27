import { expect, test } from '@playwright/test'
import {
  backendUrl,
  createMeetingTypeAsOwner,
  openGuestMeetingType,
  openOwnerBookings,
  uniqueSuffix,
} from './helpers'

test('owner creates a meeting type, guest books a slot, and owner sees the upcoming booking', async ({
  page,
  request,
}) => {
  const suffix = uniqueSuffix()
  const title = `Встреча с владельцем ${suffix}`
  const guestName = `Анна ${suffix}`
  const guestContact = `anna-${suffix}@example.com`

  await createMeetingTypeAsOwner(page, {
    title,
    description: 'Проверка списка предстоящих встреч',
    durationMinutes: 30,
  })
  await openGuestMeetingType(page, title)

  const slots = page.locator('.slot-option')
  await expect(slots.first()).toBeVisible()
  // Pick a middle slot so parallel tests booking the first or last slot do not collide.
  const slot = slots.nth(100)
  await expect(slot).toBeVisible()
  const startIso = await slot.locator('time').getAttribute('datetime')
  expect(startIso).not.toBeNull()

  await slot.click()
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toBeVisible()
  await page.getByLabel('Ваше имя').fill(guestName)
  await page.getByLabel('Контакт для связи').fill(guestContact)
  await page.getByRole('button', { name: 'Записаться' }).click()
  await expect(page.getByRole('status')).toContainText('Вы записаны на звонок')

  await openOwnerBookings(page)

  const bookingsList = page.getByRole('list', { name: 'Список предстоящих встреч' })
  const bookingItem = bookingsList.locator('.booking-card').filter({ hasText: guestContact })
  await expect(bookingItem).toBeVisible()
  await expect(bookingItem.getByText(title)).toBeVisible()
  await expect(bookingItem.getByText(guestName)).toBeVisible()
  await expect(bookingItem.locator(`time[datetime="${startIso}"]`)).toBeVisible()
  await expect(bookingItem).toContainText(/\d{2}:\d{2}–\d{2}:\d{2} \(МСК\)/)

  const upcoming = await request.get(`${backendUrl}/api/bookings`)
  expect(upcoming.status()).toBe(200)
  const bookings = (await upcoming.json()) as Array<{
    meetingTypeId: string
    meetingTypeName: string
    start: string
    end: string
    guestName: string
    guestContact: string
  }>
  const found = bookings.find((booking) => booking.guestContact === guestContact)
  expect(found).toBeDefined()
  expect(found?.meetingTypeName).toBe(title)
  expect(found?.start).toBe(startIso)
  expect(found?.guestName).toBe(guestName)

  const startTimes = bookings.map((booking) => new Date(booking.start).getTime())
  expect(startTimes).toEqual([...startTimes].sort((a, b) => a - b))
})
