/**
 * Gets the Python side of the online demo ready, after `vite build --mode demo`.
 *
 * The demo has no server: the browser runs the backend itself, with
 * Pyodide (Python compiled to WebAssembly). This puts Python, the few libraries
 * the backend needs and its own code next to the built pages, in dist/python.
 */
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB = fileURLToPath(new URL('..', import.meta.url))
const OUT = path.join(WEB, 'dist/python')
const PYODIDE = path.join(WEB, 'node_modules/pyodide')

/** By their names in pyodide-lock.json, which also has their checksums. */
const LIBRARIES = [
  'typing-extensions',
  'typing-inspection',
  'annotated-types',
  'annotated-doc',
  'pydantic-core',
  'pydantic',
  'idna',
  'sniffio',
  'anyio',
  'starlette',
  'fastapi',
  'sqlalchemy',
]

await mkdir(OUT, { recursive: true })
for (const file of [
  'pyodide.mjs',
  'pyodide.asm.mjs',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
])
  await cp(path.join(PYODIDE, file), path.join(OUT, file))

const lock = JSON.parse(
  await readFile(path.join(PYODIDE, 'pyodide-lock.json'), 'utf8'),
)
const { version } = JSON.parse(
  await readFile(path.join(PYODIDE, 'package.json'), 'utf8'),
)
// PYODIDE_FILES can name a folder with an unpacked Pyodide release instead.
const local = process.env.PYODIDE_FILES
const libraries = await Promise.all(
  LIBRARIES.map(async (name) => {
    const { file_name, sha256 } = lock.packages[name]
    const data = local
      ? await readFile(path.join(local, file_name))
      : await download(
          `https://cdn.jsdelivr.net/pyodide/v${version}/full/${file_name}`,
        )
    if (createHash('sha256').update(data).digest('hex') !== sha256)
      throw new Error(`${file_name} is not the file Pyodide published`)
    await writeFile(path.join(OUT, file_name), data)
    return file_name
  }),
)

const code = {}
const backend = path.join(WEB, '../backend')
for (const folder of ['.', 'routes', 'services'])
  for (const name of await readdir(path.join(backend, folder)))
    if (name.endsWith('.py'))
      code[path.posix.join(folder, name)] = await readFile(
        path.join(backend, folder, name),
        'utf8',
      )
code['data/road_network.json'] = await readFile(
  path.join(backend, 'data/road_network.json'),
  'utf8',
)
for (const name of ['bridge.py', 'waste_demo.py'])
  code[name] = await readFile(path.join(WEB, 'demo', name), 'utf8')
await writeFile(
  path.join(OUT, 'app.json'),
  JSON.stringify({ libraries, code }),
)
console.log(`Python and ${libraries.length} libraries are in dist/python`)

async function download(url) {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`)
  return Buffer.from(await answer.arrayBuffer())
}
