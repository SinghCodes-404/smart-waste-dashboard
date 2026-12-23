import { useState } from 'react'
import { NavLink } from 'react-router'
import { DEMO } from '../lib/api'
import { useLive } from '../lib/live'

const PAGES = [['/', 'Map'], ['/trucks', 'Trucks'], ['/yard', 'Yard'], ['/trends', 'Trends'], ['/sorting-bin', 'Sorting bin']]
const SPEEDS = [1, 5, 20, 50]
const STATUS = {
  lost: 'Connection lost, trying again',
  failed: "The demo couldn't start, try reloading",
  ...(DEMO && { connecting: 'Starting the simulation, a few seconds' }),
}

export default function Header() {
  const { sim, connection, start, pause, setSpeed, startOver } = useLive()
  const [busy, setBusy] = useState(false)

  const run = action => async () => {
    setBusy(true)
    try { await action() } catch (error) { console.error(error) } finally { setBusy(false) }
  }

  return (
    <header className="header">
      <strong className="brand">Chandigarh Waste</strong>
      <nav>
        {PAGES.map(([to, name]) => <NavLink key={to} to={to} end>{name}</NavLink>)}
      </nav>
      <div className="controls">
        <span className={connection === 'lost' || connection === 'failed' ? 'lost' : 'muted'} role="status">
          {STATUS[connection] ?? 'Simulated data'}
        </span>
        <div className="speeds" role="group" aria-label="Simulation speed">
          {SPEEDS.map(speed => (
            <button key={speed} aria-pressed={sim.speed_multiplier === speed} disabled={busy} onClick={run(() => setSpeed(speed))}>
              {speed}x
            </button>
          ))}
        </div>
        <button className="button" disabled={busy} onClick={run(startOver)}>Start over</button>
        <button className={sim.running ? 'button' : 'button primary'} disabled={busy} onClick={run(sim.running ? pause : start)}>
          {sim.running ? 'Pause' : 'Start'}
        </button>
      </div>
    </header>
  )
}
