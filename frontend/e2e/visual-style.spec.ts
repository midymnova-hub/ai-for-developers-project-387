import { expect, test, type Locator, type Page } from '@playwright/test'
import { backendUrl, createMeetingTypeViaApi, uniqueSuffix } from './helpers'

const PAGE_BACKGROUND = 'rgb(246, 247, 249)'
const CARD_BORDER = 'rgb(226, 232, 240)'
const ACCENT = 'rgb(37, 99, 235)'

function backgroundColorOf(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).backgroundColor)
}

async function expectPageBackground(page: Page) {
  await expect
    .poll(() => backgroundColorOf(page.locator('body')))
    .toBe(PAGE_BACKGROUND)
}

async function expectCardBorder(locator: Locator) {
  await expect(locator).toBeVisible()
  const border = await locator.evaluate((element) => {
    const style = getComputedStyle(element)
    return { color: style.borderTopColor, width: style.borderTopWidth }
  })
  expect(border.color).toBe(CARD_BORDER)
  expect(border.width).toBe('1px')
}

function cardInRegion(page: Page, regionName: string) {
  return page.getByRole('region', { name: regionName }).locator('[data-slot="card"]')
}

test('applies the unified palette on home, booking and owner screens', async ({
  page,
  request,
}) => {
  const suffix = uniqueSuffix()
  const title = `Палитра ${suffix}`
  const guestName = `Гость ${suffix}`
  const guestContact = `guest-${suffix}@example.com`
  const meetingType = await createMeetingTypeViaApi(request, {
    title,
    description: 'Проверка единой палитры',
    durationMinutes: 30,
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeVisible()
  await expectPageBackground(page)
  await expectCardBorder(cardInRegion(page, 'Возможности'))
  const cta = page.getByRole('link', { name: 'Записаться на звонок' })
  await expect.poll(() => backgroundColorOf(cta)).toBe(ACCENT)

  await page.goto('/book')
  await expect(page.getByRole('heading', { name: 'Выберите тип встречи' })).toBeVisible()
  await expectPageBackground(page)
  await expectCardBorder(cardInRegion(page, 'Выберите тип встречи'))
  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Свободное время' })).toBeVisible()
  await expectCardBorder(cardInRegion(page, 'Свободное время'))

  const calendar = page.getByLabel('Календарь свободных слотов')
  const slots = calendar.getByRole('button')
  await expect(slots.nth(1)).toBeVisible()
  const firstSlot = slots.first()
  const secondSlot = slots.nth(1)
  await expect(firstSlot).toHaveAttribute('aria-pressed', 'false')
  await expect(secondSlot).toHaveAttribute('aria-pressed', 'false')

  await firstSlot.click()
  await expect(firstSlot).toHaveAttribute('aria-pressed', 'true')
  await expect(secondSlot).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => backgroundColorOf(firstSlot)).toBe(ACCENT)
  expect(await backgroundColorOf(secondSlot)).not.toBe(ACCENT)

  const bookingPanel = page.getByRole('region', { name: 'Запись на звонок' })
  await expectCardBorder(bookingPanel)

  const secondStart = await secondSlot.locator('time').getAttribute('datetime')
  expect(secondStart).not.toBeNull()
  const bookingResponse = await request.post(`${backendUrl}/api/bookings`, {
    data: {
      meetingTypeId: meetingType.id,
      start: secondStart,
      guestName,
      guestContact,
    },
  })
  expect(bookingResponse.status()).toBe(201)

  await page.goto('/owner')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()
  await expectPageBackground(page)
  await expectCardBorder(cardInRegion(page, 'Новый тип встречи'))
  await expectCardBorder(cardInRegion(page, 'Типы встреч'))
  await expectCardBorder(cardInRegion(page, 'Предстоящие встречи'))
  const createButton = page.getByRole('button', { name: 'Создать тип встречи' })
  await expect.poll(() => backgroundColorOf(createButton)).toBe(ACCENT)

  const meetingTypeCard = page
    .getByRole('list', { name: 'Список типов встреч' })
    .getByRole('listitem')
    .filter({ hasText: title })
  await expectCardBorder(meetingTypeCard)

  const bookingCard = page
    .getByRole('list', { name: 'Список предстоящих встреч' })
    .getByRole('listitem')
    .filter({ hasText: guestContact })
  await expectCardBorder(bookingCard)
})
