const DISPLAY = {
  idle:    () => 'IDLE',
  capture: () => 'Capturing...',
  infer:   () => 'Running NN...',
  decide:  item => item.toUpperCase(),
  sort:    item => item.toUpperCase(),
  reset:   () => 'Resetting...',
}

const BINS = [
  { item: 'paper',   name: 'Dry waste', angle: '0°',   color: '#22c55e' },
  { item: 'battery', name: 'E-waste',   angle: '180°', color: '#ef4444' },
]

/** The two-compartment prototype: a display, a servo lid that tips left or right, and two bins. */
export default function SortingBin({ step, item }) {
  const dropping = step === 'sort'
  const toLeft = item === 'paper'
  const lidAngle = dropping ? (toLeft ? -45 : 45) : 0
  const showItem = item && step !== 'idle' && step !== 'reset'

  return (
    <div className="flex flex-col items-center gap-10">
      <div className="w-52 px-4 py-2.5 rounded bg-black border-2 border-slate-600 text-center font-mono text-sm text-cyan-300"
           role="status">
        {DISPLAY[step](item ?? '')}
      </div>

      <div className="relative w-64 h-52 flex justify-between items-end">
        {showItem && (
          <span className="absolute z-20 text-2xl -translate-x-1/2"
                style={{
                  top: dropping ? 105 : -36,
                  left: dropping ? (toLeft ? '22%' : '78%') : '50%',
                  transition: 'top 0.5s ease-in, left 0.5s ease-in',
                }}>
            {item === 'paper' ? '📄' : '🔋'}
          </span>
        )}

        <div className="absolute z-10 top-0 left-1/2 w-48 h-2 rounded bg-amber-300"
             style={{ transform: `translateX(-50%) rotate(${lidAngle}deg)`, transition: 'transform 0.5s ease-in-out' }}>
          <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 px-2 rounded-full bg-slate-200 text-slate-900 text-[10px] font-medium">
            Servo
          </span>
        </div>

        {BINS.map(b => (
          <div key={b.item}
               className="w-[118px] h-40 rounded-b-lg bg-slate-700/70 flex flex-col items-center justify-end pb-3 text-sm font-semibold text-slate-100"
               style={{ borderTop: `4px solid ${b.color}` }}>
            {b.name}
            <span className="text-xs font-normal text-slate-400">{b.angle}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
