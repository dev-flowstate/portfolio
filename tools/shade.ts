import { AddEquation, Box3, BufferAttribute, BufferGeometry, CustomBlending, DataUtils, DepthTexture, DoubleSide, FloatType, HalfFloatType, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, OneFactor, OrthographicCamera, Points, Scene, ShaderMaterial, Sphere, Vector3, WebGLRenderTarget, type Material, type Object3D, type WebGLRenderer } from 'three'

const W = 512
const SIDE = 640

/** Works out how much open sky each point of a group of things can see, by looking at the group from many sides. */
export function shade(renderer: WebGLRenderer, root: Object3D, wear: (m: Mesh) => number = () => 128, views = 64) {
  root.updateWorldMatrix(true, true)
  const meshes: Mesh[] = []
  root.traverse((o) => o instanceof Mesh && o.geometry.attributes.aAo && meshes.push(o))
  const starts: number[] = []
  let total = 0
  for (const m of meshes) {
    starts.push(total)
    total += m.geometry.attributes.position.count
  }
  const H = Math.ceil(total / W)
  const ball = new Box3().setFromObject(root).getBoundingSphere(new Sphere())
  const seen = new WebGLRenderTarget(W, H, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })
  const from = new WebGLRenderTarget(SIDE, SIDE, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(SIDE, SIDE, FloatType) })
  const eye = new OrthographicCamera(-ball.radius, ball.radius, ball.radius, -ball.radius, 0, ball.radius * 2)
  const block = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false })
  const count = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    uniforms: { uBase: { value: 0 }, uEye: { value: new Matrix4() }, uDir: { value: new Vector3() }, uDepth: { value: from.depthTexture } },
    vertexShader: /* glsl */ `uniform float uBase; uniform mat4 uEye; uniform vec3 uDir; uniform sampler2D uDepth; varying vec2 vR;
      void main(){ float id=uBase+float(gl_VertexID); vec4 w=modelMatrix*vec4(position,1.); vec3 n=normalize(mat3(modelMatrix)*normal); w.xyz+=n*.022; vec4 l=uEye*w; vec3 q=l.xyz*.5+.5;
      float c=max(dot(n,uDir),0.); vR=vec2(c*step(q.z,textureLod(uDepth,q.xy,0.).r+.0004),c); gl_Position=vec4((vec2(mod(id,${W}.),floor(id/${W}.))+.5)/vec2(${W}.,${H}.)*2.-1.,0.,1.); gl_PointSize=1.; }`,
    fragmentShader: 'varying vec2 vR; void main(){ gl_FragColor=vec4(vR,0.,1.); }',
  })
  const things = new Scene()
  const dots = new Scene()
  const old: Material[] = []
  meshes.forEach((m, i) => {
    old.push(m.material as Material)
    const copy = new Mesh(m.geometry, block)
    copy.matrixAutoUpdate = false
    copy.matrix.copy(m.matrixWorld)
    things.add(copy)
    const p = new Points(m.geometry, count)
    p.matrixAutoUpdate = false
    p.matrix.copy(m.matrixWorld)
    p.frustumCulled = false
    p.onBeforeRender = () => {
      count.uniforms.uBase.value = starts[i]
      count.uniformsNeedUpdate = true
    }
    dots.add(p)
  })
  const auto = renderer.autoClear
  renderer.autoClear = false
  renderer.setRenderTarget(seen)
  renderer.setClearColor(0, 0)
  renderer.clear()
  for (let i = 0; i < views; i++) {
    const y = 1 - ((i + 0.5) * 2) / views
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.399963
    const dir = count.uniforms.uDir.value.set(Math.cos(a) * r, y, Math.sin(a) * r)
    eye.position.copy(ball.center).addScaledVector(dir, ball.radius)
    eye.up.set(0, Math.abs(y) > 0.95 ? 0 : 1, Math.abs(y) > 0.95 ? 1 : 0)
    eye.lookAt(ball.center)
    eye.updateMatrixWorld()
    count.uniforms.uEye.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    renderer.setRenderTarget(from)
    renderer.clear()
    renderer.render(things, eye)
    renderer.setRenderTarget(seen)
    renderer.render(dots, eye)
  }
  const px = new Uint16Array(W * H * 4)
  renderer.readRenderTargetPixels(seen, 0, 0, W, H, px)
  renderer.setRenderTarget(null)
  renderer.autoClear = auto
  meshes.forEach((m, i) => {
    const n = m.geometry.attributes.position.count
    const out = new Uint8Array(n * 2)
    const w = wear(m)
    for (let k = 0; k < n; k++) {
      const at = (starts[i] + k) * 4
      const f = DataUtils.fromHalfFloat(px[at]) / Math.max(DataUtils.fromHalfFloat(px[at + 1]), 1e-3)
      out[k * 2] = Math.min(255, Math.round(255 * (0.12 + 0.88 * f) ** 0.8))
      out[k * 2 + 1] = w < 0 ? (m.geometry.attributes.aAo as BufferAttribute).array[k * 2 + 1] : w
    }
    // the same shape can stand in several places, each with its own shade
    const g = new BufferGeometry()
    for (const k of ['position', 'normal', 'uv']) if (m.geometry.attributes[k]) g.setAttribute(k, m.geometry.attributes[k])
    if (m.geometry.index) g.setIndex(m.geometry.index)
    for (const q of m.geometry.groups) g.addGroup(q.start, q.count, q.materialIndex)
    g.setAttribute('aAo', new BufferAttribute(out, 2, true))
    m.geometry = g
  })
  void old
  for (const x of [seen, from, block, count]) x.dispose()
}
