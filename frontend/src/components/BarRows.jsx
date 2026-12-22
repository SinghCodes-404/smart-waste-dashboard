/** Horizontal bars with their name and value written out. */
export default function BarRows({ rows, max = Math.max(...rows.map(r => r.value)) }) {
  return (
    <div className="bar-rows">
      {rows.map(({ name, note, value, label, color = '#1c7c54' }) => (
        <div key={name}>
          <span>{name}{note && <small className="muted"> {note}</small>}</span>
          <span className="bar"><i style={{ width: `${max ? value / max * 100 : 0}%`, background: color }} /></span>
          <b>{label}</b>
        </div>
      ))}
    </div>
  )
}
