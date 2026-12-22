import { useEffect, useMemo, useRef, useState } from 'react'
import { useLive } from '../lib/live'
import { useTruckKm } from '../lib/motion'
import { STREAMS, TRUCKS, kg, km } from '../lib/format'

// Waste rides the belt from the truck to the sorter, then down one of three branches.
const BELT_Y = 196
const SORTER_X = 560
const BRANCH_Y = { dry_waste_kg: 76, ewaste_kg: BELT_Y, landfill_kg: 316 }
const ITEM_COUNT = 20
const TRIP_SECONDS = 15
const UNLOADING_MS = 4500

const branch = key => (BRANCH_Y[key] === BELT_Y
  ? `M${SORTER_X} ${BELT_Y}H820`
  : `M${SORTER_X} ${BELT_Y}C660 ${BELT_Y} 640 ${BRANCH_Y[key]} 730 ${BRANCH_Y[key]}H820`)
const fullPath = key => `M236 ${BELT_Y}H${SORTER_X}${branch(key).slice(branch(key).search(/[HC]/))}`

// Every branch has another length. Reaching the sorter at the same moment keeps items evenly spaced.
const MAIN_LENGTH = SORTER_X - 236
function sorterAt(key) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', fullPath(key))
  return MAIN_LENGTH / path.getTotalLength()
}

const PICTURES = {
  paper: <g><path d="M-9-12H4l6 6v18H-9z" fill="#fff" stroke="#1b2420" strokeWidth="1.800" /><path d="M-5-3H6M-5 2H6M-5 7H2" stroke="#7d8983" strokeWidth="1.600" /></g>,
  bottle: <g><path d="M-3.500-14h7v5q4.500 3 4.500 7v11q0 3-3 3H-5q-3 0-3-3V-2q0-4 4.500-7z" fill="#9fd0e6" stroke="#1b2420" strokeWidth="1.800" /><path d="M-8 0H8v6H-8z" fill="#2d5fb3" /></g>,
  battery: <g><path d="M-3-14h6v4h-6z" fill="#1b2420" /><rect x="-7" y="-10" width="14" height="22" rx="2" fill="#e8763f" stroke="#1b2420" strokeWidth="1.800" /><path d="M-3-4h6M0-7v6" stroke="#fff" strokeWidth="2" /></g>,
  bag: <g><path d="M-4-13h8l-2 5q11 4 9 14-1 6-6 6H-5q-5 0-6-6-2-10 9-14z" fill="#55605b" stroke="#1b2420" strokeWidth="1.800" /></g>,
}

/** Which waste the moving items stand for, in the same proportions as today's weight. */
function pickItems(today) {
  const owed = STREAMS.map(() => 0)
  return Array.from({ length: ITEM_COUNT }, (_, i) => {
    STREAMS.forEach((s, n) => { owed[n] += today[s.key] / today.total_weight_kg })
    const n = owed.indexOf(Math.max(...owed))
    owed[n] -= 1
    const picture = [i % 2 ? 'bottle' : 'paper', 'battery', 'bag'][n]
    return { key: STREAMS[n].key, picture }
  })
}

function Container({ stream, amount, share }) {
  const y = BRANCH_Y[stream.key]
  const level = 14 + 60 * share
  return (
    <g transform={`translate(826 ${y - 42})`}>
      <rect width="104" height="84" rx="6" fill="#fff" stroke={stream.color} strokeWidth="3" />
      <rect x="3" y={81 - level} width="98" height={level} rx="3" fill={stream.color} opacity=".85" style={{ transition: 'all .8s' }} />
      <text x="120" y="24" className="name">{stream.name}</text>
      <text x="120" y="51" className="amount">{kg(amount)}</text>
      <text x="120" y="73" className="note">{Math.round(share * 100)}% to {stream.where.toLowerCase()}</text>
    </g>
  )
}

function DockTruck({ color }) {
  return (
    <g transform="translate(24 150)">
      <g className="tipping"><rect x="50" y="8" width="118" height="62" rx="4" fill={color} stroke="#1b2420" strokeWidth="2" /></g>
      <rect x="4" y="72" width="166" height="7" rx="2" fill="#1b2420" />
      <path d="M46 72V26H26q-5 0-7 4L8 50q-3 4-3 8v14z" fill={color} stroke="#1b2420" strokeWidth="2" />
      <path d="M38 34H26q-2 0-3 2l-8 15h23z" fill="#e4f0f4" />
      {[30, 116, 146].map(x => <g key={x}><circle cx={x} cy="88" r="13" fill="#1b2420" /><circle cx={x} cy="88" r="5" fill="#c9d1cd" /></g>)}
    </g>
  )
}

function Arrival({ route }) {
  const driven = useTruckKm(route)
  if (!route) return 'All trucks are parked'
  return `${TRUCKS[route.truckId].name} is next, ${km(Math.max(route.km - driven, 0))} to go`
}

/** The yard at work: a truck tips its load, the belt carries it, the sorter splits it up. */
export default function SortingLine({ today }) {
  const { sim, routes, feed } = useLive()
  const svg = useRef(null)
  const [unloading, setUnloading] = useState(null)
  const working = sim.running && today.total_weight_kg > 0

  // SVG has its own clock, which can be held still while the simulation is paused
  useEffect(() => { svg.current[working ? 'unpauseAnimations' : 'pauseAnimations']() }, [working])

  const latest = feed.find(event => event.kind === 'unloaded')
  useEffect(() => {
    if (!latest || Date.now() - latest.at > UNLOADING_MS) return undefined
    setUnloading(latest)
    const timer = setTimeout(() => setUnloading(null), UNLOADING_MS)
    return () => clearTimeout(timer)
  }, [latest?.key])

  // Only regroup when the shares really change, otherwise items would jump
  const mix = STREAMS.map(s => Math.round(today[s.key] / (today.total_weight_kg || 1) * 10)).join()
  const items = useMemo(() => (today.total_weight_kg > 0 ? pickItems(today) : []), [mix])
  const nearest = Object.values(routes).sort((a, b) => a.km - b.km)[0]
  const truck = unloading && TRUCKS[unloading.truckId]

  return (
    <div className="scroll">
      <svg ref={svg} className={`sorting-line ${working ? 'working' : ''}`} viewBox="0 0 1100 392" role="img" aria-label="Waste moving through the yard">
        {STREAMS.map(s => <g key={s.key}><path d={branch(s.key)} className="belt" /><path d={branch(s.key)} className="slats" /></g>)}
        <path d={`M226 ${BELT_Y}H${SORTER_X}`} className="belt" />
        <path d={`M226 ${BELT_Y}H${SORTER_X}`} className="slats" />

        <g className="riding">
          {items.map((item, i) => (
            <g key={i}>
              <animateMotion dur={`${TRIP_SECONDS}s`} begin={`${-i * TRIP_SECONDS / ITEM_COUNT}s`} repeatCount="indefinite" path={fullPath(item.key)}
                calcMode="linear" keyTimes="0;0.52;1" keyPoints={`0;${sorterAt(item.key)};1`} />
              <g transform="translate(0 -13)">{PICTURES[item.picture]}</g>
            </g>
          ))}
        </g>

        {/* Sorter */}
        <g transform={`translate(${SORTER_X - 62} ${BELT_Y - 78})`}>
          <path d="M8 112V34Q8 8 34 8h56q26 0 26 26v78h-20V62H28v50z" fill="#1b2420" />
          <path d="M28 62h68v50H28z" fill="#ffd23f" opacity=".22" />
          <path d="M30 64v46" stroke="#ffd23f" strokeWidth="3"><animate attributeName="d" values="M30 64v46;M94 64v46;M30 64v46" dur="2.400s" repeatCount="indefinite" /></path>
          <g transform="translate(62 36)">
            <g>
              <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="5s" repeatCount="indefinite" />
              {[0, 45, 90, 135].map(a => <rect key={a} x="-4" y="-18" width="8" height="36" rx="2" fill="#ffd23f" transform={`rotate(${a})`} />)}
              <circle r="13" fill="#ffd23f" /><circle r="5.500" fill="#1b2420" />
            </g>
          </g>
          <text x="62" y="-8" textAnchor="middle" className="name">Sorter</text>
        </g>

        {/* Unloading dock */}
        <path d="M0 252H236" stroke="#c0c8c4" strokeWidth="3" />
        <path d="M206 208l30-14v58h-30z" fill="#c0c8c4" />
        <text x="8" y="296" className="name">{unloading ? `${truck.name} is unloading` : 'Unloading dock'}</text>
        <text x="8" y="319" className="note">{unloading ? kg(unloading.kg) : <Arrival route={nearest} />}</text>
        {unloading
          ? <g key={unloading.key} className="docking"><DockTruck color={truck.color} /></g>
          : nearest && <g opacity=".16"><DockTruck color={TRUCKS[nearest.truckId].color} /></g>}

        {STREAMS.map(s => <Container key={s.key} stream={s} amount={today[s.key]} share={today[s.key] / (today.total_weight_kg || 1)} />)}
      </svg>
    </div>
  )
}
