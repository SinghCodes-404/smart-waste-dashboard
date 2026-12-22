import { useLive } from '../lib/live'
import { useData } from '../lib/useData'
import { duration, fillColor, pct, placeName } from '../lib/format'
import BarRows from '../components/BarRows'
import FillBar from '../components/FillBar'

const AREAS = { commercial: 'Shops and offices', residential: 'Homes', industrial: 'Industry', university: 'University' }
const day = (iso, options) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', options)

function DailyItems({ data }) {
  const max = Math.max(...data.map(d => d.count))
  return (
    <div className="columns">
      {data.map(({ date, count }, i) => (
        <div key={date} title={`${day(date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${count} items`}>
          <b>{count.toLocaleString('en-IN')}</b>
          <i style={{ height: `${count / max * 100}%` }} />
          <span className="muted">{i === data.length - 1 ? 'Today' : day(date, { weekday: 'short', day: 'numeric' })}</span>
        </div>
      ))}
    </div>
  )
}

export default function Trends() {
  const { binById } = useLive()
  const daily = useData('/analytics/daily?days=7')
  const zones = useData('/analytics/zones')
  const forecast = useData('/analytics/forecast')
  if (!daily || !zones || !forecast) return <main className="page" />

  const soonest = [...forecast].sort((a, b) => a.estimated_hours_to_full - b.estimated_hours_to_full)
  return (
    <main className="page">
      <h1>Trends</h1>
      <section>
        <h2>Items thrown away per day</h2>
        <p className="muted">Earlier days are sample data. Today counts up while the simulation runs.</p>
        <DailyItems data={daily.data} />
      </section>
      <section>
        <h2>How full bins are, by area</h2>
        <BarRows max={100} rows={zones.map(z => ({
          name: AREAS[z.zone], note: `${z.bins} bins`, value: z.avg_fill_pct, label: pct(z.avg_fill_pct), color: fillColor(z.avg_fill_pct),
        }))} />
      </section>
      <section>
        <h2>Next bins to fill up</h2>
        <p className="muted">In simulated time, if no truck comes first</p>
        <div className="scroll">
          <table>
            <thead><tr><th>Bin</th><th>Area</th><th>Fill</th><th>Full in</th></tr></thead>
            <tbody>
              {soonest.map(b => (
                <tr key={b.bin_id}>
                  <td><b>{placeName(binById[b.bin_id] ?? b)}</b></td>
                  <td>{AREAS[b.zone]}</td>
                  <td className="fill-cell"><FillBar value={b.current_fill_pct} />{pct(b.current_fill_pct)}</td>
                  <td>{b.bin_id === 'BIN-07' ? 'Filled by hand' : duration(b.estimated_hours_to_full)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}
