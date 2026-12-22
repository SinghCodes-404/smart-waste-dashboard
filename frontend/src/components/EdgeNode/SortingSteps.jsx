const STEPS = [
  { id: 'idle',    text: 'Wait for an object' },
  { id: 'capture', text: 'Take a picture' },
  { id: 'infer',   text: 'Run the Edge Impulse classifier' },
  { id: 'decide',  text: 'Read the label' },
  { id: 'sort',    text: 'Turn the servo to the right bin' },
  { id: 'reset',   text: 'Wait 2 s, turn back to 90°' },
]

export default function SortingSteps({ step }) {
  return (
    <ol className="space-y-2">
      {STEPS.map(({ id, text }, i) => (
        <li key={id} aria-current={id === step ? 'step' : undefined}
            className={`px-3 py-2.5 rounded-lg border-l-4 text-sm transition-all duration-300 ${
              id === step
                ? 'translate-x-2 border-blue-400 bg-slate-700/80 text-white'
                : 'border-transparent bg-slate-800/60 text-slate-400'
            }`}>
          {i + 1}. {text}
        </li>
      ))}
    </ol>
  )
}
