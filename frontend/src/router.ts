export type Route = 'home' | 'book' | 'owner'

export const ROUTES: Record<Route, string> = {
  home: '/',
  book: '/book',
  owner: '/owner',
}

const PATH_ROUTES: Record<string, Route> = {
  '/': 'home',
  '/book': 'book',
  '/owner': 'owner',
}

function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

export function routeFromPath(pathname: string): Route | null {
  return PATH_ROUTES[normalizePath(pathname)] ?? null
}

export function currentRoute(): Route {
  const route = routeFromPath(window.location.pathname)
  if (route !== null) {
    return route
  }
  window.history.replaceState(null, '', ROUTES.home)
  return 'home'
}
