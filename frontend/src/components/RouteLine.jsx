import { useLive } from '../lib/live'
import { evenProgress, stopsDone } from '../lib/route'
import { useTruckKm } from '../lib/motion'
import { km, pct, placeName } from '../lib/format'

/** The trip as a line of stops, filled in as far as the truck has driven. */
export default function RouteLine({ route, color, labels = false }) {
  const { binById } = useLive()
  const driven = useTruckKm(route)
  const done = stopsDone(route, driven)
  const count = route.stops.length

  return (
    <div className={labels ? 'route-line labelled' : 'route-line'} style={{ '--truck': color, '--count': count }}>
      <div className="rail"><i style={{ width: `${evenProgress(route, driven) * 100}%` }} /></div>
      {labels && (
        <div className="stop done first" style={{ left: 0 }}><u /><span>Yard<small>Start</small></span></div>
      )}
      {route.stops.map(({ id }, i) => {
        const bin = binById[id]
        const detail = !bin ? `${km(route.km)} in total` : i < done ? 'Emptied' : `${pct(bin.current_fill_pct)} full`
        const place = i === count - 1 ? 'last' : ''
        return (
          <div key={id} className={`stop ${i < done ? 'done' : ''} ${place}`} style={{ left: `${(i + 1) / count * 100}%` }}>
            <u />
            {labels && <span>{placeName(bin)}<small>{detail}</small></span>}
          </div>
        )
      })}
    </div>
  )
}
