import { FULL_PCT, fillColor, pct, placeName } from '../lib/format'

/** Every bin as a column, grouped by the kind of area it stands in. */
export default function BinLevels({ bins, areas }) {
  return (
    <div className="scroll">
      <div className="levels">
        {Object.entries(areas).map(([zone, name]) => {
          const group = bins.filter(b => b.zone === zone)
          const average = group.reduce((sum, b) => sum + b.current_fill_pct, 0) / (group.length || 1)
          return (
            <div key={zone} style={{ flexGrow: group.length }}>
              <p><b>{name}</b> <span className="muted">{pct(average)}</span></p>
              <div className="level-group">
                <i className="limit" style={{ bottom: `${FULL_PCT}%` }} />
                {group.map(bin => (
                  <div key={bin.id} className="level" title={`${placeName(bin)}: ${pct(bin.current_fill_pct)} full`}>
                    <u style={{ height: `${bin.current_fill_pct}%`, background: fillColor(bin.current_fill_pct) }} />
                    <b style={{ bottom: `${bin.current_fill_pct}%` }}>{Math.round(bin.current_fill_pct)}</b>
                  </div>
                ))}
              </div>
              <div className="level-names">{group.map(bin => <span key={bin.id}>{placeName(bin)}</span>)}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
