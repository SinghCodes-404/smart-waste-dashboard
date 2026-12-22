import { useEffect, useState } from 'react'
import { useLive } from '../lib/live'
import { TRUCKS, kg, placeName, plural } from '../lib/format'

function ago(at, now) {
  const seconds = Math.max(0, Math.round((now - at) / 1000))
  if (seconds < 5) return 'now'
  if (seconds < 60) return `${seconds} s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  return `${Math.floor(seconds / 3600)} h ago`
}

/** What the trucks did most recently. */
export default function Activity({ count = 9 }) {
  const { feed, binById } = useLive()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const text = event => ({
    left: () => `left for ${plural(event.stops, 'bin')}`,
    emptied: () => `emptied ${placeName(binById[event.binId])}, ${kg(event.kg)}`,
    unloaded: () => `unloaded ${kg(event.kg)} at the yard`,
  })[event.kind]()

  return (
    <ul className="activity">
      {feed.slice(0, count).map(event => (
        <li key={event.key}>
          <i className="dot" style={{ background: TRUCKS[event.truckId].color }} />
          <span><b>{TRUCKS[event.truckId].name}</b> {text(event)}</span>
          <small className="muted">{ago(event.at, now)}</small>
        </li>
      ))}
    </ul>
  )
}
