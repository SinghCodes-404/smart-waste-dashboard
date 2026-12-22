import { fillColor } from '../lib/format'

export default function FillBar({ value, color = fillColor(value) }) {
  return <span className="bar"><i style={{ width: `${Math.min(value, 100)}%`, background: color }} /></span>
}
