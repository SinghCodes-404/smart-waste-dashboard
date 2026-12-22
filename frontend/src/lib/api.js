async function request(path, options) {
  const response = await fetch(`/api${path}`, options)
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return response.json()
}

export const get = path => request(path)

export const post = (path, body = {}) => request(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
