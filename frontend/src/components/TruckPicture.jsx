/** The truck from the side, with its load drawn inside. The wheels turn while it drives. */
export default function TruckPicture({ color, letter, loadPct, driving }) {
  const height = 46 * Math.min(loadPct, 100) / 100
  return (
    <svg className={driving ? 'truck-picture driving' : 'truck-picture'} viewBox="0 0 150 82" role="img" aria-label={`${Math.round(loadPct)}% loaded`}>
      <rect x="4" y="60" width="140" height="6" rx="2" fill="#1b2420" />
      <rect x="6" y="10" width="94" height="50" rx="4" fill="#fff" stroke={color} strokeWidth="4" />
      <rect x="8" y={58 - height} width="90" height={height} fill={color} opacity=".85" style={{ transition: 'all .6s' }} />
      <path d="M104 60V24h22q4 0 6 4l10 16q2 3 2 6v10z" fill={color} />
      <path d="M111 30h14q2 0 3 2l7 12h-24z" fill="#e4f0f4" />
      <text x="53" y="42" textAnchor="middle" fontSize="22" fontWeight="700" fill="#1b2420">{letter}</text>
      {[28, 78, 122].map(x => (
        <g key={x} transform={`translate(${x} 67)`}>
          <g className="wheel">
            <circle r="11" fill="#1b2420" /><circle r="5" fill="#c9d1cd" />
            <path d="M-4.500 0h9M0-4.500v9" stroke="#1b2420" strokeWidth="1.600" />
          </g>
        </g>
      ))}
    </svg>
  )
}
