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
// world transform kept, so it follows the head in every clip. Call it on a fresh clone
// before the caller moves or scales the root. Returns the new materials and geometries
// so the caller can dispose them.
export function addCatHat(THREE: typeof T3, root: T3.Object3D, hat: CatHat): { materials: T3.Material[]; geometries: T3.BufferGeometry[] } {
  const head = root.getObjectByName('Head')
  if (!head) return { materials: [], geometries: [] }
  if (hat === 'sunglasses') return addSunglasses(THREE, root, head)
  if (hat === 'beads') return addBeads(THREE, root, head)
  if (hat === 'eyepatch') return addEyepatch(THREE, root, head)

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
