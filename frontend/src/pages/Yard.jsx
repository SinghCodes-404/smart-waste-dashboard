import { useData } from '../lib/useData'
import { STREAMS, TRUCKS, clock, kg, plural } from '../lib/format'
import BarRows from '../components/BarRows'
import Figures from '../components/Figures'
import SortingLine from '../components/SortingLine'
import StackedDays from '../components/StackedDays'

const TYPES = { paper: 'Paper', plastic: 'Plastic', battery: 'Batteries', other: 'Other', pencap: 'Pen caps' }

function Delivery({ trip }) {
  return (
    <tr>
      <td><i className="dot" style={{ background: TRUCKS[trip.truck_id].color }} /><b>{TRUCKS[trip.truck_id].name}</b></td>
      <td>{clock(trip.completed_at)}</td>
      <td className="mix" title={STREAMS.map(s => `${s.name}: ${kg(trip[s.key])}`).join('\n')}>
        <div className="split">{STREAMS.filter(s => trip[s.key] > 0).map(s => <i key={s.key} style={{ flexGrow: trip[s.key], background: s.color }} />)}</div>
      </td>
      <td className="number">{kg(trip.weight_kg)}</td>
    </tr>
  )
}

export default function Yard() {
  const today = useData('/yard/today', 2000)
  const days = useData('/yard/daily')
  const mix = useData('/yard/composition')
  const history = useData('/dispatch/history?limit=7', 2000)
  if (!today || !days || !mix || !history) return <main className="page wide" />

  const week = days.reduce((sum, day) => sum + STREAMS.reduce((s, { key }) => s + day[key], 0), 0)
  const recycled = today.dry_waste_kg + today.ewaste_kg
  return (
    <main className="page wide">
      <div className="row title"><h1>Dadu Majra Yard</h1></div>
      <Figures items={[
        { name: 'Unloaded today', value: today.total_weight_kg, show: kg, note: `from ${plural(today.routes_completed, 'trip')}` },
        { name: 'Recycled today', value: recycled, show: kg, note: 'Dry waste and e-waste' },
        { name: 'Kept out of landfill', value: today.total_weight_kg ? recycled / today.total_weight_kg * 100 : 0, show: v => `${Math.round(v)}%`, note: `${kg(today.landfill_kg)} went to landfill` },
        { name: 'Last 7 days', value: week, show: kg, note: `${kg(week / 7)} a day` },
      ]} />

      <section>
        <SortingLine today={today} />
      </section>

      <div className="two">
        <section>
          <h2>Unloaded per day</h2>
          <StackedDays days={days} />
        </section>
        <section>
          <h2>Latest deliveries</h2>
          <div className="scroll">
            <table>
              <thead><tr><th>Truck</th><th>Arrived</th><th>What it brought</th><th className="number">Weight</th></tr></thead>
              <tbody>{history.routes.map(trip => <Delivery key={trip.id} trip={trip} />)}</tbody>
            </table>
          </div>
        </section>
      </div>

      <section>
        <h2>What people throw away</h2>
        <p className="muted">Items put in bins over the last 7 days</p>
        <BarRows rows={mix.breakdown.map(({ label, count, pct }) => ({ name: TYPES[label] ?? label, value: count, label: `${count.toLocaleString('en-IN')} (${Math.round(pct)}%)` }))} />
      </section>
      <p className="muted">Trips from before you pressed Start over are sample data.</p>
    </main>
  )
}
