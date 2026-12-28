import { expect, test } from '@playwright/test'
import { backendUrl } from './helpers'

test('renders the home page, leads to booking and backend health is ok', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Календарь звонков' })).toBeVisible()
  await expect(page.getByText('Запишитесь на звонок в удобное время, без регистрации')).toBeVisible()
  const capabilities = page.getByRole('heading', { name: 'Возможности' })
  await expect(capabilities).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Без регистрации' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Выбор типа встречи' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Календарь на 14 дней' })).toBeVisible()
  await expect(page.locator('.capability-card')).toHaveCount(3)
  const capabilitiesBottom = await page
    .locator('.home-capabilities')
    .evaluate((element) => element.getBoundingClientRect().bottom)
  const ctaTop = await page
    .getByRole('link', { name: 'Записаться на звонок' })
    .evaluate((element) => element.getBoundingClientRect().top)
  expect(capabilitiesBottom).toBeLessThan(ctaTop)

  await page.getByRole('link', { name: 'Записаться на звонок' }).click()
  await expect(page).toHaveURL(/\/book$/)
  await expect(page.getByRole('heading', { name: 'Выберите тип встречи' })).toBeVisible()

  await page.getByRole('link', { name: 'Для владельца' }).click()
  await expect(page).toHaveURL(/\/owner$/)
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()

  const response = await request.get(`${backendUrl}/health`)
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
})

test('applies the unified palette and accent states across screens', async ({ page }) => {
  await page.goto('/')

  const pageBackground = 'rgb(246, 247, 249)'
  const cardBorder = 'rgb(226, 232, 240)'
  const accent = 'rgb(37, 99, 235)'

  await expect(page.locator('body')).toHaveCSS('background-color', pageBackground)

  const calendarIcon = page.locator('header svg[data-icon="calendar"]')
  await expect(calendarIcon).toBeVisible()
  await expect(calendarIcon).toHaveCSS('color', accent)

  const lockIcon = page.locator('header svg[data-icon="lock"]')
  await expect(lockIcon).toBeVisible()
  await expect(lockIcon).toHaveCSS('color', accent)

  const cta = page.getByRole('link', { name: 'Записаться на звонок' })
  await expect(cta).toHaveCSS('background-color', accent)

  const capabilityCards = page.locator('.capability-card')
  await expect(capabilityCards).toHaveCount(3)
  for (let index = 0; index < 3; index++) {
    await expect(capabilityCards.nth(index)).toHaveCSS('border-color', cardBorder)
    await expect(capabilityCards.nth(index).locator('svg')).toHaveCSS('color', accent)
  }

  await page.goto('/book')
  await expect(page.locator('body')).toHaveCSS('background-color', pageBackground)
  const guestCard = page.locator('[data-slot="card"]').first()
  await expect(guestCard).toBeVisible()
  await expect(guestCard).toHaveCSS('border-color', cardBorder)

  await page.goto('/owner')
  await expect(page.locator('body')).toHaveCSS('background-color', pageBackground)
  const ownerCard = page.locator('[data-slot="card"]').first()
  await expect(ownerCard).toBeVisible()
  await expect(ownerCard).toHaveCSS('border-color', cardBorder)
})
