import { useLive } from '../lib/live'
import { useData } from '../lib/useData'
import { FULL_PCT, duration, pct, placeName, plural } from '../lib/format'
import BinLevels from '../components/BinLevels'
import Figures from '../components/Figures'
import FillBar from '../components/FillBar'
import HourChart, { hourName } from '../components/HourChart'

const AREAS = { commercial: 'Shops and offices', residential: 'Homes', industrial: 'Industry', university: 'University' }
const day = (iso, options) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', options)
const whole = value => Math.round(value).toLocaleString('en-IN')

function DailyItems({ data }) {
  const max = Math.max(...data.map(d => d.count))
  return (
    <div className="columns">
      {data.map(({ date, count }) => (
        <div key={date} title={`${day(date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${count} items`}>
          <b>{whole(count)}</b>
          <i style={{ height: `${count / max * 100}%` }} />
          <span className="muted">{day(date, { weekday: 'short', day: 'numeric' })}</span>
        </div>
      ))}
    </div>
  )
}

export default function Trends() {
  const { bins, binById } = useLive()
  const daily = useData('/analytics/daily', 60000)
  const hours = useData('/analytics/hourly', 60000)
  const forecast = useData('/analytics/forecast')
  const summary = useData('/analytics/summary', 2000)
  if (!daily || !hours || !forecast || !summary || !bins.length) return <main className="page wide" />

  const average = daily.data.reduce((sum, d) => sum + d.count, 0) / daily.data.length
  const busiest = hours.reduce((a, b) => (b.items > a.items ? b : a))
  const full = bins.filter(b => b.current_fill_pct >= FULL_PCT).length
  const soonest = forecast.filter(b => !binById[b.bin_id]?.is_hardware)
    .sort((a, b) => a.estimated_hours_to_full - b.estimated_hours_to_full).slice(0, 6)

  return (
    <main className="page wide trends">
      <div className="row title"><h1>Trends</h1></div>
      <Figures items={[
        { name: 'Items today', value: summary.items_today, show: whole, note: 'Grows with the simulation speed' },
        { name: 'On a normal day', value: average, show: whole, note: 'Average of the last 7 days' },
        { name: 'Average fill', value: summary.avg_fill_pct, show: pct, note: `across ${plural(bins.length, 'bin')}` },
        { name: 'Full bins', value: full, note: `${FULL_PCT}% or more` },
      ]} />

      <section className="panel">
        <div className="row">
          <h2>Busiest times of day</h2>
          <span className="muted">Items per hour, average of the last 7 days</span>
        </div>
        <HourChart hours={hours} />
        <p className="muted">Most items are thrown away between {hourName(busiest.hour)} and {hourName(busiest.hour + 1)}.</p>
      </section>

      <section className="panel">
        <div className="row">
          <h2>How full every bin is now</h2>
          <span className="muted"><i className="dash" />Trucks are called at {FULL_PCT}%</span>
        </div>
        <BinLevels bins={bins} areas={AREAS} />
      </section>

      <div className="panels">
        <section className="panel">
          <div className="row"><h2>Items per day</h2><span className="muted">Last 7 days</span></div>
          <DailyItems data={daily.data} />
        </section>
        <section className="panel">
          <div className="row"><h2>Next bins to fill up</h2><span className="muted">In simulated time</span></div>
          <ul className="soon">
            {soonest.map(b => (
              <li key={b.bin_id}>
                <span>{placeName(binById[b.bin_id])}</span>
                <FillBar value={b.current_fill_pct} />
                <b>{duration(b.estimated_hours_to_full)}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="muted">The past days are sample data.</p>
    </main>
  )
}
