import { useEffect, useState, type MouseEvent } from 'react'
import './api'
import GuestScreen from './GuestScreen'
import HomeScreen from './HomeScreen'
import OwnerScreen from './OwnerScreen'
import { Button } from './components/ui/button'
import { currentRoute, ROUTES, type Route } from './router'

const NAV_ITEMS: Array<{ route: Exclude<Route, 'home'>; label: string }> = [
  { route: 'book', label: 'Записаться' },
  { route: 'owner', label: 'Для владельца' },
]

function App() {
  const [route, setRoute] = useState<Route>(currentRoute)

  useEffect(() => {
    function handlePopState() {
      setRoute(currentRoute())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function navigate(nextRoute: Route) {
    return (event: MouseEvent<HTMLAnchorElement>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      event.preventDefault()
      if (nextRoute !== route) {
        window.history.pushState(null, '', ROUTES[nextRoute])
        setRoute(nextRoute)
      }
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="app-header flex flex-wrap items-center justify-between gap-3">
        <a
          href={ROUTES.home}
          className="app-brand text-lg font-semibold tracking-tight"
          onClick={navigate('home')}
        >
          Календарь звонков
        </a>
        <nav className="app-nav flex items-center gap-2" aria-label="Разделы">
          {NAV_ITEMS.map(({ route: itemRoute, label }) => (
            <Button
              key={itemRoute}
              asChild
              variant={route === itemRoute ? 'default' : 'outline'}
              size="sm"
              className="app-nav-link"
            >
              <a
                href={ROUTES[itemRoute]}
                aria-current={route === itemRoute ? 'page' : undefined}
                onClick={navigate(itemRoute)}
              >
                {label}
              </a>
            </Button>
          ))}
        </nav>
      </header>

      {route === 'home' ? (
        <HomeScreen onStartBooking={navigate('book')} />
      ) : route === 'book' ? (
        <GuestScreen />
      ) : (
        <OwnerScreen />
      )}
    </main>
  )
}

export default App
