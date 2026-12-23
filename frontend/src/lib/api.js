// The online demo has no server: Python runs in the visitor's browser.
export const DEMO = import.meta.env.MODE === 'demo'

async function send(url, options) {
  if (!DEMO) return fetch(url, options)
  const { demoFetch } = await import('../demo/backend')
  return demoFetch(url, options)
}

export async function openLive() {
  if (DEMO) return new (await import('../demo/backend')).DemoSocket()
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
  return new WebSocket(`${scheme}://${location.host}/ws/live`)
}

async function request(path, options) {
  const response = await send(`/api${path}`, options)
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return response.json()
}

export const get = path => request(path)

export const post = (path, body = {}) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
