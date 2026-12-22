import { useEffect, useRef, useState } from 'react'
import { Radio } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import SortingBin from '../components/EdgeNode/SortingBin'
import SortingSteps from '../components/EdgeNode/SortingSteps'
import DeviceInfoCard from '../components/EdgeNode/DeviceInfoCard'
import DetectionLog from '../components/EdgeNode/DetectionLog'
import SessionStats from '../components/EdgeNode/SessionStats'

const BIN_ID = 'BIN-07'

// Each step of the bin's loop and how long it stays on screen
const LOOP = [['capture', 800], ['infer', 1000], ['decide', 800], ['sort', 2000], ['reset', 1000]]

export default function EdgeNode() {
  const { state } = useApp()
  const { post } = useApi()
  const [step, setStep] = useState('idle')
  const [item, setItem] = useState(null)
  const [log, setLog] = useState([])
  const [error, setError] = useState(null)
  const timer = useRef(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; clearTimeout(timer.current) }
  }, [])

  const fillPct = state.bins.find(b => b.id === BIN_ID)?.current_fill_pct ?? 0
  const busy = step !== 'idle'

  const sendEvent = async (label) => {
    try {
      await post(`/bins/${BIN_ID}/event`, { label, source: 'simulator' })
      if (mounted.current) setLog(prev => [{ label, timestamp: new Date() }, ...prev])
    } catch {
      if (mounted.current) setError('Could not reach the server, so this item was not counted.')
    }
  }

  const placeItem = async (label) => {
    if (busy) return
    setItem(label)
    setError(null)
    for (const [name, ms] of LOOP) {
      setStep(name)
      if (name === 'sort') sendEvent(label)
      await new Promise(resolve => { timer.current = setTimeout(resolve, ms) })
    }
    setStep('idle')
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="shrink-0 flex items-center justify-between px-6 pt-4 pb-3">
        <div>
          <h1 className="text-base font-semibold text-white flex items-center gap-2">
            <Radio size={15} className="text-blue-400" />
            Edge Node
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            How the prototype bin (BIN-07, Sector 17 Plaza) sorts one item at a time
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-lg text-xs bg-amber-500/10 border border-amber-500/20 text-amber-300">
          Simulated, no device connected
        </span>
      </div>

      <div className="flex-1 grid lg:grid-cols-[3fr_2fr] gap-4 px-6 pb-4 min-h-0">
        <div className="glass-card p-6 grid md:grid-cols-2 gap-8 items-center">
          <div className="flex flex-col items-center gap-8">
            <div className="flex gap-3">
              {[['paper', 'Place paper'], ['battery', 'Place battery']].map(([label, text]) => (
                <button key={label} onClick={() => placeItem(label)} disabled={busy}
                        className="px-4 py-2.5 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                  {text}
                </button>
              ))}
            </div>
            <SortingBin step={step} item={item} />
            {error && <p className="text-xs text-red-400" role="alert">{error}</p>}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-200 mb-3">What the bin is doing</h2>
            <SortingSteps step={step} />
          </div>
        </div>

        <div className="flex flex-col gap-3 min-h-0">
          <DeviceInfoCard fillPct={fillPct} />
          <SessionStats log={log} fillPct={fillPct} />
          <DetectionLog events={log} />
        </div>
      </div>
    </div>
  )
}
