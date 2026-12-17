import * as maplibregl from 'maplibre-gl'
import type * as T3 from 'three'
import { requestMapFrame } from '@/lib/mapUtils'
import { categoryColors, forest, ink, inkSoft, ochre, stamp } from '@/lib/theme'
import { buildFoodModel, disposeModel } from '@/lib/foodModels'
import { getAmbience, lightScene } from '@/lib/ambience'

// Renders Pokémon-GO–style 3D POI pins: a pulsing ground ring, a thin stem,
// and a floating emoji orb that bobs gently - all in the same Three.js/WebGL
// pipeline used by the companion characters so depth and pitch are correct.

export interface PoiPinSpec {
  id: string
  lat: number
  lon: number
  kind: string
  category: string
  visited: boolean
  // 1 for a landmark. A marker and a spot draw smaller.
  scale?: number
}

// A place the player holds. The flag stands on a closed ring round the pin.
export interface ClaimFlagSpec {
  id: string
  lat: number
  lon: number
  // The ring colour: the category colour of the place, as CSS hex.
  color: string
}

export interface PoiPinsHandle {
  remove: () => void
  updatePins: (specs: PoiPinSpec[]) => void
  updateClaims: (specs: ClaimFlagSpec[]) => void
  updateFoods: (specs: FoodTableSpec[]) => void
  updateLore: (specs: LoreScrollSpec[]) => void
}

// Lost Lore: a scroll that floats in a beam of light at a landmark.
export interface LoreScrollSpec {
  id: string
  lat: number
  lon: number
  state: 'idle' | 'busy' | 'ready' | 'cleared'
}

// Food at a hawker centre: the dish on a round hawker table.
export interface FoodTableSpec {
  id: string
  lat: number
  lon: number
  foodId: string
  state?: 'idle' | 'busy' | 'ready'
}

const LAYER_ID = 'lorewalk-poi-pins'
// The extra ambient light at full night.
const NIGHT_FLOODLIGHT = 1.1

// Fixed world origin - all pin positions are metre-offsets from this point.
const SG_CENTER = { lng: 103.8198, lat: 1.3521 }
const R_EARTH = 6371000

const VISITED_COLOR = 0x4ade80
// An event, such as a stop on the trail of the week.
const TEMPORARY_COLOR = 0xa855f7

// Constant apparent size across zoom levels (same trick as companion characters).
const PIN_SCALE = 3.2
const SIZE_REF_ZOOM = 20
const SIZE_COMP_MAX = 512
// Above this zoom the pins grow on screen at half the rate of the map. At a
// constant size, the buildings grew past them and hid them.
const PIN_GROW_ZOOM = 18
const PIN_GROW_RATE = 0.5
// Below this zoom a pin stands taller than the buildings round it, so the
// silhouette pass behind the buildings would only cost frames.
const XRAY_MIN_ZOOM = 17

// Metre offset from SG_CENTER in Three.js local space (+x = east, +z = south).
function toLocalXZ(lat: number, lon: number) {
  const midLat = ((lat + SG_CENTER.lat) / 2) * Math.PI / 180
  return {
    x: (lon - SG_CENTER.lng) * Math.PI / 180 * R_EARTH * Math.cos(midLat),
    z: -(lat - SG_CENTER.lat) * Math.PI / 180 * R_EARTH,
  }
}


interface PinObjects {
  group: T3.Group
  ring: T3.Mesh
  head: T3.Group   // cap + orb together, bobbed as a unit
  orb: T3.Sprite
  phase: number
  scale: number
  color: number
}

const PIN_HEIGHT = 1.1

// Every model keeps its own colours (texture, vertex colours, or flat
// materials). Materials named here take the pin colour instead, so a category
// still reads by colour: the tree foliage and the procedural roofs.
const PIN_ACCENT = 'pinAccent'
const PIN_TINTED_MATERIALS = new Set(['leafsGreen', PIN_ACCENT])
// A visited pin multiplies its other colours by this pale green.
const VISITED_WASH = 0xbbf7d0

// No CC0 download fits a multi-faith place of worship, an easel, or a hawker
// table that reads at pin size, so these are built from primitives in the same flat
// low-poly style.
// Stacked tiers under flared roofs: reads as a pagoda and as a gopuram, which
// covers most of Singapore's temples without picking one faith.
function buildTemple(THREE: typeof T3): T3.Object3D {
  const stone = new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  const accent = new THREE.MeshLambertMaterial({ name: PIN_ACCENT })
  const g = new THREE.Group()
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), stone)
  plinth.position.y = 0.05
  g.add(plinth)
  let y = 0.1
  for (const w of [0.52, 0.42, 0.32, 0.22]) {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, w), stone)
    tier.position.y = y + 0.08
    g.add(tier)
    y += 0.16
    // A 4-sided frustum turned 45 degrees lines up with the square tier.
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.55, w * 0.9, 0.07, 4), accent)
    roof.rotation.y = Math.PI / 4
    roof.position.y = y + 0.035
    g.add(roof)
    y += 0.07
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), accent)
  spire.position.y = y + 0.08
  g.add(spire)
  return g
}

// An easel whose painted canvas faces the default camera (+z, south).
function buildEasel(THREE: typeof T3): T3.Object3D {
  const wood = new THREE.MeshLambertMaterial({ color: 0xc2853f })
  const canvas = new THREE.MeshLambertMaterial({ color: 0xf8fafc })
  const accent = new THREE.MeshLambertMaterial({ name: PIN_ACCENT })
  const g = new THREE.Group()
  const part = (w: number, h: number, d: number, mat: T3.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, 0, rz)
    g.add(m)
  }
  const lean = -0.15
  part(0.04, 1.0, 0.04, wood, -0.2, 0.5, 0, lean, -0.12)
  part(0.04, 1.0, 0.04, wood, 0.2, 0.5, 0, lean, 0.12)
  part(0.04, 0.95, 0.04, wood, 0, 0.46, -0.2, 0.35)
  part(0.52, 0.04, 0.1, wood, 0, 0.4, 0.07)
  part(0.62, 0.48, 0.03, canvas, 0, 0.68, 0.07, lean)
  part(0.52, 0.38, 0.01, accent, 0, 0.68, 0.09, lean)
  return g
}

// A round hawker-centre table between two round stools, each on one steel
// pole. No dish: a dish on a table is a food node, and a pin is a place. The
// table top and the seats take the category colour.
function buildHawkerTable(THREE: typeof T3): T3.Object3D {
  const steel = new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
  const edging = new THREE.MeshLambertMaterial({ color: 0xf8fafc })
  const accent = new THREE.MeshLambertMaterial({ name: PIN_ACCENT })
  const g = new THREE.Group()
  const part = (geo: T3.BufferGeometry, mat: T3.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    g.add(m)
  }
  part(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 32), accent, 0, 0.75, 0)
  part(new THREE.CylinderGeometry(0.47, 0.47, 0.03, 32), edging, 0, 0.71, 0)
  part(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 10), steel, 0, 0.35, 0)
  part(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 20), steel, 0, 0.02, 0)
  // East and west of the table, so the default camera (south) sees both and
  // the claim flag (south-east) stands clear of them.
  for (const x of [-0.6, 0.6]) {
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 20), accent, x, 0.45, 0)
    part(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 8), steel, x, 0.21, 0)
    part(new THREE.CylinderGeometry(0.11, 0.13, 0.03, 16), steel, x, 0.015, 0)
  }
  return g
}

// One model per category (see public/models/README.md for the sources). A
// category whose file fails to load keeps its primitive below.
type PinModelSource = { url: string } | { build: (THREE: typeof T3) => T3.Object3D }
const PIN_MODELS: Record<string, PinModelSource> = {
  nature:    { url: '/models/pin-nature.glb' },
  heritage:  { url: '/models/pin-heritage.glb' },
  landmark:  { url: '/models/pin-landmark.glb' },
  arts:      { build: buildEasel },
  religious: { build: buildTemple },
  food:      { build: buildHawkerTable },
}

// A category model that draws smaller than PIN_HEIGHT. The heritage
// shophouse is a wide block, and at full size it hid the icons near it.
const PIN_MODEL_SIZE: Partial<Record<string, number>> = { heritage: 0.75 }

// Placeholder primitive per category, used until the category has a model.
function buildPinGeometry(THREE: typeof T3, category: string): T3.BufferGeometry {
  switch (category) {
    case 'landmark':  return new THREE.BoxGeometry(0.42, PIN_HEIGHT, 0.42)
    case 'arts':      return new THREE.OctahedronGeometry(PIN_HEIGHT / 2)
    case 'religious': return new THREE.ConeGeometry(0.4, PIN_HEIGHT, 4)
    case 'nature':    return new THREE.ConeGeometry(0.32, PIN_HEIGHT, 20)
    case 'heritage':  return new THREE.CylinderGeometry(0.22, 0.22, PIN_HEIGHT, 24)
    case 'food':      return new THREE.CylinderGeometry(0.4, 0.2, PIN_HEIGHT / 2, 24)
    default:          return new THREE.CylinderGeometry(0.22, 0.22, PIN_HEIGHT, 24)
  }
}

// Fit the model into a PIN_HEIGHT cube by its largest side, so a wide table
// does not outgrow a tall tree, and stand it centred on the pin.
function normalizePinModel(THREE: typeof T3, obj: T3.Object3D): T3.Object3D {
  const model = new THREE.Group()
  model.add(obj)
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  obj.position.x -= center.x
  obj.position.z -= center.z
  obj.position.y -= box.min.y
  model.scale.setScalar(PIN_HEIGHT / Math.max(size.x, size.y, size.z))
  return model
}

function buildProceduralPinModels(THREE: typeof T3): Map<string, T3.Object3D> {
  const models = new Map<string, T3.Object3D>()
  for (const [category, src] of Object.entries(PIN_MODELS)) {
    if ('build' in src) models.set(category, normalizePinModel(THREE, src.build(THREE)))
  }
  return models
}

async function loadPinModels(THREE: typeof T3): Promise<Map<string, T3.Object3D>> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const loader = new GLTFLoader()
  const models = new Map<string, T3.Object3D>()
  await Promise.all(Object.entries(PIN_MODELS).map(async ([category, src]) => {
    if (!('url' in src)) return
    try {
      const { scene } = await loader.loadAsync(src.url)
      models.set(category, normalizePinModel(THREE, scene))
    } catch (err) {
      console.warn(`POI pin model for "${category}" failed to load, using the primitive`, err)
    }
  }))
  return models
}

// Downloaded exports often set metallicFactor 1, which renders near-black
// without an environment map, so each mesh gets a flat Lambert material that
// keeps its colour, texture, and vertex colours.
function buildModelBody(THREE: typeof T3, model: T3.Object3D, color: number, visited: boolean): T3.Object3D {
  const body = model.clone(true)
  body.traverse((obj) => {
    const mesh = obj as T3.Mesh
    if (!mesh.isMesh) return
    const src = mesh.material as T3.MeshStandardMaterial
    const tinted = PIN_TINTED_MATERIALS.has(src.name)
    const base = tinted ? new THREE.Color(color) : src.color.clone()
    if (visited && !tinted) base.multiply(new THREE.Color(VISITED_WASH))
    mesh.material = new THREE.MeshLambertMaterial({
      color: base,
      map: src.map ?? null,
      vertexColors: 'color' in mesh.geometry.attributes,
      flatShading: true,
      side: src.side,
    })
  })
  return body
}

function buildPin(THREE: typeof T3, spec: PoiPinSpec, models: Map<string, T3.Object3D>): PinObjects {
  const color = spec.visited
    ? VISITED_COLOR
    : spec.kind === 'temporary' ? TEMPORARY_COLOR : (categoryColors[spec.category] ?? 0x94a3b8)

  const group = new THREE.Group()
  const { x, z } = toLocalXZ(spec.lat, spec.lon)
  group.position.set(x, 0, z)

  // Pulsing ground ring (lies flat in XZ) - kept small, just a subtle halo.
  const ringGeo = new THREE.RingGeometry(0.35, 0.55, 48)
  ringGeo.rotateX(-Math.PI / 2)
  const ringMat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.55,
    side: THREE.DoubleSide, depthWrite: false,
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.position.y = 0.05
  group.add(ring)

  // Category-shaped body - unvisited = category color, visited = green (VISITED_COLOR).
  const model = models.get(spec.category)
  const size = PIN_MODEL_SIZE[spec.category] ?? 1
  if (model) {
    const body = buildModelBody(THREE, model, color, spec.visited)
    body.scale.multiplyScalar(size)
    group.add(body)
  } else {
    const bodyGeo = buildPinGeometry(THREE, spec.category)
    const bodyMat = new THREE.MeshPhongMaterial({
      color, shininess: 80, transparent: true, opacity: 0.62,
    })
    const cone = new THREE.Mesh(bodyGeo, bodyMat)
    cone.scale.setScalar(size)
    cone.position.y = (PIN_HEIGHT / 2) * size
    group.add(cone)
  }

  // Head group: empty anchor for the bob animation (sprite removed).
  const head = new THREE.Group()
  head.position.y = PIN_HEIGHT
  group.add(head)

  // orb is null but kept in the interface for type compat - nothing added to head.
  const orb = null as unknown as T3.Sprite

  return { group, ring, head, orb, phase: Math.random() * Math.PI * 2, scale: spec.scale ?? 1, color }
}

// ─── Claim flags ─────────────────────────────────────────────────────────────

// The pin's own ring pulses while the place is open. A claim is done, so its
// ring is closed and holds still, just outside the pin ring at full pulse.
const CLAIM_RING_INNER = 0.66
const CLAIM_RING_OUTER = 0.8
// The flag stands on the ring toward the default camera (south-east), so the
// pin model never hides it.
const FLAG_ANGLE = Math.PI / 4
const FLAG_RADIUS = (CLAIM_RING_INNER + CLAIM_RING_OUTER) / 2
const FLAG_POLE_HEIGHT = 1.35
const CLOTH_W = 0.5
const CLOTH_H = 0.32
const CLOTH_SEGMENTS = 8

interface ClaimObjects {
  group: T3.Group
  color: string
  cloth: T3.Mesh
  // The flat cloth, so each frame bends it from the same start.
  clothRest: Float32Array
  phase: number
}

function flagOffset() {
  return { x: FLAG_RADIUS * Math.cos(FLAG_ANGLE), z: FLAG_RADIUS * Math.sin(FLAG_ANGLE) }
}

function buildClaim(THREE: typeof T3, spec: ClaimFlagSpec): ClaimObjects {
  const group = new THREE.Group()
  const { x, z } = toLocalXZ(spec.lat, spec.lon)
  group.position.set(x, 0, z)

  const ringGeo = new THREE.RingGeometry(CLAIM_RING_INNER, CLAIM_RING_OUTER, 64)
  ringGeo.rotateX(-Math.PI / 2)
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.color), side: THREE.DoubleSide, depthWrite: false }))
  ring.position.y = 0.03
  group.add(ring)
  const edgeGeo = new THREE.RingGeometry(CLAIM_RING_OUTER, CLAIM_RING_OUTER + 0.035, 64)
  edgeGeo.rotateX(-Math.PI / 2)
  const edge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(ink), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }))
  edge.position.y = 0.03
  group.add(edge)

  const flag = new THREE.Group()
  const at = flagOffset()
  flag.position.set(at.x, 0, at.z)
  group.add(flag)

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, FLAG_POLE_HEIGHT, 8),
    new THREE.MeshLambertMaterial({ color: new THREE.Color(ink) }),
  )
  pole.position.y = FLAG_POLE_HEIGHT / 2
  flag.add(pole)
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 12, 8),
    new THREE.MeshLambertMaterial({ color: new THREE.Color(ochre) }),
  )
  finial.position.y = FLAG_POLE_HEIGHT + 0.03
  flag.add(finial)
  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.09, 0.05, 12),
    new THREE.MeshLambertMaterial({ color: new THREE.Color(ink) }),
  )
  foot.position.y = 0.025
  flag.add(foot)

  // The cloth hangs from the pole on its left edge and faces the default camera.
  const clothGeo = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, CLOTH_SEGMENTS, 1)
  clothGeo.translate(CLOTH_W / 2 + 0.02, 0, 0)
  // Lit alone, the stamp red reads as maroon on the parchment map. The glow
  // keeps it bright by day and at night, and the light still shades the wave.
  const cloth = new THREE.Mesh(clothGeo, new THREE.MeshLambertMaterial({
    color: new THREE.Color(stamp), emissive: new THREE.Color(stamp), emissiveIntensity: 0.9,
    side: THREE.DoubleSide, flatShading: true,
  }))
  cloth.position.y = FLAG_POLE_HEIGHT - CLOTH_H / 2 - 0.04
  flag.add(cloth)

  return {
    group, cloth, color: spec.color,
    clothRest: Float32Array.from(clothGeo.attributes.position.array as Float32Array),
    phase: Math.random() * Math.PI * 2,
  }
}

// A wave runs out along the cloth. The edge at the pole stays put.
function waveCloth(claim: ClaimObjects, t: number) {
  const pos = claim.cloth.geometry.attributes.position as T3.BufferAttribute
  const rest = claim.clothRest
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3]
    const along = x / CLOTH_W
    pos.setZ(i, Math.sin(t * 4 + claim.phase - x * 11) * 0.06 * along)
    pos.setY(i, rest[i * 3 + 1] - along * along * 0.04)
  }
  pos.needsUpdate = true
}

function unitsToMetres(zoom: number) {
  const grow = Math.max(0, zoom - PIN_GROW_ZOOM) * PIN_GROW_RATE
  return PIN_SCALE * Math.min(SIZE_COMP_MAX, Math.pow(2, SIZE_REF_ZOOM - zoom + grow))
}

// The pins draw in three.js, so the map cannot hit-test the flag. This gives
// the squared screen distance from a tap to the flag pole, for MapView's tap test.
export function claimFlagTapDistance(map: maplibregl.Map, lat: number, lon: number, tap: { x: number; y: number }): number {
  const zoom = map.getZoom()
  const m = unitsToMetres(zoom)
  const at = flagOffset()
  const latRad = lat * Math.PI / 180
  const base = map.project([
    lon + (at.x * m) / (R_EARTH * Math.cos(latRad)) * 180 / Math.PI,
    lat - (at.z * m) / R_EARTH * 180 / Math.PI,
  ])
  // A vertical pole shortens on screen as the camera looks more straight down.
  const pxPerMetre = (512 * Math.pow(2, zoom)) / (2 * Math.PI * R_EARTH * Math.cos(latRad))
  const height = (FLAG_POLE_HEIGHT + 0.05) * m * pxPerMetre * Math.sin(map.getPitch() * Math.PI / 180)
  const y = Math.min(base.y, Math.max(base.y - height, tap.y))
  return (tap.x - base.x) ** 2 + (tap.y - y) ** 2
}

// ─── Food tables ─────────────────────────────────────────────────────────────

// A round hawker-centre table, and the dish on top. The table is lower than
// a pin, so a landmark still reads as the bigger place.
const TABLE_HEIGHT = 0.32
const TABLE_RADIUS = 0.38
// The dish is wider than the table, so the food reads first and the table
// only lifts it off the ground.
const DISH_WIDTH = 1.0

interface FoodObjects {
  group: T3.Group
  dish: T3.Group
}

function buildFoodTable(THREE: typeof T3, spec: FoodTableSpec): FoodObjects {
  const group = new THREE.Group()
  const { x, z } = toLocalXZ(spec.lat, spec.lon)
  group.position.set(x, 0, z)
  const busy = spec.state === 'busy'
  const mat = (color: string | number) => new THREE.MeshLambertMaterial({
    color: new THREE.Color(color), transparent: busy, opacity: busy ? 0.55 : 1,
  })
  const part = (geo: T3.BufferGeometry, material: T3.Material, px: number, py: number, pz: number) => {
    const mesh = new THREE.Mesh(geo, material)
    mesh.position.set(px, py, pz)
    group.add(mesh)
    return mesh
  }

  // A dark top, so the pale plates and bowls stand out against it.
  const top = mat(inkSoft)
  const metal = mat(ink)
  part(new THREE.CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS, 0.05, 32), top, 0, TABLE_HEIGHT, 0)
  part(new THREE.CylinderGeometry(0.04, 0.05, TABLE_HEIGHT, 10), metal, 0, TABLE_HEIGHT / 2, 0)
  part(new THREE.CylinderGeometry(0.15, 0.18, 0.04, 16), metal, 0, 0.02, 0)

  // A ready dish waits for the player: a closed green ring, like a claim.
  if (spec.state === 'ready') {
    const ringGeo = new THREE.RingGeometry(DISH_WIDTH / 2 + 0.12, DISH_WIDTH / 2 + 0.24, 64)
    ringGeo.rotateX(-Math.PI / 2)
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(forest), side: THREE.DoubleSide, depthWrite: false }))
    ring.position.y = 0.03
    group.add(ring)
  }

  // The dish model has its own units (a plate of radius 1). Fit it to DISH_WIDTH.
  const dish = buildFoodModel(THREE, spec.foodId)
  const box = new THREE.Box3().setFromObject(dish)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const fit = DISH_WIDTH / Math.max(size.x, size.z)
  dish.scale.setScalar(fit)
  dish.position.set(-center.x * fit, TABLE_HEIGHT + 0.025 - box.min.y * fit, -center.z * fit)
  if (busy) {
    dish.traverse((o) => {
      const m = (o as T3.Mesh).material as T3.Material | undefined
      if (m) { m.transparent = true; m.opacity = 0.55 }
    })
  }
  group.add(dish)

  return { group, dish }
}

function disposeFoodTable(food: FoodObjects) {
  disposeModel(food.dish)
  food.group.traverse((o) => {
    const mesh = o as T3.Mesh
    if (!mesh.isMesh || food.dish.getObjectById(mesh.id)) return
    mesh.geometry.dispose()
    ;(mesh.material as T3.Material).dispose()
  })
}

// ─── Lost Lore scrolls ───────────────────────────────────────────────────────

// An open hanging scroll that floats and turns slowly in a soft glow, under a
// beam of light with motes that drift up through it. No other icon on the map
// moves like this, so a lore search reads as something to find. The map is
// light, so every glow uses normal blending: additive blending washes out by day.
const LORE_FLOAT_Y = 1.25
const LORE_SHEET_W = 1.0
const LORE_SHEET_H = 0.66
const LORE_BEAM_HEIGHT = 3.2
const LORE_MOTES = 8
const LORE_GOLD = 0xffd98a

interface LoreAssets {
  // Loaded with three.js, not at the top of the file: a static import would
  // put all of three.js in the first bundle and slow the start of the app.
  mergeGeometries: (geos: T3.BufferGeometry[]) => T3.BufferGeometry | null
  parchment: T3.CanvasTexture
  glow: T3.CanvasTexture
  beam: T3.CanvasTexture
  mote: T3.CanvasTexture
}

interface LoreObjects {
  group: T3.Group
  scroll: T3.Group
  glow: T3.Sprite | null
  beams: T3.Mesh[]
  ground: T3.Mesh | null
  motes: T3.Points | null
  phase: number
  state: LoreScrollSpec['state']
}

function canvasTexture(THREE: typeof T3, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function buildLoreAssets(THREE: typeof T3, mergeGeometries: LoreAssets['mergeGeometries']): LoreAssets {
  // A fixed seed, so every scroll carries the same lines of writing.
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  const parchment = canvasTexture(THREE, 256, 170, (c) => {
    c.fillStyle = '#f1e2b8'
    c.fillRect(0, 0, 256, 170)
    // Darker, aged edges.
    const edge = c.createRadialGradient(128, 85, 50, 128, 85, 150)
    edge.addColorStop(0, 'rgba(160,110,50,0)')
    edge.addColorStop(1, 'rgba(160,110,50,0.45)')
    c.fillStyle = edge
    c.fillRect(0, 0, 256, 170)
    c.strokeStyle = '#a8742f'
    c.lineWidth = 3
    c.strokeRect(14, 12, 228, 146)
    // Lines of brush writing, as short strokes of ink.
    c.fillStyle = '#3a2a1c'
    for (let row = 0; row < 6; row++) {
      let x = 28
      const end = row === 5 ? 140 : 214
      while (x < end) {
        const w = 6 + rand() * 18
        c.fillRect(x, 30 + row * 19, w, 5 + rand() * 3)
        x += w + 4 + rand() * 6
      }
    }
    // A red seal in the corner.
    c.fillStyle = '#b8432f'
    c.fillRect(186, 118, 30, 30)
    c.fillStyle = '#f1e2b8'
    c.fillRect(193, 125, 16, 4)
    c.fillRect(199, 125, 4, 16)
  })

  const glow = canvasTexture(THREE, 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,226,150,0.95)')
    g.addColorStop(0.35, 'rgba(255,206,110,0.5)')
    g.addColorStop(1, 'rgba(255,200,100,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

  // Soft vertical streaks that fade to nothing at the top of the beam. The
  // beam turns, so the streaks drift like rays through dust.
  const beam = canvasTexture(THREE, 128, 128, (c) => {
    const img = c.createImageData(128, 128)
    for (let y = 0; y < 128; y++) {
      const up = y / 127
      const fade = Math.pow(up, 1.6) * Math.min(1, (1 - up) * 8)
      for (let x = 0; x < 128; x++) {
        const u = (x / 128) * Math.PI * 2
        const streak = 0.45 + 0.55 * Math.max(0, Math.sin(u * 3) * 0.6 + Math.sin(u * 7 + 1.3) * 0.4)
        const i = (y * 128 + x) * 4
        // A deeper gold than sunlight, so the beam still shows on the pale map by day.
        img.data[i] = 255
        img.data[i + 1] = 206
        img.data[i + 2] = 110
        img.data[i + 3] = Math.round(255 * 0.7 * fade * streak)
      }
    }
    c.putImageData(img, 0, 0)
  })

  const mote = canvasTexture(THREE, 32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'rgba(255,244,210,1)')
    g.addColorStop(0.4, 'rgba(255,214,120,0.8)')
    g.addColorStop(1, 'rgba(255,200,100,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
  })

  return { mergeGeometries, parchment, glow, beam, mote }
}

function buildScrollModel(THREE: typeof T3, assets: LoreAssets, faded: boolean): T3.Group {
  const scroll = new THREE.Group()
  const lambert = (opts: T3.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial({
    ...opts, transparent: faded, opacity: faded ? 0.55 : 1,
  })

  // The sheet has a gentle wave, as paper that hangs between two rollers.
  const sheetGeo = new THREE.PlaneGeometry(LORE_SHEET_W, LORE_SHEET_H, 24, 1)
  const pos = sheetGeo.attributes.position as T3.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, Math.sin((pos.getX(i) / LORE_SHEET_W) * Math.PI * 2) * 0.045)
  }
  sheetGeo.computeVertexNormals()
  scroll.add(new THREE.Mesh(sheetGeo, lambert({ map: assets.parchment, side: THREE.DoubleSide })))

  // The rollers, caps, and tassel merge into one mesh for each material, so a
  // scroll costs four draw calls, not fifteen.
  const parts: Record<'wood' | 'gold' | 'red', T3.BufferGeometry[]> = { wood: [], gold: [], red: [] }
  const add = (kind: keyof typeof parts, geo: T3.BufferGeometry, x: number, y: number) => {
    geo.translate(x, y, 0)
    parts[kind].push(geo)
  }
  const rollerH = LORE_SHEET_H + 0.12
  const rollerX = LORE_SHEET_W / 2 + 0.03
  for (const side of [-1, 1]) {
    add('wood', new THREE.CylinderGeometry(0.05, 0.05, rollerH, 16), side * rollerX, 0)
    for (const end of [-1, 1]) {
      add('gold', new THREE.CylinderGeometry(0.07, 0.07, 0.045, 18), side * rollerX, end * (rollerH / 2))
      add('gold', new THREE.SphereGeometry(0.042, 14, 10), side * rollerX, end * (rollerH / 2 + 0.045))
    }
  }
  // A red tassel hangs from the right roller.
  add('red', new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), rollerX, -rollerH / 2 - 0.13)
  add('red', new THREE.ConeGeometry(0.035, 0.11, 10), rollerX, -rollerH / 2 - 0.24)
  const colors = { wood: { color: 0x6b3f1f }, gold: { color: 0xd9a441, emissive: 0x5a3a08 }, red: { color: 0xb8432f } }
  for (const kind of ['wood', 'gold', 'red'] as const) {
    const merged = assets.mergeGeometries(parts[kind])
    for (const geo of parts[kind]) geo.dispose()
    if (merged) scroll.add(new THREE.Mesh(merged, lambert(colors[kind])))
  }
  return scroll
}

function buildLoreScroll(THREE: typeof T3, spec: LoreScrollSpec, assets: LoreAssets): LoreObjects {
  const group = new THREE.Group()
  const { x, z } = toLocalXZ(spec.lat, spec.lon)
  group.position.set(x, 0, z)
  // Creatures on the way, or lore already found: the scroll waits, dim and still.
  const quiet = spec.state === 'busy' || spec.state === 'cleared'

  const scroll = buildScrollModel(THREE, assets, quiet)
  scroll.position.y = LORE_FLOAT_Y
  group.add(scroll)

  const glowMat = (map: T3.Texture, opacity: number) => new THREE.SpriteMaterial({
    map, transparent: true, opacity, depthWrite: false, color: LORE_GOLD,
  })

  let glow: T3.Sprite | null = null
  const beams: T3.Mesh[] = []
  let ground: T3.Mesh | null = null
  let motes: T3.Points | null = null

  if (!quiet) {
    glow = new THREE.Sprite(glowMat(assets.glow, 0.7))
    glow.scale.setScalar(1.9)
    glow.position.y = LORE_FLOAT_Y
    group.add(glow)

    // Two beams that turn against each other, a wide soft one and a narrow
    // bright one. Open cones, so the light has no lid.
    for (const [top, bottom, opacity] of [[0.32, 0.75, 0.75], [0.16, 0.42, 0.95]] as const) {
      const geo = new THREE.CylinderGeometry(top, bottom, LORE_BEAM_HEIGHT, 28, 1, true)
      geo.translate(0, LORE_BEAM_HEIGHT / 2, 0)
      const beam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        map: assets.beam, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      }))
      // Light falls from above, so the cone widens down. The texture is
      // brightest low, where the light meets the scroll, and fades up.
      beams.push(beam)
      group.add(beam)
    }

    // A pool of light on the ground under the scroll.
    const groundGeo = new THREE.CircleGeometry(0.8, 40)
    groundGeo.rotateX(-Math.PI / 2)
    ground = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({
      map: assets.glow, color: LORE_GOLD, transparent: true, opacity: 0.6, depthWrite: false,
    }))
    ground.position.y = 0.04
    group.add(ground)

    // The motes are one point cloud: one draw call. Their size stays fixed on
    // the screen, like the pins.
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LORE_MOTES * 3), 3))
    moteGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(LORE_MOTES * 4).fill(1), 4))
    motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
      map: assets.mote, color: LORE_GOLD, size: 7 * Math.min(2, window.devicePixelRatio || 1), sizeAttenuation: false,
      vertexColors: true, transparent: true, depthWrite: false,
    }))
    motes.frustumCulled = false
    group.add(motes)
  }

  // A search that is back waits for the player: a closed green ring, like a food node.
  if (spec.state === 'ready') {
    const ringGeo = new THREE.RingGeometry(0.62, 0.74, 64)
    ringGeo.rotateX(-Math.PI / 2)
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(forest), side: THREE.DoubleSide, depthWrite: false }))
    ring.position.y = 0.05
    group.add(ring)
  }

  return { group, scroll, glow, beams, ground, motes, phase: Math.random() * Math.PI * 2, state: spec.state }
}

function animateLore(lore: LoreObjects, t: number) {
  const { scroll, phase } = lore
  const quiet = lore.state === 'busy' || lore.state === 'cleared'
  scroll.position.y = LORE_FLOAT_Y + Math.sin(t * 1.1 + phase) * (quiet ? 0.03 : 0.09)
  scroll.rotation.y = quiet ? phase : t * 0.55 + phase
  scroll.rotation.z = Math.sin(t * 0.8 + phase) * 0.05
  if (lore.glow) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + phase)
    ;(lore.glow.material as T3.SpriteMaterial).opacity = 0.5 + pulse * 0.3
    lore.glow.scale.setScalar(1.8 + pulse * 0.25)
    lore.glow.position.y = scroll.position.y
  }
  lore.beams.forEach((beam, i) => {
    beam.rotation.y = (i === 0 ? 1 : -1.6) * t * 0.25 + phase
  })
  if (lore.ground) {
    ;(lore.ground.material as T3.MeshBasicMaterial).opacity = 0.45 + 0.2 * Math.sin(t * 1.6 + phase)
  }
  if (lore.motes) {
    const pos = lore.motes.geometry.attributes.position as T3.BufferAttribute
    const col = lore.motes.geometry.attributes.color as T3.BufferAttribute
    for (let i = 0; i < LORE_MOTES; i++) {
      // Each mote rises on its own clock and turns slowly round the beam.
      const speed = 0.12 + ((i * 53) % 7) / 70
      const life = (t * speed + i / LORE_MOTES) % 1
      const angle = (i / LORE_MOTES) * Math.PI * 2 + t * 0.4
      const radius = 0.15 + ((i * 37) % 10) / 30
      pos.setXYZ(i, Math.cos(angle) * radius, 0.15 + life * (LORE_BEAM_HEIGHT * 0.75), Math.sin(angle) * radius)
      col.setW(i, Math.sin(life * Math.PI) * 0.9)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
  }
}

function disposeLoreScroll(lore: LoreObjects) {
  // The textures are shared by every scroll, so they stay.
  lore.group.traverse((o) => {
    const obj = o as T3.Mesh
    if (obj.geometry && !(o as T3.Sprite).isSprite) obj.geometry.dispose()
    const mat = obj.material as T3.Material | undefined
    mat?.dispose()
  })
}

export async function addPoiPinsLayer(
  map: maplibregl.Map,
  initial: PoiPinSpec[],
): Promise<PoiPinsHandle> {
  const [THREE, { mergeGeometries }] = await Promise.all([
    import('three'),
    import('three/examples/jsm/utils/BufferGeometryUtils.js'),
  ])

  const scene = new THREE.Scene()
  const camera = new THREE.Camera()
  const ambient = new THREE.AmbientLight(0xffffff, 1.0)
  scene.add(ambient)
  const FLOODLIGHT_COLOR = new THREE.Color(1, 0.92, 0.78)
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.8)
  dirLight.position.set(2, 5, 3)
  scene.add(dirLight)

  const pinsMap = new Map<string, PinObjects>()
  const claimsMap = new Map<string, ClaimObjects>()
  const foodsMap = new Map<string, FoodObjects>()
  const loreMap = new Map<string, LoreObjects>()
  let loreAssets: LoreAssets | null = null
  const models = buildProceduralPinModels(THREE)
  let currentSpecs = initial

  function rebuild(specs: PoiPinSpec[]) {
    currentSpecs = specs
    for (const { group } of pinsMap.values()) scene.remove(group)
    pinsMap.clear()
    for (const spec of specs) {
      const pin = buildPin(THREE, spec, models)
      scene.add(pin.group)
      pinsMap.set(spec.id, pin)
    }
  }

  function rebuildClaims(specs: ClaimFlagSpec[]) {
    for (const { group } of claimsMap.values()) scene.remove(group)
    claimsMap.clear()
    for (const spec of specs) {
      const claim = buildClaim(THREE, spec)
      scene.add(claim.group)
      claimsMap.set(spec.id, claim)
    }
  }

  function rebuildFoods(specs: FoodTableSpec[]) {
    for (const food of foodsMap.values()) {
      scene.remove(food.group)
      disposeFoodTable(food)
    }
    foodsMap.clear()
    for (const spec of specs) {
      const food = buildFoodTable(THREE, spec)
      scene.add(food.group)
      foodsMap.set(spec.id, food)
    }
  }

  function rebuildLore(specs: LoreScrollSpec[]) {
    for (const lore of loreMap.values()) {
      scene.remove(lore.group)
      disposeLoreScroll(lore)
    }
    loreMap.clear()
    if (specs.length > 0) loreAssets ??= buildLoreAssets(THREE, mergeGeometries)
    for (const spec of specs) {
      const lore = buildLoreScroll(THREE, spec, loreAssets!)
      scene.add(lore.group)
      loreMap.set(spec.id, lore)
    }
  }

  // Pins show their primitive at once, then swap to the downloaded model once it loads.
  rebuild(initial)
  void loadPinModels(THREE).then((loaded) => {
    if (loaded.size === 0) return
    for (const [category, model] of loaded) models.set(category, model)
    rebuild(currentSpecs)
    map.triggerRepaint()
  })

  // The pins share the depth buffer with the 3D buildings. This pass draws only
  // the parts behind a building, as a flat silhouette in the pin's colour, like
  // the player avatar. It runs before the pins write depth, so a pin does not
  // show through itself.
  const xrayMaterials = new Map<string, T3.MeshBasicMaterial>()
  function xrayMaterial(color: T3.ColorRepresentation) {
    const key = String(color)
    let mat = xrayMaterials.get(key)
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color), transparent: true, opacity: 0.6,
        depthWrite: false, depthFunc: THREE.GreaterDepth,
      })
      xrayMaterials.set(key, mat)
    }
    return mat
  }

  function renderHidden(r: T3.WebGLRenderer) {
    const swapped: [T3.Mesh, T3.Material | T3.Material[]][] = []
    const hidden: T3.Object3D[] = []
    const swap = (group: T3.Group, mat: T3.Material) => group.traverse((o) => {
      const mesh = o as T3.Mesh
      if (!mesh.material || !mesh.visible) return
      // A flat ground ring, a glow, or a beam writes no depth. Behind a building it adds nothing.
      if (!(mesh.material as T3.Material).depthWrite || !mesh.isMesh) {
        mesh.visible = false
        hidden.push(mesh)
        return
      }
      swapped.push([mesh, mesh.material])
      mesh.material = mat
    })
    for (const pin of pinsMap.values()) swap(pin.group, xrayMaterial(pin.color))
    for (const claim of claimsMap.values()) swap(claim.group, xrayMaterial(claim.color))
    for (const food of foodsMap.values()) swap(food.group, xrayMaterial(ochre))
    for (const lore of loreMap.values()) swap(lore.group, xrayMaterial(ochre))
    r.render(scene, camera)
    for (const [mesh, mat] of swapped) mesh.material = mat
    for (const o of hidden) o.visible = true
  }

  let renderer: T3.WebGLRenderer | null = null

  const layer: maplibregl.CustomLayerInterface = {
    id: LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(_m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
      renderer.autoClear = false
    },
    render(_gl, options) {
      if (!renderer || (pinsMap.size === 0 && claimsMap.size === 0 && foodsMap.size === 0 && loreMap.size === 0)) return

      const t = performance.now() / 1000
      lightScene(ambient, dirLight, 1.0, 1.8)
      // At night the places are floodlit: a warm light keeps them bright
      // against the dark map, where the cool moonlight alone made them dull.
      const night = getAmbience().night
      if (night > 0) {
        ambient.intensity += NIGHT_FLOODLIGHT * night
        ambient.color.lerp(FLOODLIGHT_COLOR, night)
      }

      // Bob the whole head (cap + orb) + pulse the ground ring.
      for (const { head, ring, phase } of pinsMap.values()) {
        head.position.y = PIN_HEIGHT + Math.sin(t * 0.7 + phase) * 0.08
        ;(ring.material as T3.MeshBasicMaterial).opacity = 0.3 + Math.abs(Math.sin(t * 1.4 + phase)) * 0.25
        ring.scale.setScalar(1 + Math.sin(t * 1.4 + phase) * 0.12)
      }

      // Constant screen size (same formula as companion characters)
      const pinScale = unitsToMetres(map.getZoom())
      for (const { group, scale } of pinsMap.values()) group.scale.setScalar(pinScale * scale)
      for (const claim of claimsMap.values()) {
        claim.group.scale.setScalar(pinScale)
        waveCloth(claim, t)
      }
      for (const { group } of foodsMap.values()) group.scale.setScalar(pinScale)
      for (const lore of loreMap.values()) {
        lore.group.scale.setScalar(pinScale)
        animateLore(lore, t)
      }

      const origin = maplibregl.MercatorCoordinate.fromLngLat([SG_CENTER.lng, SG_CENTER.lat], 0)
      const s = origin.meterInMercatorCoordinateUnits()
      const world = new THREE.Matrix4()
        .makeTranslation(origin.x, origin.y, origin.z)
        .scale(new THREE.Vector3(s, -s, s))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))

      camera.projectionMatrix = new THREE.Matrix4()
        .fromArray(Array.from(options.defaultProjectionData.mainMatrix))
        .multiply(world)

      renderer.resetState()
      if (map.getZoom() >= XRAY_MIN_ZOOM) renderHidden(renderer)
      renderer.render(scene, camera)
      requestMapFrame(map)
    },
    onRemove() {
      for (const lore of loreMap.values()) disposeLoreScroll(lore)
      loreMap.clear()
      if (loreAssets) for (const tex of Object.values(loreAssets)) tex.dispose()
      loreAssets = null
      for (const mat of xrayMaterials.values()) mat.dispose()
      xrayMaterials.clear()
      renderer?.dispose()
      renderer = null
    },
  }

  if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID)
  map.addLayer(layer)

  return {
    remove() {
      try { if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID) } catch { /* map torn down */ }
    },
    updatePins(specs) { rebuild(specs); map.triggerRepaint() },
    updateClaims(specs) { rebuildClaims(specs); map.triggerRepaint() },
    updateFoods(specs) { rebuildFoods(specs); map.triggerRepaint() },
    updateLore(specs) { rebuildLore(specs); map.triggerRepaint() },
  }
}
