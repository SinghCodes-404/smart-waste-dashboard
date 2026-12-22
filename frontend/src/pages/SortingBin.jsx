import { useEffect, useRef, useState } from 'react'
import { useLive } from '../lib/live'
import { post } from '../lib/api'
import { pct } from '../lib/format'
import FillBar from '../components/FillBar'

const BIN_ID = 'BIN-07'

// The bin's loop: what it does, what its display says, and how long it takes
const STEPS = [
  { id: 'idle', text: 'Wait for an object', display: () => 'IDLE' },
  { id: 'capture', text: 'Take a picture', display: () => 'Capturing...', ms: 800 },
  { id: 'classify', text: 'Run the Edge Impulse classifier', display: () => 'Running NN...', ms: 1000 },
  { id: 'decide', text: 'Read the label', display: item => item.toUpperCase(), ms: 800 },
  { id: 'sort', text: 'Turn the servo to the right side', display: item => item.toUpperCase(), ms: 2000 },
  { id: 'reset', text: 'Wait 2 seconds, then turn back to 90°', display: () => 'Resetting...', ms: 1000 },
]

const PICTURES = {
  paper: <svg viewBox="0 0 32 32"><path d="M7 3h13l6 6v20H7z" fill="#fff" stroke="#1b2420" strokeWidth="2" /><path d="M20 3v6h6M11 15h11M11 20h11M11 25h7" fill="none" stroke="#1b2420" strokeWidth="2" /></svg>,
  battery: <svg viewBox="0 0 32 32"><path d="M13 2h6v4h-6z" fill="#1b2420" /><rect x="9" y="6" width="14" height="24" rx="2.500" fill="#c8501e" stroke="#1b2420" strokeWidth="2" /><path d="M13 13h6M16 10v6M13 24h6" stroke="#fff" strokeWidth="2" /></svg>,
}

function Prototype({ step, item }) {
  const sorting = step.id === 'sort'
  const side = item === 'paper' ? 'left' : 'right'
  const visible = item && step.id !== 'idle' && step.id !== 'reset'
  return (
    <div className="prototype">
      <div className="display" role="status">{step.display(item)}</div>
      <div className="rig">
        {visible && <span className={`item ${sorting ? side : ''}`}>{PICTURES[item]}</span>}
        <div className={`lid ${sorting ? side : ''}`}><span>Servo</span></div>
        <div className="half" style={{ borderColor: '#1c7c54' }}>Dry waste<small>0°</small></div>
        <div className="half" style={{ borderColor: '#c8501e' }}>E-waste<small>180°</small></div>
      </div>
    </div>
  )
}

export default function SortingBin() {
  const { binById } = useLive()
  const [step, setStep] = useState(STEPS[0])
  const [item, setItem] = useState(null)
  const [counts, setCounts] = useState({ paper: 0, battery: 0 })
  const [problem, setProblem] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const fill = binById[BIN_ID]?.current_fill_pct ?? 0
  const busy = step.id !== 'idle'

  const count = async label => {
    try {
      await post(`/bins/${BIN_ID}/event`, { label, source: 'simulator' })
      setCounts(before => ({ ...before, [label]: before[label] + 1 }))
    } catch { setProblem(true) }
  }

  const place = async label => {
    setItem(label)
    setProblem(false)
    for (const next of STEPS.slice(1)) {
      setStep(next)
      if (next.id === 'sort') count(label)
      await new Promise(resolve => { timer.current = setTimeout(resolve, next.ms) })
    }
    setStep(STEPS[0])
  }

  return (
    <main className="page">
      <h1>Sorting bin</h1>
      <p className="lead">
        This is how the prototype bin at Sector 17 Plaza sorts one item at a time. It is an animation, no real device is
        connected. Each item you place also fills that bin on the map, and a truck comes when it gets full.
      </p>
      <section className="sorting">
        <div>
          <div className="place">
            <button className="button primary" disabled={busy} onClick={() => place('paper')}>Place paper</button>
            <button className="button primary" disabled={busy} onClick={() => place('battery')}>Place battery</button>
          </div>
          <Prototype step={step} item={item} />
        </div>
        <div>
          <h2>What the bin is doing</h2>
          <ol className="steps">
            {STEPS.map(s => <li key={s.id} aria-current={s === step ? 'step' : undefined}>{s.text}</li>)}
          </ol>
          <h2>Bin at Sector 17 Plaza</h2>
          <div className="row"><FillBar value={fill} /><b>{pct(fill)} full</b></div>
          <p className="muted">Placed now: {counts.paper} paper, {counts.battery} {counts.battery === 1 ? 'battery' : 'batteries'}</p>
          {problem && <p className="lost" role="alert">The server did not answer, so the last item was not counted.</p>}
        </div>
      </section>
    </main>
  )
}
