import { useEffect, useState } from 'react'
import { get } from './api'

/** Fetches a path now and again every few seconds. Null until the first answer. */
export function useData(path, everyMs = 4000) {
  const [data, setData] = useState(null)
  useEffect(() => {
    let gone = false
    const load = () => get(path).then(answer => { if (!gone) setData(answer) }).catch(console.error)
    load()
    const timer = setInterval(load, everyMs)
    return () => { gone = true; clearInterval(timer) }
  }, [path, everyMs])
  return data
}
