import { expect, test } from '@playwright/test'
import { backendUrl, createMeetingTypeViaApi, openGuestMeetingType, uniqueSuffix } from './helpers'

test('guest selects a meeting type and sees the full 14-day slot calendar', async ({
  page,
  request,
}) => {
  const suffix = uniqueSuffix()
  const title = `Звонок гостю ${suffix}`
  const meetingType = await createMeetingTypeViaApi(request, {
    title,
    description: `Гостевая консультация ${suffix}`,
    durationMinutes: 45,
  })

  const slotsResponse = await request.get(
    `${backendUrl}/api/meeting-types/${meetingType.id}/slots`,
  )
  expect(slotsResponse.status()).toBe(200)
  const slots = (await slotsResponse.json()) as Array<{ start: string; end: string }>
  expect(slots.length).toBeGreaterThan(0)

  await page.goto('/')
  await openGuestMeetingType(page, title)

  const calendar = page.getByLabel('Календарь свободных слотов')
  await expect(calendar).toBeVisible()
  const days = calendar.locator('.slot-day')
  await expect(days).toHaveCount(14)
  for (let index = 0; index < 14; index++) {
    await expect(days.nth(index).locator('h3')).toBeVisible()
  }
  await expect(calendar.locator('.slot-item').first()).toHaveText(/\d{2}:\d{2}–\d{2}:\d{2}/)
  await expect(days.first()).toBeVisible()
})

test('selected slot has an accessible state and accent color', async ({ page, request }) => {
  const suffix = uniqueSuffix()
  const title = `Акцент слота ${suffix}`
  await createMeetingTypeViaApi(request, {
    title,
    description: 'Проверка активного слота',
    durationMinutes: 17,
  })

  await page.goto('/')
  await openGuestMeetingType(page, title)

  const slot = page.locator('.slot-option').first()
  await expect(slot).toHaveAttribute('aria-pressed', 'false')
  await slot.click()
  await expect(slot).toHaveAttribute('aria-pressed', 'true')
  await expect(slot).toHaveCSS('background-color', 'rgb(37, 99, 235)')
})

test('slots API returns 404 for an unknown meeting type', async ({ request }) => {
  const response = await request.get(`${backendUrl}/api/meeting-types/missing/slots`)
  expect(response.status()).toBe(404)
  expect(await response.json()).toEqual({ message: 'meeting type not found' })
})
