import { expect, test } from '@playwright/test'
import { createMeetingTypeAsOwner, uniqueSuffix } from './helpers'

test('owner creates a meeting type and sees it in the list after reload', async ({ page }) => {
  const title = `Звонок с клиентом ${uniqueSuffix()}`
  await createMeetingTypeAsOwner(page, {
    title,
    description: 'Обсуждение проекта',
    durationMinutes: 30,
  })

  const list = page.getByRole('list', { name: 'Список типов встреч' })
  await expect(list.getByText('Обсуждение проекта')).toBeVisible()
  await expect(list.getByText('30 минут')).toBeVisible()

  await page.reload()
  await expect(list.getByText(title)).toBeVisible()
})

test('owner sees a localized validation error and form values are preserved', async ({ page }) => {
  await page.goto('/owner')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()

  await page.getByLabel('Название').fill('Некорректная встреча')
  await page.getByLabel('Описание').fill('Описание не потеряется')
  await page.getByLabel('Длительность, минут').fill('0')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()

  await expect(page.getByRole('alert')).toContainText('Длительность должна быть от 1 до 540 минут')
  await expect(page.getByLabel('Название')).toHaveValue('Некорректная встреча')
  await expect(page.getByLabel('Описание')).toHaveValue('Описание не потеряется')
  await expect(page.getByLabel('Длительность, минут')).toHaveValue('0')
})
