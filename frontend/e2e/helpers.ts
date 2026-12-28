import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const backendUrl = 'http://127.0.0.1:18080'

export type MeetingTypeInput = {
  title: string
  description?: string
  durationMinutes: number
}

export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export async function createMeetingTypeViaApi(
  request: APIRequestContext,
  input: MeetingTypeInput,
) {
  const response = await request.post(`${backendUrl}/api/meeting-types`, { data: input })
  expect(response.status()).toBe(201)
  return (await response.json()) as {
    id: string
    title: string
    description: string
    durationMinutes: number
  }
}

export async function createMeetingTypeAsOwner(page: Page, input: MeetingTypeInput) {
  await page.goto('/owner')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()
  await page.getByLabel('Название').fill(input.title)
  await page.getByLabel('Описание').fill(input.description ?? '')
  await page.getByLabel('Длительность, минут').fill(String(input.durationMinutes))
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()
  await expect(
    page.getByRole('list', { name: 'Список типов встреч' }).getByText(input.title),
  ).toBeVisible()
}

export async function openGuestMeetingType(page: Page, title: string) {
  if (new URL(page.url()).pathname !== '/') {
    await page.getByRole('link', { name: 'Календарь звонков' }).click()
    await expect(page).toHaveURL(/\/$/)
  }
  await page.getByRole('link', { name: 'Записаться на звонок' }).click()
  await expect(page).toHaveURL(/\/book$/)
  await expect(page.getByRole('heading', { name: 'Выберите тип встречи' })).toBeVisible()
  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Свободное время' })).toBeVisible()
}

export async function openOwnerBookings(page: Page) {
  await page.getByRole('link', { name: 'Для владельца' }).click()
  await expect(page.getByRole('heading', { name: 'Предстоящие встречи' })).toBeVisible()
}
