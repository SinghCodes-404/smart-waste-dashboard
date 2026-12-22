import { useEffect, useRef, useState } from 'react'

const HEIGHT = 290
const EDGE = { top: 64, right: 16, bottom: 30, left: 40 }
const COLOR = '#1c7c54'

export const hourName = hour => `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`

/** Round steps for the scale, so it reads 0, 20, 40 and not 0, 17, 34. */
function scaleSteps(max) {
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map(n => n * power).find(n => n >= rough)
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

/** A soft curve that passes through every point and never bulges past them. */
function curve(points) {
  return points.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`
    const [px, py] = points[i - 1]
    const middle = (px + x) / 2
    return `C${middle} ${py} ${middle} ${y} ${x} ${y}`
  }).join('')
}

/** Average items per hour of the day, with the current hour marked. */
export default function HourChart({ hours }) {
  const box = useRef(null)
  const [width, setWidth] = useState(0)
  const [hovered, setHovered] = useState(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const steps = scaleSteps(Math.max(...hours.map(h => h.items), 1))
  const right = width - EDGE.right
  const bottom = HEIGHT - EDGE.bottom
  const x = hour => EDGE.left + hour / 23 * (right - EDGE.left)
  const y = items => bottom - items / steps.at(-1) * (bottom - EDGE.top)
  const path = curve(hours.map(h => [x(h.hour), y(h.items)]))
  const now = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })) % 24
  const shown = hours[hovered ?? now]

  const move = event => {
    const position = event.clientX - box.current.getBoundingClientRect().left
    setHovered(Math.min(23, Math.max(0, Math.round((position - EDGE.left) / (right - EDGE.left) * 23))))
  }

  return (
    <div ref={box} className="hour-chart" style={{ height: HEIGHT }} onPointerMove={move} onPointerLeave={() => setHovered(null)}>
      {width > 0 && (
        <>
          <svg width={width} height={HEIGHT} role="img" aria-label="Items thrown away in each hour of the day">
            {steps.map(step => (
              <g key={step}>
                <path d={`M${EDGE.left} ${y(step)}H${right}`} className={step ? 'grid' : 'grid base'} />
                <text x={EDGE.left - 10} y={y(step) + 4} textAnchor="end">{step}</text>
              </g>
            ))}
            {(width < 480 ? [0, 6, 12, 18] : [0, 4, 8, 12, 16, 20]).map(hour => <text key={hour} x={x(hour)} y={HEIGHT - 8} textAnchor={hour ? 'middle' : 'start'}>{hourName(hour)}</text>)}
            <path d={`${path}L${x(23)} ${bottom}L${x(0)} ${bottom}Z`} fill={COLOR} opacity=".14" />
            <path d={path} fill="none" stroke={COLOR} strokeWidth="2.500" />
            <path d={`M${x(shown.hour)} 6V${bottom}`} className="pointer" />
            <circle cx={x(shown.hour)} cy={y(shown.items)} r="5.500" fill={COLOR} stroke="#fff" strokeWidth="2.500" />
          </svg>
          <div className={shown.hour > 17 ? 'chart-tip left' : 'chart-tip'} style={{ left: x(shown.hour) }}>
            <b>{Math.round(shown.items)} items</b>
            <span>{hovered === null ? 'Around now' : `${hourName(shown.hour)} to ${hourName(shown.hour + 1)}`}</span>
          </div>
        </>
      )}
    </div>
  )
}
