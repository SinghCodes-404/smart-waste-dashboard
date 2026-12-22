import { useState } from 'react'
import { useLive } from '../lib/live'

const ANSWERS = {
  ok: 'Trucks are leaving the yard.',
  nothing_to_dispatch: 'No bin is over 70% without a truck on its way.',
  no_free_truck: 'All the right trucks are out. The bins stay in the queue.',
}

export default function SendTrucks() {
  const { sendTrucks } = useLive()
  const [answer, setAnswer] = useState('')

  const send = async () => {
    try { setAnswer(ANSWERS[(await sendTrucks()).status]) } catch { setAnswer('That did not work. Is the server running?') }
  }
  return (
    <div className="send">
      <button className="button" onClick={send}>Send trucks now</button>
      <span className="muted" role="status">{answer}</span>
    </div>
  )
}
