import { useData } from '../lib/useData'
import { kg } from '../lib/format'
import BarRows from '../components/BarRows'

const STREAMS = [
  { key: 'dry_waste_kg', name: 'Dry waste', where: 'Paper and plastic, to recycling', color: '#1c7c54' },
  { key: 'ewaste_kg', name: 'E-waste', where: 'Batteries, to an e-waste recycler', color: '#c8501e' },
  { key: 'landfill_kg', name: 'Everything else', where: 'To landfill', color: '#6b7671' },
]
const TYPES = { paper: 'Paper', plastic: 'Plastic', battery: 'Batteries', other: 'Other', pencap: 'Pen caps' }

export default function Yard() {
  const today = useData('/yard/today')
  const mix = useData('/yard/composition')
  if (!today || !mix) return <main className="page" />

  const total = today.total_weight_kg
  return (
    <main className="page">
      <h1>Dadu Majra Yard</h1>
      <section>
        <h2>Unloaded today</h2>
        {total > 0 ? (
          <>
            <p className="big">{kg(total)} <span className="muted">from {today.routes_completed} {today.routes_completed === 1 ? 'trip' : 'trips'}</span></p>
            <div className="split" aria-hidden="true">
              {STREAMS.filter(s => today[s.key] > 0).map(s => <i key={s.key} style={{ flexGrow: today[s.key], background: s.color }} />)}
            </div>
            <div className="streams">
              {STREAMS.map(s => (
                <div key={s.key}>
                  <span><i className="dot" style={{ background: s.color }} />{s.name}</span>
                  <b>{kg(today[s.key])}</b>
                  <small className="muted">{Math.round(today[s.key] / total * 100)}%. {s.where}</small>
                </div>
              ))}
            </div>
          </>
        ) : <p className="muted">Nothing yet. The first truck back at the yard shows up here.</p>}
      </section>
      <section>
        <h2>What people throw away</h2>
        <p className="muted">Items put in bins over the last 7 days</p>
        <BarRows rows={mix.breakdown.map(({ label, count, pct }) => ({ name: TYPES[label] ?? label, value: count, label: `${count.toLocaleString('en-IN')} (${Math.round(pct)}%)` }))} />
      </section>
    </main>
  )
}
