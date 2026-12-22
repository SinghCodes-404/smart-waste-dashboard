import { useState } from 'react'
import { Link } from 'react-router'
import { useLive } from '../lib/live'
import { useTruckKm } from '../lib/motion'
import { stopsDone } from '../lib/route'
import { TRUCKS, kg, km, pct, placeName } from '../lib/format'
import CityMap from '../components/CityMap'
import FillBar from '../components/FillBar'
import RouteLine from '../components/RouteLine'

function TruckRow({ truck, route }) {
  const { binById } = useLive()
  const { name, kind, color, letter } = TRUCKS[truck.id]
  const driven = useTruckKm(route)
  const next = route?.stops[stopsDone(route, driven)]

  return (
    <Link to={`/ride/${letter}`} className="truck-row" title="Ride along">
      <div className="row">
        <b style={{ color }}>{name}</b>
        <span className="muted">{kind}, {kg(truck.current_load_kg)}</span>
      </div>
      {next ? (
        <>
          <div className="row next">
            <span>Next: {placeName(binById[next.id])}</span>
            <span className="muted">{km(Math.max(next.km - driven, 0))}</span>
          </div>
          <RouteLine route={route} color={color} />
        </>
      ) : <p className="muted next">Parked at the yard</p>}
    </Link>
  )
}

export default function LiveMap() {
  const { bins, trucks, routes, sim } = useLive()
  const [selected, setSelected] = useState(null)
  const out = Object.keys(routes).length
  const fullest = [...bins].sort((a, b) => b.current_fill_pct - a.current_fill_pct)

  return (
    <main className="live">
      <aside>
        <h1>{out === 0 ? 'All trucks parked' : out === 1 ? '1 truck out' : `${out} trucks out`}</h1>
        {!sim.running && out === 0 && <p className="hint">Press Start and trucks leave as soon as bins need emptying.</p>}
        {trucks.map(truck => <TruckRow key={truck.id} truck={truck} route={routes[truck.id]} />)}

        <h2>Fullest bins</h2>
        <ul className="bin-list">
          {fullest.map(bin => (
            <li key={bin.id}>
              <button aria-pressed={bin.id === selected} onClick={() => setSelected(bin.id)}>
                <span>{placeName(bin)}</span>
                <FillBar value={bin.current_fill_pct} />
                <b>{pct(bin.current_fill_pct)}</b>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <CityMap selected={selected} onSelect={setSelected} />
    </main>
  )
}
