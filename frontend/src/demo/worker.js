// Python in a worker, so that the simulation never slows down the map.
const python = start()

async function start() {
  const base = new URL('/python/', self.location.origin).href
  const [{ loadPyodide }, app] = await Promise.all([
    import(/* @vite-ignore */ `${base}pyodide.mjs`),
    fetch(`${base}app.json`).then(r => r.json()),
  ])
  const py = await loadPyodide({ indexURL: base, stdout: () => {} })
  await py.loadPackage(app.libraries.map(file => base + file), { messageCallback: () => {} })
  for (const [path, text] of Object.entries(app.code)) {
    const full = `/app/${path}`
    py.FS.mkdirTree(full.slice(0, full.lastIndexOf('/')))
    py.FS.writeFile(full, text)
  }
  py.runPython("import sys; sys.path.insert(0, '/app')")
  const demo = py.pyimport('waste_demo')
  await demo.start(text => self.postMessage({ live: text }))
  self.postMessage({ ready: true })
  return { py, demo }
}
python.catch(error => self.postMessage({ failed: String(error?.message ?? error) }))

self.onmessage = async ({ data: { id, method, url, headers, body } }) => {
  try {
    const { py, demo } = await python
    const answer = await demo.request(
      method, url, py.toPy(headers), py.toPy(new TextEncoder().encode(body)).tobytes(),
    )
    const [status, answerHeaders, bytes] = answer.toJs()
    answer.destroy()
    self.postMessage({ id, result: { status, headers: answerHeaders, body: bytes } })
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) })
  }
}
