import { MercatorCoordinate } from 'maplibre-gl'

// The truck is drawn straight onto the map's canvas instead of going through a
// map source. Sources are updated in the background and land a few frames late,
// which made the truck shake against a camera that follows it exactly.

// Boxes in metres: x to the right, y forward, z up. Larger than life on purpose.
const DARK = [0.07, 0.1, 0.11]
const WHITE = [0.96, 0.95, 0.9]
const GLASS = [0.18, 0.26, 0.3]
const BODY = null // filled in with the truck's own colour
const BOXES = [
  { x: [-9.5, 9.5], y: [-30, 28], z: [2.5, 5], color: DARK },
  ...[-20, -11, 20].flatMap(y => [-10.5, 7].map(x => ({ x: [x, x + 3.5], y: [y - 3.2, y + 3.2], z: [0, 6.4], color: DARK }))),
  { x: [-11.5, 11.5], y: [-30, 11.5], z: [5, 25], color: BODY },
  { x: [-8.5, 8.5], y: [-27, 8.5], z: [25, 26.5], color: WHITE },
  { x: [-10.5, 10.5], y: [13.5, 29], z: [5, 12], color: WHITE },
  { x: [-10, 10], y: [13.5, 28], z: [12, 18], color: GLASS },
  { x: [-10.5, 10.5], y: [13.5, 26], z: [18, 20], color: WHITE },
  { x: [-10.5, -7], y: [-30.4, -30], z: [6.5, 9], color: [0.9, 0.2, 0.15] },
  { x: [7, 10.5], y: [-30.4, -30], z: [6.5, 9], color: [0.9, 0.2, 0.15] },
]

const VERTEX = `#version 300 es
uniform mat4 u_matrix;
uniform vec2 u_turn;
uniform vec3 u_body;
in vec3 a_position;
in vec3 a_normal;
in vec4 a_color;
out vec3 v_color;
void main() {
  vec3 normal = vec3(a_normal.x * u_turn.x + a_normal.y * u_turn.y, a_normal.y * u_turn.x - a_normal.x * u_turn.y, a_normal.z);
  float light = 0.72 + 0.3 * dot(normal, normalize(vec3(-0.5, -0.45, 0.75)));
  v_color = mix(a_color.rgb, u_body, a_color.a) * light;
  gl_Position = u_matrix * vec4(a_position, 1.0);
}`

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_color;
out vec4 color;
void main() { color = vec4(v_color, 1.0); }`

/** Two triangles for each side of each box: position, normal, colour, "use body colour". */
function buildVertices() {
  const data = []
  for (const { x, y, z, color } of BOXES) {
    const limits = [x, y, z]
    for (let axis = 0; axis < 3; axis++) {
      for (const side of [0, 1]) {
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
        const normal = [0, 0, 0]
        normal[axis] = side ? 1 : -1
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
          const position = []
          position[axis] = limits[axis][side]
          position[u] = limits[u][a]
          position[v] = limits[v][b]
          data.push(...position, ...normal, ...(color ?? [0, 0, 0]), color ? 0 : 1)
        }
      }
    }
  }
  return new Float32Array(data)
}

const FLOATS = 10

export class TruckLayer {
  id = 'truck'
  type = 'custom'
  renderingMode = '3d'

  place(lngLat, heading, color) {
    const angle = heading * Math.PI / 180
    this.origin = MercatorCoordinate.fromLngLat(lngLat)
    this.scale = this.origin.meterInMercatorCoordinateUnits()
    this.turn = [Math.cos(angle), Math.sin(angle)]
    this.body = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
    this.map?.triggerRepaint()
  }

  onAdd(map, gl) {
    this.map = map
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(program))
    this.program = program
    this.uniforms = Object.fromEntries(['u_matrix', 'u_turn', 'u_body'].map(name => [name, gl.getUniformLocation(program, name)]))

    const vertices = buildVertices()
    this.count = vertices.length / FLOATS
    this.shape = gl.createVertexArray()
    this.buffer = gl.createBuffer()
    gl.bindVertexArray(this.shape)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    for (const [name, size, offset] of [['a_position', 3, 0], ['a_normal', 3, 3], ['a_color', 4, 6]]) {
      const location = gl.getAttribLocation(program, name)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS * 4, offset * 4)
    }
    gl.bindVertexArray(null)
  }

  onRemove(_map, gl) {
    gl.deleteProgram(this.program)
    gl.deleteBuffer(this.buffer)
    gl.deleteVertexArray(this.shape)
  }

  render(gl, { defaultProjectionData }) {
    if (!this.origin) return
    gl.useProgram(this.program)
    gl.uniformMatrix4fv(this.uniforms.u_matrix, false, this.matrix(defaultProjectionData.mainMatrix))
    gl.uniform2fv(this.uniforms.u_turn, this.turn)
    gl.uniform3fv(this.uniforms.u_body, this.body)
    gl.disable(gl.CULL_FACE)
    gl.bindVertexArray(this.shape)
    gl.drawArrays(gl.TRIANGLES, 0, this.count)
    gl.bindVertexArray(null)
  }

  /** Truck metres to screen. Multiplied here because the graphics card's own numbers are too coarse for it. */
  matrix(view) {
    const [cos, sin] = this.turn
    const { x, y, z } = this.origin
    const s = this.scale
    // Columns: right, forward, up, origin. Map y points south.
    const model = [[cos * s, sin * s, 0, 0], [sin * s, -cos * s, 0, 0], [0, 0, s, 0], [x, y, z, 1]]
    return new Float32Array(model.flatMap(column =>
      [0, 1, 2, 3].map(row => column.reduce((sum, value, i) => sum + value * view[i * 4 + row], 0))))
  }
}
