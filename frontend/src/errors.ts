const API_ERROR_TRANSLATIONS: Record<string, string> = {
  'title is required': 'Укажите название встречи',
  'duration must be between 1 and 540 minutes': 'Длительность должна быть от 1 до 540 минут',
  'guest name and contact are required': 'Укажите имя и контакт для связи',
  'meeting type not found': 'Тип встречи не найден',
  'slot is unavailable': 'Это время уже занято. Пожалуйста, выберите другой слот.',
  'invalid request body': 'Некорректный запрос. Проверьте введённые данные.',
  'invalid start time': 'Некорректное время начала встречи',
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    !(error instanceof Error) &&
    'message' in error
  ) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim() !== '') {
      return API_ERROR_TRANSLATIONS[message] ?? fallback
    }
  }
  return fallback
}
