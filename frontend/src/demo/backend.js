// The backend for the online demo. There is no server behind it: the same Python
// code runs in the visitor's browser, in a worker.
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
const waiting = new Map()
let last = 0

let isReady
const ready = new Promise((resolve, reject) => { isReady = { resolve, reject } })
ready.catch(() => {}) // whoever waits for it gets the error

const sockets = new Set()

worker.onmessage = ({ data }) => {
  if (data.live) return sockets.forEach(socket => socket.onmessage?.({ data: data.live }))
  if (data.ready) return isReady.resolve()
  if (data.failed) return isReady.reject(new Error(data.failed))
  const { resolve, reject } = waiting.get(data.id)
  waiting.delete(data.id)
  if (data.error === undefined) resolve(data.result)
  else reject(new Error(data.error))
}
worker.onerror = () => isReady.reject(new Error('Python did not start'))

export async function demoFetch(url, { method = 'GET', headers = {}, body = '' } = {}) {
  await ready
  const { status, headers: answerHeaders, body: bytes } = await new Promise((resolve, reject) => {
    waiting.set(++last, { resolve, reject })
    worker.postMessage({ id: last, method, url, headers: Object.entries(headers), body })
  })
  return new Response(bytes, { status, headers: answerHeaders })
}

// The part of a WebSocket that the dashboard uses.
export class DemoSocket {
  constructor() {
    ready.then(() => { sockets.add(this); this.onopen?.() }, error => this.onfail?.(error))
  }

  close() { sockets.delete(this) }
}
