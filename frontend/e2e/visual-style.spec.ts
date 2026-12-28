import { expect, test, type Locator, type Page } from '@playwright/test'
import { createMeetingTypeViaApi, uniqueSuffix } from './helpers'

const PAGE_BACKGROUND = 'rgb(246, 247, 249)'
const CARD_BORDER = 'rgb(226, 232, 240)'
const ACCENT = 'rgb(37, 99, 235)'

function backgroundColorOf(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).backgroundColor)
}

function borderColorOf(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).borderTopColor)
}

async function expectUnifiedPalette(page: Page) {
  await expect
    .poll(() => backgroundColorOf(page.locator('body')))
    .toBe(PAGE_BACKGROUND)

  const card = page.locator('[data-slot="card"]').first()
  await expect(card).toBeVisible()
  const border = await card.evaluate((element) => {
    const style = getComputedStyle(element)
    return { color: style.borderTopColor, width: style.borderTopWidth }
  })
  expect(border.color).toBe(CARD_BORDER)
  expect(border.width).toBe('1px')
}

test('applies the unified palette on home, booking and owner screens', async ({
  page,
  request,
}) => {
  const suffix = uniqueSuffix()
  const title = `Палитра ${suffix}`
  await createMeetingTypeViaApi(request, {
    title,
    description: 'Проверка единой палитры',
    durationMinutes: 30,
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeVisible()
  await expectUnifiedPalette(page)
  const cta = page.getByRole('link', { name: 'Записаться на звонок' })
  await expect.poll(() => backgroundColorOf(cta)).toBe(ACCENT)

  await page.goto('/book')
  await expect(page.getByRole('heading', { name: 'Выберите тип встречи' })).toBeVisible()
  await expectUnifiedPalette(page)
  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Свободное время' })).toBeVisible()

  const slots = page.locator('.slot-option')
  await expect(slots.first()).toBeVisible()
  const firstSlot = slots.first()
  const secondSlot = slots.nth(1)
  await expect(firstSlot).toHaveAttribute('aria-pressed', 'false')
  await expect(secondSlot).toHaveAttribute('aria-pressed', 'false')

  await firstSlot.click()
  await expect(firstSlot).toHaveAttribute('aria-pressed', 'true')
  await expect(secondSlot).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => backgroundColorOf(firstSlot)).toBe(ACCENT)
  expect(await backgroundColorOf(secondSlot)).not.toBe(ACCENT)

  await page.goto('/owner')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()
  await expectUnifiedPalette(page)
  const createButton = page.getByRole('button', { name: 'Создать тип встречи' })
  await expect.poll(() => backgroundColorOf(createButton)).toBe(ACCENT)

  const meetingTypeCard = page.locator('.meeting-type-card').filter({ hasText: title })
  await expect(meetingTypeCard).toBeVisible()
  expect(await borderColorOf(meetingTypeCard)).toBe(CARD_BORDER)
})
