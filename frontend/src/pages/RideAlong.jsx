import { Link, NavLink, Navigate, useParams } from 'react-router'
import { useLive } from '../lib/live'
import { useTruckKm } from '../lib/motion'
import { stopsDone } from '../lib/route'
import { TRUCKS, km, kg, pct, placeName } from '../lib/format'
import MiniMap from '../components/MiniMap'
import RideMap from '../components/RideMap'
import RouteLine from '../components/RouteLine'
import SendTrucks from '../components/SendTrucks'

function Sign({ route }) {
  const { binById, sim } = useLive()
  const driven = useTruckKm(route)
  if (!route) {
    return (
      <div className="sign">
        <small>Parked</small>
        <strong>Dadu Majra Yard</strong>
        <small>{sim.running ? 'Leaves when bins fill up' : 'The simulation is paused'}</small>
      </div>
    )
  }
  const next = route.stops[Math.min(stopsDone(route, driven), route.stops.length - 1)]
  const bin = binById[next.id]
  return (
    <div className="sign">
      <small>{bin ? 'Next stop' : 'Heading back'}, {km(Math.max(next.km - driven, 0))}</small>
      <strong>{placeName(bin)}</strong>
      <small>{bin ? `${pct(bin.current_fill_pct)} full` : 'To unload'}</small>
    </div>
  )
}

export default function RideAlong() {
  const { truckId } = useParams()
  const { trucks, routes, sim, start, connection } = useLive()
  const id = `TRUCK-${truckId}`
  if (!TRUCKS[id]) return <Navigate to="/" replace />
  const route = routes[id]
  const truck = trucks.find(t => t.id === id)

  return (
    <main className="ride">
      <RideMap truckId={id} route={route} />
      <Sign route={route} />
      <div className="ride-side">
        <Link to="/" className="back">Back to city map</Link>
        <MiniMap route={route} />
      </div>
      <footer>
        <nav aria-label="Choose a truck">
          {trucks.map(t => {
            const r = routes[t.id]
            return (
              <NavLink key={t.id} to={`/ride/${TRUCKS[t.id].letter}`} replace>
                {TRUCKS[t.id].name}<span>{r ? `${r.stops.length - 1} ${r.stops.length === 2 ? 'stop' : 'stops'}` : 'Parked'}</span>
              </NavLink>
            )
          })}
        </nav>
        <div className="trip">
          {route ? <RouteLine route={route} color="#ffd23f" labels /> : (
            <div className="parked">
              <p>{TRUCKS[id].name} is waiting for its next trip.</p>
              {sim.running ? <SendTrucks /> : <button className="button" onClick={start}>Start the simulation</button>}
            </div>
          )}
          <p className="muted note">
            {connection === 'lost' ? 'Connection lost, trying again.' : `Simulated data at ${sim.speed_multiplier}x speed.`}
            {' '}{truck && route ? `Carrying ${kg(truck.current_load_kg)} of ${TRUCKS[id].kind.toLowerCase()}. ` : ''}The truck and bins are drawn larger than life.
          </p>
        </div>
      </footer>
    </main>
  )
}
