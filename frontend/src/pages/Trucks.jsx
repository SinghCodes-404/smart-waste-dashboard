import { Link } from 'react-router'
import { useLive } from '../lib/live'
import { useData } from '../lib/useData'
import { TRUCKS, clock, kg, km, placeName } from '../lib/format'
import RouteLine from '../components/RouteLine'
import SendTrucks from '../components/SendTrucks'

export default function Trucks() {
  const { trucks, routes, binById } = useLive()
  const history = useData('/dispatch/history?limit=8')

  return (
    <main className="page">
      <div className="row title"><h1>Trucks</h1><SendTrucks /></div>

      {trucks.map(truck => {
        const { name, kind, color, letter } = TRUCKS[truck.id]
        const route = routes[truck.id]
        return (
          <section key={truck.id} className="truck">
            <div className="row">
              <h2 style={{ color }}>{name}</h2>
              <span className="muted">{kind}, carrying {kg(truck.current_load_kg)} of {kg(truck.capacity_kg)}</span>
              {route && <span className="muted">{km(route.km)}, about {route.minutes} min</span>}
              <Link className="button" to={`/ride/${letter}`}>Ride along</Link>
            </div>
            {route ? <RouteLine route={route} color={color} labels /> : <p className="muted">Parked at the yard</p>}
          </section>
        )
      })}

      <section>
        <h2>Finished trips</h2>
        {history?.routes.length ? (
          <div className="scroll">
            <table>
              <thead><tr><th>Truck</th><th>Stops</th><th>Distance</th><th>Back at yard</th></tr></thead>
              <tbody>
                {history.routes.map(trip => (
                  <tr key={trip.id}>
                    <td><b>{TRUCKS[trip.truck_id].name}</b></td>
                    <td>{trip.bin_sequence.map(id => placeName(binById[id])).join(', ')}</td>
                    <td>{km(trip.distance_km)}</td>
                    <td>{clock(trip.completed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">No truck has finished a trip yet.</p>}
      </section>
    </main>
  )
}
