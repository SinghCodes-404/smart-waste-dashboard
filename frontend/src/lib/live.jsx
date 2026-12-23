import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react'
import { get, openLive, post } from './api'
import { forgetTrucks, reportKm } from './motion'
import { buildRoute } from './route'

const LiveContext = createContext(null)
export const useLive = () => useContext(LiveContext)

const START = {
  bins: [],
  trucks: [],
  routes: {}, // truck id -> route it is driving
  sim: { running: false, speed_multiplier: 20 },
  feed: [], // latest events first, for the activity list
  connection: 'connecting', // connecting | open | lost | failed (online demo only)
}

const FEED_LENGTH = 40
let eventCount = 0
const addToFeed = (feed, event) => [{ key: ++eventCount, at: Date.now(), ...event }, ...feed].slice(0, FEED_LENGTH)

const changeOne = (list, id, change) => list.map(item => (item.id === id ? { ...item, ...change } : item))

function reducer(state, { type, data }) {
  switch (type) {
    case 'batch': return data.reduce(reducer, state)
    case 'loaded': return { ...state, ...data }
    case 'connection': return { ...state, connection: data }
    case 'sim': return { ...state, sim: data }
    case 'routes': return { ...state, routes: data }

    // The rest are messages from the server
    case 'bin_update':
      return { ...state, bins: changeOne(state.bins, data.bin_id, { current_fill_pct: data.fill_pct }) }
    case 'dispatch_alert':
      if (!data.route_id) return state
      return { ...state, feed: addToFeed(state.feed, { kind: 'left', truckId: data.truck_id, stops: data.bins.length }) }
    case 'collection':
      return { ...state, feed: addToFeed(state.feed, { kind: 'emptied', truckId: data.truck_id, binId: data.bin_id, kg: data.weight_kg }), bins: changeOne(state.bins, data.bin_id, { current_fill_pct: data.fill_reset }) }
    case 'truck_update': {
      const truck = state.trucks.find(t => t.id === data.truck_id)
      const load = data.load_kg ?? truck?.current_load_kg
      if (!truck || (truck.status === data.status && truck.current_load_kg === load)) return state
      return { ...state, trucks: changeOne(state.trucks, truck.id, { status: data.status, current_load_kg: load }) }
    }
    case 'yard_intake': {
      const { [data.truck_id]: _finished, ...routes } = state.routes
      return { ...state, routes, feed: addToFeed(state.feed, { kind: 'unloaded', truckId: data.truck_id, kg: data.total_kg }) }
    }
    default: return state
  }
}

async function loadRoutes() {
  const routes = await get('/dispatch/active')
  for (const r of routes) reportKm(r.truck_id, r.id, r.at_km)
  return Object.fromEntries(routes.map(r => [r.truck_id, buildRoute(r)]))
}

export function LiveProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, START)

  const reload = useCallback(async () => {
    forgetTrucks()
    const [bins, trucks, sim, routes, history] = await Promise.all([
      get('/bins'), get('/trucks'), get('/simulation/status'), loadRoutes(), get('/dispatch/history?limit=8'),
    ])
    const feed = history.routes.map(trip => ({
      key: `trip-${trip.id}`, at: Date.parse(`${trip.completed_at}Z`), kind: 'unloaded', truckId: trip.truck_id, kg: trip.weight_kg,
    }))
    dispatch({ type: 'loaded', data: { bins, trucks, sim, routes, feed } })
  }, [])

  useEffect(() => {
    let socket
    let retry
    let closed = false
    let waiting = [] // bins report in bursts, so messages are applied together
    const flush = setInterval(() => {
      if (!waiting.length) return
      dispatch({ type: 'batch', data: waiting })
      waiting = []
    }, 150)

    const connect = async () => {
      const opened = await openLive()
      if (closed) return opened.close()
      socket = opened
      socket.onopen = () => {
        dispatch({ type: 'connection', data: 'open' })
        reload().catch(console.error)
      }
      socket.onmessage = event => {
        const { type, data } = JSON.parse(event.data)
        if (type === 'truck_update' && data.route_id) reportKm(data.truck_id, data.route_id, data.at_km)
        if (type === 'dispatch_alert' && data.route_id) {
          loadRoutes().then(routes => dispatch({ type: 'routes', data: routes })).catch(console.error)
        }
        waiting.push({ type, data })
      }
      socket.onclose = () => {
        if (closed) return
        dispatch({ type: 'connection', data: 'lost' })
        retry = setTimeout(connect, 2000)
      }
      socket.onfail = () => dispatch({ type: 'connection', data: 'failed' })
    }
    connect()
    return () => { closed = true; clearTimeout(retry); clearInterval(flush); socket?.close() }
  }, [reload])

  const value = useMemo(() => {
    const control = async (path, body) => dispatch({ type: 'sim', data: await post(path, body) })
    return {
      ...state,
      binById: Object.fromEntries(state.bins.map(b => [b.id, b])),
      start: () => control('/simulation/start'),
      pause: () => control('/simulation/stop'),
      setSpeed: multiplier => control('/simulation/speed', { multiplier }),
      startOver: async () => { await post('/simulation/demo-reset'); await reload() },
      sendTrucks: () => post('/dispatch/trigger'),
    }
  }, [state, reload])

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>
}
