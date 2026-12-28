import type { MouseEvent } from 'react'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader } from './components/ui/card'
import { CalendarDaysIcon, ClockIcon, UserCheckIcon } from './icons'
import { ROUTES } from './router'

const CAPABILITIES = [
  {
    title: 'Без регистрации',
    description: 'Запишитесь на звонок, указав только имя и контакт.',
    icon: UserCheckIcon,
  },
  {
    title: 'Выбор типа встречи',
    description: 'Выберите подходящий тип встречи и удобную длительность звонка.',
    icon: ClockIcon,
  },
  {
    title: 'Календарь на 14 дней',
    description: 'Свободные слоты в рабочие часы 09:00–18:00 (МСК) с шагом 30 минут.',
    icon: CalendarDaysIcon,
  },
]

type HomeScreenProps = {
  onStartBooking: (event: MouseEvent<HTMLAnchorElement>) => void
}

function HomeScreen({ onStartBooking }: HomeScreenProps) {
  return (
    <div className="home-screen flex flex-col gap-6">
      <section aria-labelledby="home-heading" className="flex flex-col gap-3">
        <h1 id="home-heading" className="text-3xl font-semibold tracking-tight">
          Календарь звонков
        </h1>
        <p className="home-lead text-muted-foreground">
          Запишитесь на звонок в удобное время, без регистрации
        </p>
      </section>

      <section aria-labelledby="capabilities-heading" className="home-capabilities flex flex-col gap-4">
        <h2 id="capabilities-heading" className="text-xl font-semibold">
          Возможности
        </h2>
        <ul className="capabilities-list grid grid-cols-1 gap-4 sm:grid-cols-3">
          {CAPABILITIES.map(({ title, description, icon: Icon }) => (
            <li key={title} className="capability-item">
              <Card className="capability-card h-full border-[#E2E8F0]">
                <CardHeader className="gap-2">
                  <Icon className="size-5" />
                  <h3 className="text-base font-semibold">{title}</h3>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex">
        <Button asChild size="lg" className="home-cta">
          <a href={ROUTES.book} onClick={onStartBooking}>
            Записаться на звонок
          </a>
        </Button>
      </div>
    </div>
  )
}

export default HomeScreen
