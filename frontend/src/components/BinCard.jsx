import { useLive } from '../lib/live'
import { shownKm } from '../lib/motion'
import { TRUCKS, clock, pct, placeName } from '../lib/format'
import FillBar from './FillBar'

export default function BinCard({ bin }) {
  const { routes } = useLive()
  const coming = Object.values(routes).find(route => {
    const stop = route.stops.find(s => s.id === bin.id)
    return stop && stop.km > shownKm(route.truckId, route.id)
  })
  const truck = coming && TRUCKS[coming.truckId]

  return (
    <div className="bin-card">
      <strong>{placeName(bin)}</strong>
      <div className="row">
        <span className="muted">{pct(bin.current_fill_pct)} full</span>
        {truck
          ? <b style={{ color: truck.color }}>{truck.name} is coming</b>
          : bin.last_collection && <span className="muted">Emptied {clock(bin.last_collection)}</span>}
      </div>
      <FillBar value={bin.current_fill_pct} />
    </div>
  )
}
