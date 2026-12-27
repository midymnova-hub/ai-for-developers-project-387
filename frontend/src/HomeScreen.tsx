import type { MouseEvent } from 'react'
import { Button } from './components/ui/button'
import { Card, CardContent, CardHeader } from './components/ui/card'
import { ROUTES } from './router'

const CAPABILITIES = [
  {
    title: 'Без регистрации',
    description: 'Запишитесь на звонок, указав только имя и контакт.',
  },
  {
    title: 'Выбор типа встречи',
    description: 'Выберите подходящий тип встречи и удобную длительность звонка.',
  },
  {
    title: 'Календарь на 14 дней',
    description: 'Свободные слоты в рабочие часы 09:00–18:00 (МСК) с шагом 30 минут.',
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

      <section aria-labelledby="capabilities-heading" className="home-capabilities">
        <Card className="capabilities-card">
          <CardHeader>
            <h2 id="capabilities-heading" className="text-xl font-semibold">
              Возможности
            </h2>
          </CardHeader>
          <CardContent>
            <ul className="capabilities-list grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {CAPABILITIES.map((capability) => (
                <li
                  key={capability.title}
                  className="capability-item flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0"
                >
                  <h3 className="text-base font-semibold">{capability.title}</h3>
                  <p className="text-sm text-muted-foreground">{capability.description}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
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
