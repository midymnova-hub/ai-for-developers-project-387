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
