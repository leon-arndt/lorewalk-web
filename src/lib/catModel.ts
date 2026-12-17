import type * as T3 from 'three'
import type { CatHat } from '@/data/creatures'

export const CAT_MODEL_URL = '/models/cat.glb'

const TINTED_MATERIAL_NAMES = new Set(['Cat_Main', 'Cat_Secondary'])

// Retints the shared cat mesh per creature coat colour rather than shipping one
// model per colour variant - see public/models/README.md. Returns the cloned
// materials so the caller can dispose them; geometry stays shared.
export function tintCat(THREE: typeof T3, root: T3.Object3D, color: number, isShiny = false): T3.Material[] {
  const tint = new THREE.Color(color)
  const gold = new THREE.Color(0xfbbf24)
  const white = new THREE.Color(0xffffff)
  const cloned: T3.Material[] = []

  root.traverse((obj) => {
    const mesh = obj as T3.Mesh
    if (!mesh.isMesh) return
    const isArray = Array.isArray(mesh.material)
    const materials = (isArray ? mesh.material : [mesh.material]) as T3.MeshStandardMaterial[]
    const recoloured = materials.map((m) => {
      if (!TINTED_MATERIAL_NAMES.has(m.name)) return m
      const clone = m.clone()
      // Cat_Secondary is the muzzle, paws, and inner ears: a paler shade of the coat.
      const base = m.name === 'Cat_Secondary' ? tint.clone().lerp(white, 0.55) : tint.clone()
      clone.color = isShiny ? base.lerp(gold, 0.35) : base
      if (isShiny) {
        clone.emissive = gold.clone()
        clone.emissiveIntensity = 0.22
      }
      cloned.push(clone)
      return clone
    })
    mesh.material = isArray ? recoloured : recoloured[0]
  })

  return cloned
}

// Rest-pose crown of cat.glb's head, in model units, measured from the Head-bone vertices.
const HEAD_CROWN = { y: 1.36, z: 0.95 }

// Builds the hat in model space, then attach() moves it onto the Head bone with its
// world transform kept, so it follows the head in every clip. Pass the glTF scene node
// itself, not a wrapper that scales it: every position here is in cat.glb's units.
// Call it on a fresh clone before the caller moves or scales the root. Returns the new materials and geometries
// so the caller can dispose them.
export function addCatHat(THREE: typeof T3, root: T3.Object3D, hat: CatHat | CatHat[]): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const parts = { materials: [] as T3.Material[], geometries: [] as T3.BufferGeometry[] }
  for (const h of Array.isArray(hat) ? hat : [hat]) {
    const one = addOne(THREE, root, h)
    parts.materials.push(...one.materials)
    parts.geometries.push(...one.geometries)
  }
  return parts
}

function addOne(THREE: typeof T3, root: T3.Object3D, hat: CatHat): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const head = root.getObjectByName('Head')
  if (!head) return { materials: [], geometries: [] }
  if (hat === 'kaya_toast') return addKayaToast(THREE, root, head)
  if (hat === 'teh_tarik') return addTehTarik(THREE, root, head)
  if (hat === 'durian') return addDurian(THREE, root, head)
  if (hat === 'fish') return addFish(THREE, root, head)
  if (hat === 'brochure') return addBrochure(THREE, root, head)
  if (hat === 'sunglasses') return addSunglasses(THREE, root, head)
  if (hat === 'beads') return addBeads(THREE, root, head)
  if (hat === 'eyepatch') return addEyepatch(THREE, root, head)
  if (hat === 'bobtail') return addBobtail(THREE, root)

  const height = 0.6
  const cone = new THREE.ConeGeometry(0.22, height, 20, 6, true)
  const stripeA = new THREE.Color(0xec4899)
  const stripeB = new THREE.Color(0x38bdf8)
  const pos = cone.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const band = Math.floor(((pos.getY(i) + height / 2) / height) * 6 - 1e-6)
    ;(band % 2 ? stripeB : stripeA).toArray(colors, i * 3)
  }
  cone.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const coneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })
  const pom = new THREE.SphereGeometry(0.08, 12, 8)
  const pomMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.9 })

  const group = new THREE.Group()
  const coneMesh = new THREE.Mesh(cone, coneMat)
  coneMesh.position.y = height / 2
  const pomMesh = new THREE.Mesh(pom, pomMat)
  pomMesh.position.y = height
  group.add(coneMesh, pomMesh)
  group.position.set(0, HEAD_CROWN.y, HEAD_CROWN.z)
  group.rotation.set(-0.15, 0, 0.2)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [coneMat, pomMat], geometries: [cone, pom] }
}

// Rest-pose eyes of cat.glb, in model units: x from 0.23 to 0.38 on each side,
// y from 0.79 to 1.06, front face at z 1.0.
const EYES = { x: 0.3, y: 0.93, z: 1.0 }

function addSunglasses(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 })
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.08, metalness: 0.6 })
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
  const frame = new THREE.BoxGeometry(0.26, 0.24, 0.04)
  const lens = new THREE.BoxGeometry(0.22, 0.2, 0.02)
  const shine = new THREE.BoxGeometry(0.035, 0.12, 0.005)
  const bridge = new THREE.BoxGeometry(0.1, 0.04, 0.04)
  const arm = new THREE.BoxGeometry(0.035, 0.04, 0.32)

  const group = new THREE.Group()
  const front = EYES.z + 0.03
  for (const side of [-1, 1]) {
    const f = new THREE.Mesh(frame, frameMat)
    f.position.set(side * EYES.x, EYES.y, front)
    const l = new THREE.Mesh(lens, lensMat)
    l.position.set(side * EYES.x, EYES.y, front + 0.02)
    const sh = new THREE.Mesh(shine, shineMat)
    sh.position.set(side * EYES.x - 0.05, EYES.y + 0.02, front + 0.032)
    sh.rotation.z = -0.5
    const a = new THREE.Mesh(arm, frameMat)
    a.position.set(side * 0.445, EYES.y + 0.06, front - 0.16)
    group.add(f, l, sh, a)
  }
  const b = new THREE.Mesh(bridge, frameMat)
  b.position.set(0, EYES.y + 0.06, front)
  group.add(b)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [frameMat, lensMat, shineMat], geometries: [frame, lens, shine, bridge, arm] }
}

// A Buddhist mala around the neck. cat.glb has no neck: the head block (x within
// 0.45, y from 0.47 to 1.4) sits in front of the body at z 0.4, and the muzzle
// reaches z 1.2. The loop crosses below the muzzle at the front and rises behind
// the cheeks, with a guru bead and a tassel at the front.
function addBeads(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.45 })
  const guruMat = new THREE.MeshStandardMaterial({ color: 0x4a2412, roughness: 0.4 })
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.85 })
  const bead = new THREE.IcosahedronGeometry(0.058, 1)
  const guru = new THREE.IcosahedronGeometry(0.075, 1)
  const tassel = new THREE.ConeGeometry(0.055, 0.17, 8)

  const group = new THREE.Group()
  const count = 26
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2
    const m = new THREE.Mesh(bead, woodMat)
    m.position.set(0.5 * Math.sin(t), 0.62 - 0.12 * Math.cos(t), 0.78 + 0.45 * Math.cos(t))
    group.add(m)
  }
  const g = new THREE.Mesh(guru, guruMat)
  g.position.set(0, 0.4, 1.23)
  const ts = new THREE.Mesh(tassel, tasselMat)
  ts.position.set(0, 0.25, 1.23)
  group.add(g, ts)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [woodMat, guruMat, tasselMat], geometries: [bead, guru, tassel] }
}

// A pirate patch over the cat's left eye. The strap runs from the patch up across
// the forehead to the right side of the head, and back from the patch along the
// left cheek.
function addEyepatch(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.8 })
  const patch = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 24)
  const strap = new THREE.BoxGeometry(1, 0.04, 0.025)

  const group = new THREE.Group()
  const front = EYES.z + 0.03
  const p = new THREE.Mesh(patch, clothMat)
  p.rotation.x = Math.PI / 2
  p.scale.set(0.85, 1, 1)
  p.position.set(EYES.x, EYES.y, front)
  group.add(p)

  const band = (from: [number, number, number], to: [number, number, number]) => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const m = new THREE.Mesh(strap, clothMat)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.scale.x = a.distanceTo(b)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.sub(a).normalize())
    group.add(m)
  }
  // The forehead of cat.glb sits at z 0.92, behind the eyes, and the head ends at z 0.46.
  band([EYES.x - 0.1, EYES.y + 0.12, 0.99], [-0.465, 1.27, 0.94])
  band([-0.465, 1.27, 0.94], [-0.465, 1.15, 0.5])
  band([EYES.x + 0.12, EYES.y + 0.02, 1.0], [0.465, EYES.y + 0.04, 0.94])
  band([0.465, EYES.y + 0.04, 0.94], [0.465, EYES.y + 0.12, 0.5])

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [clothMat], geometries: [patch, strap] }
}

// A round pom of a tail in place of the long one. The clips only turn and move
// the Tail bone, so a scale on it stays and folds the long tail into the body.
// Call after tintCat(): the pom takes the tinted coat colour. The coat material
// reads a texture through the cat's UVs, so the sphere gets a plain material.
function addBobtail(THREE: typeof T3, root: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const tail = root.getObjectByName('Tail')
  let coat: T3.MeshStandardMaterial | undefined
  root.traverse((o) => {
    const m = (o as T3.Mesh).material as T3.MeshStandardMaterial | undefined
    if (!coat && m && !Array.isArray(m) && m.name === 'Cat_Main') coat = m
  })
  if (!tail?.parent || !coat) return { materials: [], geometries: [] }
  tail.scale.setScalar(0.001)

  const pom = new THREE.SphereGeometry(0.17, 20, 16)
  const fur = new THREE.MeshStandardMaterial({
    color: coat.color, roughness: coat.roughness, emissive: coat.emissive, emissiveIntensity: coat.emissiveIntensity,
  })
  const mesh = new THREE.Mesh(pom, fur)
  mesh.position.set(0, 0.95, -0.96)
  root.updateMatrixWorld(true)
  root.add(mesh)
  mesh.updateMatrixWorld(true)
  tail.parent.attach(mesh)

  return { materials: [fur], geometries: [pom] }
}

// A kaya toast held crosswise in the mouth, in the colours of the kaya toast
// dish in foodModels.ts: two slices with kaya and a slab of cold butter. The back
// of it tucks under the muzzle, which reaches z 1.2 and comes down to y 0.56.
// The mouth of cat.glb, where the kaya toast sits, in model units.
const MOUTH = { y: 0.6, z: 1.18 }

// A durian that hangs from the cat's mouth by its stem: an olive-green oval
// covered in short thorns.
function addDurian(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const huskMat = new THREE.MeshStandardMaterial({ color: 0x8f9b3c, roughness: 0.8 })
  const thornMat = new THREE.MeshStandardMaterial({ color: 0x6e7a2c, roughness: 0.75 })
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.8 })
  const husk = new THREE.SphereGeometry(0.2, 20, 14)
  const thorn = new THREE.ConeGeometry(0.035, 0.08, 6)
  const stem = new THREE.CylinderGeometry(0.022, 0.03, 0.2, 8)

  const fruit = new THREE.Group()
  fruit.add(new THREE.Mesh(husk, huskMat))
  // One thorn at each vertex of an icosphere, pointing out from the centre.
  const ico = new THREE.IcosahedronGeometry(0.2, 1)
  const points = ico.attributes.position
  const seen = new Set<string>()
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < points.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(points, i)
    const key = v.toArray().map((n) => n.toFixed(3)).join()
    if (seen.has(key)) continue
    seen.add(key)
    const t = new THREE.Mesh(thorn, thornMat)
    t.position.copy(v).multiplyScalar(1.12)
    t.quaternion.setFromUnitVectors(up, v.clone().normalize())
    fruit.add(t)
  }
  ico.dispose()
  fruit.scale.set(1, 1.15, 1)
  fruit.position.y = -0.3

  const group = new THREE.Group()
  const s = new THREE.Mesh(stem, stemMat)
  s.position.y = -0.08
  group.add(s, fruit)
  group.position.set(0.04, MOUTH.y, MOUTH.z + 0.06)
  group.rotation.set(0.15, 0, 0.08)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [huskMat, thornMat, stemMat], geometries: [husk, thorn, stem] }
}

// A silver fish held across the mouth, its head to one side and its tail to the other.
function addFish(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c2, roughness: 0.3, metalness: 0.35 })
  const backMat = new THREE.MeshStandardMaterial({ color: 0x4f6b80, roughness: 0.4, metalness: 0.2 })
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 })
  const body = new THREE.SphereGeometry(0.15, 18, 12)
  const fin = new THREE.ConeGeometry(0.13, 0.16, 4)
  const dorsal = new THREE.ConeGeometry(0.05, 0.1, 4)
  const eye = new THREE.SphereGeometry(0.025, 8, 6)

  const group = new THREE.Group()
  const b = new THREE.Mesh(body, bodyMat)
  b.scale.set(2.6, 0.75, 0.45)
  const back = new THREE.Mesh(body, backMat)
  back.scale.set(2.4, 0.35, 0.42)
  back.position.y = 0.06
  const tail = new THREE.Mesh(fin, backMat)
  tail.rotation.z = Math.PI / 2
  tail.scale.set(1, 1, 0.3)
  tail.position.x = -0.46
  const top = new THREE.Mesh(dorsal, backMat)
  top.scale.set(1, 1, 0.3)
  top.position.set(-0.02, 0.14, 0)
  group.add(b, back, tail, top)
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(eye, eyeMat)
    e.position.set(0.28, 0.02, side * 0.06)
    group.add(e)
  }
  group.position.set(0.06, MOUTH.y - 0.02, MOUTH.z + 0.04)
  group.rotation.set(0, 0, -0.18)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [bodyMat, backMat, eyeMat], geometries: [body, fin, dorsal, eye] }
}

function addKayaToast(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const mats = [0x9a5b2a, 0xf0c987, 0xc28a2c, 0xfde68a].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }))
  const [crustMat, breadMat, kayaMat, butterMat] = mats
  const crust = new THREE.BoxGeometry(0.62, 0.06, 0.4)
  const bread = new THREE.BoxGeometry(0.58, 0.064, 0.36)
  const kaya = new THREE.BoxGeometry(0.54, 0.03, 0.33)
  const butter = new THREE.BoxGeometry(0.34, 0.045, 0.12)

  const group = new THREE.Group()
  for (const y of [-0.06, 0.06]) {
    const c = new THREE.Mesh(crust, crustMat)
    c.position.y = y
    const b = new THREE.Mesh(bread, breadMat)
    b.position.y = y
    group.add(c, b)
  }
  const k = new THREE.Mesh(kaya, kayaMat)
  k.position.y = -0.02
  const bu = new THREE.Mesh(butter, butterMat)
  bu.position.set(0.04, 0.015, 0.1)
  group.add(k, bu)
  group.position.set(0, 0.58, 1.24)
  group.rotation.set(0.12, 0, 0.1)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: mats, geometries: [crust, bread, kaya, butter] }
}

// A glass of teh tarik balanced on the head: milky tea under a thick froth, in a
// clear glass with a handle. It stands between the ears, on the top of the head
// at y 1.2. The ears reach up to y 1.4.
function addTehTarik(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const teaMat = new THREE.MeshStandardMaterial({ color: 0xa4632f, roughness: 0.4 })
  const frothMat = new THREE.MeshStandardMaterial({ color: 0xf6ead2, roughness: 0.9 })
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xe8f4f8, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false })
  const tea = new THREE.CylinderGeometry(0.135, 0.12, 0.28, 20)
  const froth = new THREE.SphereGeometry(0.135, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  const glass = new THREE.CylinderGeometry(0.155, 0.14, 0.38, 20, 1, true)
  const base = new THREE.CylinderGeometry(0.14, 0.14, 0.025, 20)
  const handle = new THREE.TorusGeometry(0.075, 0.022, 8, 16, Math.PI)

  const group = new THREE.Group()
  const t = new THREE.Mesh(tea, teaMat)
  t.position.y = 0.165
  const f = new THREE.Mesh(froth, frothMat)
  f.position.y = 0.305
  f.scale.y = 0.45
  const g = new THREE.Mesh(glass, glassMat)
  g.position.y = 0.19
  const b = new THREE.Mesh(base, glassMat)
  b.position.y = 0.0125
  const h = new THREE.Mesh(handle, glassMat)
  h.position.set(0.15, 0.2, 0)
  h.rotation.z = -Math.PI / 2
  group.add(t, f, g, b, h)
  group.position.set(0, 1.2, 0.72)
  group.rotation.y = -0.6
  group.scale.setScalar(1.2)

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [teaMat, frothMat, glassMat], geometries: [tea, froth, glass, base, handle] }
}

// A tri-fold museum brochure, gripped by its top edge under the muzzle (which
// comes down to y 0.56 at z 1.2). The cover faces forward, with a band in the
// Museums & Arts colour, a framed picture, and lines of text. The side panels
// fold back a little, so it reads as a pamphlet.
function addBrochure(THREE: typeof T3, root: T3.Object3D, head: T3.Object3D): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const w = 0.2
  const h = 0.3
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xfbf6e9, roughness: 0.8 })
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x8e6bb8, roughness: 0.7 })
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.5 })
  const artMat = new THREE.MeshStandardMaterial({ color: 0x5b6fb0, roughness: 0.7 })
  const inkMat = new THREE.MeshStandardMaterial({ color: 0x6a5843, roughness: 0.8 })
  const panel = new THREE.BoxGeometry(w, h, 0.008)
  const band = new THREE.BoxGeometry(w, 0.06, 0.004)
  const frame = new THREE.BoxGeometry(0.1, 0.08, 0.004)
  const art = new THREE.BoxGeometry(0.08, 0.06, 0.004)
  const text = new THREE.BoxGeometry(0.13, 0.012, 0.004)

  const face = 0.006
  const page = (cover: boolean) => {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(panel, paperMat))
    const add = (geo: T3.BufferGeometry, mat: T3.Material, x: number, y: number, z = face) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(x, y, z)
      g.add(m)
    }
    if (cover) {
      add(band, bandMat, 0, h / 2 - 0.03)
      add(frame, frameMat, 0, 0.01)
      add(art, artMat, 0, 0.01, face + 0.002)
      add(text, inkMat, 0, -0.07)
      add(text, inkMat, -0.02, -0.1)
    } else {
      for (let i = 0; i < 5; i++) add(text, inkMat, i % 2 ? -0.015 : 0, 0.09 - i * 0.045)
    }
    return g
  }

  const group = new THREE.Group()
  group.add(page(true))
  const fold = 0.45
  for (const side of [-1, 1]) {
    const p = page(false)
    p.position.set(side * (w / 2 + (w / 2) * Math.cos(fold)), 0, -(w / 2) * Math.sin(fold))
    p.rotation.y = side * fold
    group.add(p)
  }
  const size = 1.3
  group.scale.setScalar(size)
  group.position.set(0, 0.66 - (h / 2) * size, 1.26)
  group.rotation.x = 0.12

  root.updateMatrixWorld(true)
  root.add(group)
  group.updateMatrixWorld(true)
  head.attach(group)

  return { materials: [paperMat, bandMat, frameMat, artMat, inkMat], geometries: [panel, band, frame, art, text] }
}
