import { client } from './sdk/client.gen'

// The generated SDK builds absolute URLs via `new Request(...)`, so point it at
// the current origin: Vite proxies `/api` to the Go backend in development.
client.setConfig({ baseUrl: window.location.origin })
