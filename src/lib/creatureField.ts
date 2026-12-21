import type * as T3 from 'three'
import { creatureDefBySpecies } from '@/data/creatures'
import { categoryColors } from '@/lib/theme'
import { addBlink, type Blinker } from '@/lib/blink'
import { buildAnimal, animateAnimal } from '@/lib/animalModels'
import { CAT_MODEL_URL } from '@/lib/catModel'
import { disposeModel } from '@/lib/foodModels'

// The meadow on the Creatures tab: the creatures at home wander on an oval of
// grass, and a tap on one names it. It has its own small WebGL canvas next to
// the map, so it draws at 30 frames a second at most, holds at most
// FIELD_MAX creatures, and stops while the page is hidden or off the screen.

export const FIELD_MAX = 12

export interface FieldCreature {
  id: string
  species: string
  isShiny?: boolean
  category: string
}

export interface FieldHandle {
  setCreatures: (list: FieldCreature[]) => void
  // For the e2e specs: the frame count, and where each creature stands on the canvas in CSS px.
  debug: () => { frames: number; spots: { id: string; x: number; y: number }[] }
  dispose: () => void
}

const FRAME_MS = 1000 / 30
// The meadow is an oval of these radii, in creature units (a cat is 0.8 tall).
const RX = 3.6
const RZ = 2.6
const CAT_HEIGHT = 0.8
// The creatures stand a little smaller than on the map, so 12 fit without a crowd.
const BODY_SCALE = 0.75
const TAP_SLOP_PX = 8

export async function createCreatureField(canvas: HTMLCanvasElement, onTap: (id: string) => void): Promise<FieldHandle> {
  const THREE = await import('three')
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const { clone: skeletonClone } = await import('three/examples/jsm/utils/SkeletonUtils.js')
  const { addCatHat, tintCat } = await import('@/lib/catModel')

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  const scene = new THREE.Scene()
  scene.add(new THREE.AmbientLight(0xffffff, 1.5))
  const sun = new THREE.DirectionalLight(0xffffff, 2.2)
  sun.position.set(0.5, 1, 0.7)
  scene.add(sun)

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 7.4, 7.6)
  camera.lookAt(0, 0, 0.15)

  const owned: { dispose: () => void }[] = []
  const own = <T extends { dispose: () => void }>(x: T) => { owned.push(x); return x }

  // The meadow, a darker rim, a pond, and a few bushes. All flat colours, so it
  // reads as a drawing on the paper of the page.
  const meadow = new THREE.Mesh(own(new THREE.CircleGeometry(1, 48)), own(new THREE.MeshLambertMaterial({ color: 0x9cbf6e })))
  meadow.rotation.x = -Math.PI / 2
  meadow.scale.set(RX, RZ, 1)
  const rim = new THREE.Mesh(own(new THREE.CircleGeometry(1, 48)), own(new THREE.MeshLambertMaterial({ color: 0x6f9550 })))
  rim.rotation.x = -Math.PI / 2
  rim.scale.set(RX + 0.12, RZ + 0.1, 1)
  rim.position.y = -0.02
  const pond = new THREE.Mesh(own(new THREE.CircleGeometry(1, 32)), own(new THREE.MeshLambertMaterial({ color: 0x6c9cc4 })))
  pond.rotation.x = -Math.PI / 2
  pond.scale.set(0.75, 0.42, 1)
  pond.position.set(2.0, 0.01, -0.9)
  scene.add(rim, meadow, pond)

  const bushGeo = own(new THREE.SphereGeometry(0.32, 12, 8))
  const bushMat = own(new THREE.MeshLambertMaterial({ color: 0x55803f }))
  const trunkGeo = own(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6))
  const trunkMat = own(new THREE.MeshLambertMaterial({ color: 0x7a5a3a }))
  const crownGeo = own(new THREE.ConeGeometry(0.45, 0.95, 8))
  const crownMat = own(new THREE.MeshLambertMaterial({ color: 0x3f6e3a }))
  // Obstacles the wander targets keep clear of: [x, z, radius].
  const blocks: [number, number, number][] = [[2.0, -0.9, 0.8]]
  for (const [x, z, s] of [[-2.9, -1.1, 1], [-2.4, -1.6, 0.8], [3.0, 0.8, 0.9], [0.4, -2.2, 0.75]]) {
    const b = new THREE.Mesh(bushGeo, bushMat)
    b.scale.set(s, s * 0.8, s)
    b.position.set(x, 0.18 * s, z)
    scene.add(b)
    blocks.push([x, z, 0.35 * s])
  }
  for (const [x, z] of [[-1.4, -2.0], [-3.2, 0.2]]) {
    const trunk = new THREE.Mesh(trunkGeo, trunkMat)
    trunk.position.set(x, 0.25, z)
    const crown = new THREE.Mesh(crownGeo, crownMat)
    crown.position.set(x, 0.95, z)
    scene.add(trunk, crown)
    blocks.push([x, z, 0.4])
  }

  // A soft round shadow below each creature, from one shared texture.
  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = shadowCanvas.height = 64
  const sctx = shadowCanvas.getContext('2d')!
  const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(40,55,25,0.45)')
  grad.addColorStop(1, 'rgba(40,55,25,0)')
  sctx.fillStyle = grad
  sctx.fillRect(0, 0, 64, 64)
  const shadowTex = own(new THREE.CanvasTexture(shadowCanvas))
  const shadowMat = own(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
  const shadowGeo = own(new THREE.PlaneGeometry(1, 1))

  let catTemplate: { scene: T3.Object3D; animations: T3.AnimationClip[] } | null = null
  try {
    const gltf = await new GLTFLoader().loadAsync(CAT_MODEL_URL)
    gltf.scene.updateMatrixWorld(true)
    const h = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3()).y
    if (h > 0) gltf.scene.scale.setScalar(CAT_HEIGHT / h)
    const fitted = new THREE.Group()
    fitted.add(gltf.scene)
    catTemplate = { scene: fitted, animations: gltf.animations }
  } catch {
    catTemplate = null
  }

  type Action = ReturnType<T3.AnimationMixer['clipAction']>
  interface Walker {
    id: string
    root: T3.Object3D
    shadow: T3.Mesh
    mixer: T3.AnimationMixer | null
    idle: Action | null
    walk: Action | null
    animal: boolean
    blink: Blinker
    materials: T3.Material[]
    geometries: T3.BufferGeometry[]
    walking: boolean
    x: number; z: number; tx: number; tz: number
    speed: number
    idleUntil: number
    phase: number
    hop: number
  }
  const walkers: Walker[] = []

  function freePoint(): { x: number; z: number } {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * 0.82
      const x = Math.cos(a) * r * RX
      const z = Math.sin(a) * r * RZ
      if (blocks.every(([bx, bz, br]) => Math.hypot(x - bx, z - bz) > br + 0.25)) return { x, z }
    }
    return { x: 0, z: 0.5 }
  }

  function spawn(c: FieldCreature): Walker | null {
    const def = creatureDefBySpecies(c.species)
    const color = def?.color ?? categoryColors[c.category] ?? 0x94a3b8
    let root: T3.Object3D
    let mixer: T3.AnimationMixer | null = null
    let idle: Action | null = null
    let walk: Action | null = null
    const materials: T3.Material[] = []
    const geometries: T3.BufferGeometry[] = []
    const animal = !!def?.body
    if (def?.body) {
      root = buildAnimal(THREE, def.body, color, def.color2, c.isShiny)
    } else if (catTemplate) {
      root = skeletonClone(catTemplate.scene)
      materials.push(...tintCat(THREE, root, color, c.isShiny))
      if (def?.hat) {
        const hat = addCatHat(THREE, root.children[0], def.hat)
        materials.push(...hat.materials)
        geometries.push(...hat.geometries)
      }
      mixer = new THREE.AnimationMixer(root)
      const clips = catTemplate.animations
      const idleClip = clips.find((a) => /idle/i.test(a.name)) ?? clips[0] ?? null
      const walkClip = clips.find((a) => /walk/i.test(a.name)) ?? idleClip
      idle = idleClip ? mixer.clipAction(idleClip) : null
      walk = walkClip ? mixer.clipAction(walkClip) : null
      idle?.play()
    } else {
      return null
    }
    const blink = addBlink(THREE, root)
    if (!animal) materials.push(...blink.materials)
    const p = freePoint()
    root.position.set(p.x, 0, p.z)
    root.rotation.y = Math.random() * Math.PI * 2
    root.scale.setScalar(BODY_SCALE)
    root.userData.fieldId = c.id
    const shadow = new THREE.Mesh(shadowGeo, shadowMat)
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.setScalar(0.7 * BODY_SCALE)
    shadow.position.set(p.x, 0.015, p.z)
    scene.add(root, shadow)
    return {
      id: c.id, root, shadow, mixer, idle, walk, animal, blink, materials, geometries,
      walking: false, x: p.x, z: p.z, tx: p.x, tz: p.z,
      speed: 0.45 + Math.random() * 0.3,
      idleUntil: performance.now() + Math.random() * 3000,
      phase: Math.random() * 10, hop: 0,
    }
  }

  function despawn(w: Walker) {
    w.mixer?.stopAllAction()
    scene.remove(w.root, w.shadow)
    if (w.animal) disposeModel(w.root as T3.Group)
    for (const m of w.materials) m.dispose()
    for (const g of w.geometries) g.dispose()
  }

  function setWalking(w: Walker, on: boolean) {
    if (w.walking === on) return
    w.walking = on
    const to = on ? w.walk : w.idle
    const from = on ? w.idle : w.walk
    if (to) { to.reset(); to.play() }
    if (from && to && from !== to) from.crossFadeTo(to, 0.25, false)
  }

  // A roster that did not change keeps its walkers, so nobody jumps.
  let rosterSig = ''
  function setCreatures(list: FieldCreature[]) {
    const shown = list.slice(0, FIELD_MAX)
    const sig = shown.map((c) => `${c.id}:${c.species}:${c.isShiny ? 1 : 0}`).join('|')
    if (sig === rosterSig) return
    rosterSig = sig
    const keep = new Set(shown.map((c) => c.id))
    for (let i = walkers.length - 1; i >= 0; i--) {
      if (!keep.has(walkers[i].id)) { despawn(walkers[i]); walkers.splice(i, 1) }
    }
    const have = new Set(walkers.map((w) => w.id))
    for (const c of shown) {
      if (have.has(c.id)) continue
      const w = spawn(c)
      if (w) walkers.push(w)
    }
    wake()
  }

  function tick(dt: number, now: number) {
    for (const w of walkers) {
      if (!w.walking) {
        if (now >= w.idleUntil) {
          const p = freePoint()
          w.tx = p.x; w.tz = p.z
          setWalking(w, true)
        }
      } else {
        const dx = w.tx - w.x
        const dz = w.tz - w.z
        const d = Math.hypot(dx, dz)
        if (d < 0.08) {
          setWalking(w, false)
          w.idleUntil = now + 2000 + Math.random() * 5000
        } else {
          const step = Math.min(d, w.speed * dt)
          w.x += (dx / d) * step
          w.z += (dz / d) * step
          const want = Math.atan2(dx, dz)
          const diff = Math.atan2(Math.sin(want - w.root.rotation.y), Math.cos(want - w.root.rotation.y))
          w.root.rotation.y += diff * Math.min(1, dt * 8)
        }
      }
      w.phase += dt
      if (w.hop > 0) w.hop = Math.max(0, w.hop - dt * 2.5)
      const hopY = Math.sin(w.hop * Math.PI) * 0.35
      w.root.position.set(w.x, hopY, w.z)
      w.shadow.position.set(w.x, 0.015, w.z)
      w.shadow.scale.setScalar(0.7 * BODY_SCALE * (1 - hopY * 0.8))
      if (w.animal) animateAnimal(w.root, w.walking, w.phase)
      w.mixer?.update(dt)
      w.blink.update(dt)
    }
  }

  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Keep the whole oval in view on a narrow screen.
    camera.fov = camera.aspect < 1.3 ? 34 * (1.3 / camera.aspect) ** 0.6 : 34
    camera.updateProjectionMatrix()
  }
  resize()
  const resizer = new ResizeObserver(resize)
  resizer.observe(canvas)

  // Run only while the canvas is on the screen and the page is visible.
  let onScreen = true
  const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake() })
  seen.observe(canvas)
  const onVisibility = () => wake()
  document.addEventListener('visibilitychange', onVisibility)

  let frameId = 0
  let frames = 0
  let lastDraw = 0
  let lastTick = performance.now()
  let disposed = false
  function frame(now: number) {
    frameId = 0
    if (disposed || !onScreen || document.hidden) return
    frameId = requestAnimationFrame(frame)
    if (now - lastDraw < FRAME_MS - 2) return
    lastDraw = now
    const dt = Math.min((now - lastTick) / 1000, 0.1)
    lastTick = now
    tick(dt, now)
    renderer.render(scene, camera)
    frames++
  }
  function wake() {
    if (frameId || disposed) return
    lastTick = performance.now()
    frameId = requestAnimationFrame(frame)
  }

  // A tap, not a drag of the page: the creature hops, then the page opens it.
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let down: { x: number; y: number } | null = null
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY } }
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP_PX) { down = null; return }
    down = null
    const rect = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(walkers.map((w) => w.root), true)[0]
    let id: string | undefined
    for (let o: T3.Object3D | null = hit?.object ?? null; o && !id; o = o.parent) id = o.userData.fieldId
    const w = id ? walkers.find((x) => x.id === id) : undefined
    if (!w) return
    w.hop = 1
    setWalking(w, false)
    w.idleUntil = performance.now() + 2500
    onTap(w.id)
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)

  wake()

  return {
    setCreatures,
    debug: () => ({
      frames,
      spots: walkers.map((w) => {
        const v = new THREE.Vector3(w.x, 0.3, w.z).project(camera)
        return { id: w.id, x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight }
      }),
    }),
    dispose() {
      disposed = true
      if (frameId) cancelAnimationFrame(frameId)
      resizer.disconnect()
      seen.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      for (const w of walkers) despawn(w)
      walkers.length = 0
      for (const x of owned) x.dispose()
      renderer.dispose()
    },
  }
}
