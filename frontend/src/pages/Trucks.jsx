import { Link } from 'react-router'
import { useLive } from '../lib/live'
import { useTruckKm } from '../lib/motion'
import { stopsDone } from '../lib/route'
import { useData } from '../lib/useData'
import { TRUCKS, clock, fillColor, kg, km, pct, placeName, plural } from '../lib/format'
import Activity from '../components/Activity'
import BarRows from '../components/BarRows'
import FillBar from '../components/FillBar'
import Figures from '../components/Figures'
import RouteLine from '../components/RouteLine'
import SendTrucks from '../components/SendTrucks'
import TruckPicture from '../components/TruckPicture'

const WAITING_PCT = 55

function status(truck, route, driven, binById) {
  if (!route) return 'Parked at the yard'
  const next = route.stops[Math.min(stopsDone(route, driven), route.stops.length - 1)]
  const left = km(Math.max(next.km - driven, 0))
  if (truck.status === 'collecting') return 'Emptying a bin'
  return binById[next.id] ? `${left} to ${placeName(binById[next.id])}` : `Heading back, ${left} to the yard`
}

function Truck({ truck, route, today }) {
  const { binById, sim } = useLive()
  const { name, kind, color, letter } = TRUCKS[truck.id]
  const driven = useTruckKm(route)
  const loadPct = truck.current_load_kg / truck.capacity_kg * 100
  return (
    <section className="truck">
      <TruckPicture color={color} letter={letter} loadPct={loadPct} driving={sim.running && route && truck.status !== 'collecting'} />
      <div>
        <div className="row">
          <h2 style={{ color }}>{name}</h2>
          <b>{status(truck, route, driven, binById)}</b>
          <Link className="button" to={`/ride/${letter}`}>Ride along</Link>
        </div>
        <p className="muted facts">
          <span>{kind}</span>
          <span>{kg(truck.current_load_kg)} of {kg(truck.capacity_kg)} loaded</span>
          <span>Today: {plural(today.trips, 'trip')}, {km(today.km)}, {kg(today.kg)}</span>
        </p>
        {route && <RouteLine route={route} color={color} labels />}
      </div>
    </section>
  )
}

function FillingUp() {
  const { bins, routes } = useLive()
  const coming = Object.fromEntries(Object.values(routes).flatMap(r => r.stops.map(s => [s.id, TRUCKS[r.truckId]])))
  const list = bins.filter(b => b.current_fill_pct >= WAITING_PCT).sort((a, b) => b.current_fill_pct - a.current_fill_pct).slice(0, 5)
  if (!list.length) return <p className="muted">No bin is more than half full.</p>
  return (
    <ul className="waiting">
      {list.map(bin => (
        <li key={bin.id}>
          <span>{placeName(bin)}</span>
          <small style={{ color: coming[bin.id]?.color }}>{coming[bin.id] ? `${coming[bin.id].name} is coming` : <span className="muted">No truck yet</span>}</small>
          <FillBar value={bin.current_fill_pct} color={fillColor(bin.current_fill_pct)} />
          <b>{pct(bin.current_fill_pct)}</b>
        </li>
      ))}
    </ul>
  )
}

export default function Trucks() {
  const { trucks, routes, binById } = useLive()
  const history = useData('/dispatch/history?limit=8', 2000)
  const totals = useData('/trucks/totals', 2000)
  if (!history || !totals || !trucks.length) return <main className="page wide" />

  const sum = key => Object.values(totals.today).reduce((s, t) => s + t[key], 0)
  const out = Object.keys(routes).length
  const week = (key, show) => trucks.map(t => ({ name: TRUCKS[t.id].name, value: totals.week[t.id][key], label: show(totals.week[t.id][key]), color: TRUCKS[t.id].color }))

  return (
    <main className="page wide">
      <div className="row title"><h1>Trucks</h1><SendTrucks /></div>
      <Figures items={[
        { name: 'On the road', value: out, note: `${plural(trucks.length - out, 'truck')} parked` },
        { name: 'Bins emptied today', value: sum('bins'), note: `on ${plural(sum('trips'), 'finished trip')}` },
        { name: 'Collected today', value: sum('kg'), show: kg, note: sum('trips') ? `${kg(sum('kg') / sum('trips'))} per trip` : 'No trips yet' },
        { name: 'Driven today', value: sum('km'), show: km, note: sum('bins') ? `${km(sum('km') / sum('bins'))} per bin` : 'No trips yet' },
      ]} />

      <div className="two uneven">
        <div>
          {trucks.map(t => <Truck key={t.id} truck={t} route={routes[t.id]} today={totals.today[t.id]} />)}
          <div className="two compact">
            <section><h2>Collected in the last 7 days</h2><BarRows rows={week('kg', kg)} /></section>
            <section><h2>Driven in the last 7 days</h2><BarRows rows={week('km', v => `${Math.round(v)} km`)} /></section>
          </div>
        </div>
        <div>
          <section>
            <h2>Latest activity</h2>
            <Activity count={7} />
          </section>
          <section>
            <h2>Bins filling up</h2>
            <FillingUp />
          </section>
        </div>
      </div>

      <section>
        <h2>Finished trips</h2>
        <div className="scroll">
          <table>
            <thead><tr><th>Truck</th><th>Stops</th><th className="number">Distance</th><th className="number">Collected</th><th className="number">Back at yard</th></tr></thead>
            <tbody>
              {history.routes.map(trip => (
                <tr key={trip.id}>
                  <td><i className="dot" style={{ background: TRUCKS[trip.truck_id].color }} /><b>{TRUCKS[trip.truck_id].name}</b></td>
                  <td>{trip.bin_sequence.map(id => placeName(binById[id])).join(', ')}</td>
                  <td className="number">{km(trip.distance_km)}</td>
                  <td className="number">{kg(trip.weight_kg)}</td>
                  <td className="number">{clock(trip.completed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="muted">Trips from before you pressed Start over are sample data.</p>
    </main>
  )
}
