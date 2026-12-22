import { useEffect, useRef, useState } from 'react'

/** Counts up to a new value instead of jumping there. */
function useCounted(value) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    let frame
    let start
    const begin = from.current
    const step = now => {
      start ??= now
      const t = Math.min((now - start) / 700, 1)
      from.current = begin + (value - begin) * (1 - (1 - t) ** 3)
      setShown(from.current)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return shown
}

function Figure({ name, value, show = Math.round, note }) {
  return (
    <div>
      <span className="muted">{name}</span>
      <strong>{show(useCounted(value))}</strong>
      <small className="muted">{note}</small>
    </div>
  )
}

/** A row of the page's most important numbers. */
export default function Figures({ items }) {
  return <div className="figures">{items.map(item => <Figure key={item.name} {...item} />)}</div>
}
