import { STREAMS, kg } from '../lib/format'

const dayName = (iso, options) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', options)

/** Kg per day, split by where it went. The numbers are in the tooltip and above each bar. */
export default function StackedDays({ days }) {
  const total = day => STREAMS.reduce((sum, s) => sum + day[s.key], 0)
  const max = Math.max(...days.map(total), 1)
  return (
    <>
      <div className="legend">{STREAMS.map(s => <span key={s.key}><i className="dot" style={{ background: s.color }} />{s.name}</span>)}</div>
      <div className="columns">
        {days.map((day, i) => (
          <div key={day.date} title={`${dayName(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}\n${STREAMS.map(s => `${s.name}: ${kg(day[s.key])}`).join('\n')}`}>
            <b>{kg(total(day))}</b>
            <div className="stack" style={{ height: `${total(day) / max * 100}%` }}>
              {[...STREAMS].reverse().filter(s => day[s.key] > 0).map(s => <u key={s.key} style={{ flexGrow: day[s.key], background: s.color }} />)}
            </div>
            <span className="muted">{i === days.length - 1 ? 'Today' : dayName(day.date, { weekday: 'short', day: 'numeric' })}</span>
          </div>
        ))}
      </div>
    </>
  )
}
