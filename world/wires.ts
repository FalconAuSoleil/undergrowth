import * as THREE from "three";
import { tint } from "./glsl";
import { height, type Layout, random } from "./layout";
import type { Uniforms } from "./meadow";

/** Separate posts have their own roots: short, branching, going nowhere in particular. */
export function roots(l: Layout, uniforms: Uniforms): THREE.LineSegments {
  const rnd = random(3);
  const pos: number[] = [];
  const meta: number[] = [];
  const strand = (x: number, y: number, z: number, len: number, birth: number, d0: number, depth: number, level: number) => {
    let dx = (rnd() - 0.5) * 0.7;
    let dz = (rnd() - 0.5) * 0.7;
    const steps = level === 0 ? 7 : 4;
    for (let i = 0; i < steps; i++) {
      const s = len / steps;
      dx += (rnd() - 0.5) * 0.75;
      dz += (rnd() - 0.5) * 0.75;
      const nx = x + dx * s;
      const ny = y - s * (0.75 + rnd() * 0.4);
      const nz = z + dz * s;
      pos.push(x, y, z, nx, ny, nz);
      meta.push(birth, d0 + (i / steps) * depth, birth, d0 + ((i + 1) / steps) * depth);
      x = nx; y = ny; z = nz;
      if (level === 0 && i > 0 && i < 5 && rnd() < 0.5) strand(x, y, z, len * 0.36, birth, d0 + (i / steps) * depth, 0.4, 1);
    }
  };
  const all = [...l.wild, ...l.press];
  const per = all.length > 2200 ? 1 : all.length > 900 ? 2 : 4;
  for (const s of all) for (let i = 0; i < per; i++) strand(s.x + (rnd() - 0.5) * 0.2, height(s.x, s.z) - 0.02, s.z + (rnd() - 0.5) * 0.2, 0.5 + rnd() * rnd() * 1.5, s.birth, 0, 1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aMeta", new THREE.Float32BufferAttribute(meta, 2));
  const mesh = new THREE.LineSegments(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float uNow; uniform float uDig; attribute vec2 aMeta; varying float vA; void main(){ vA = (1.-aMeta.y*.82)*smoothstep(aMeta.x+.02, aMeta.x+.06, uNow*1.04)*smoothstep(.35,.9,uDig); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uFocus; varying float vA; void main(){ if(vA<.01) discard; gl_FragColor = vec4(vec3(.86,.90,.80)*.80, vA*.60*mix(1.,.35,uFocus)); }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

interface Cable { points: THREE.Vector3[]; radius: number; birth: number; root: number; phase: number; kind: number }

function cables(list: Cable[]): THREE.BufferGeometry {
  const sides = 5;
  const steps = 30;
  const n = list.length * (steps + 1) * (sides + 1);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const meta = new Float32Array(n * 4);
  const kind = new Float32Array(n);
  const idx: number[] = [];
  let v = 0;
  for (const c of list) {
    const curve = new THREE.CatmullRomCurve3(c.points, false, "centripetal");
    const frames = curve.computeFrenetFrames(steps, false);
    const base = v;
    for (let i = 0; i <= steps; i++) {
      const at = curve.getPointAt(i / steps);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const nx = Math.cos(a) * frames.normals[i].x + Math.sin(a) * frames.binormals[i].x;
        const ny = Math.cos(a) * frames.normals[i].y + Math.sin(a) * frames.binormals[i].y;
        const nz = Math.cos(a) * frames.normals[i].z + Math.sin(a) * frames.binormals[i].z;
        pos.set([at.x + nx * c.radius, at.y + ny * c.radius, at.z + nz * c.radius], v * 3);
        nor.set([nx, ny, nz], v * 3);
        meta.set([i / steps, c.birth, c.root, c.phase], v * 4);
        kind[v] = c.kind;
        if (i < steps && s < sides) {
          const q = base + i * (sides + 1) + s;
          idx.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
        }
        v++;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("aMeta", new THREE.BufferAttribute(meta, 4));
  g.setAttribute("aKind", new THREE.BufferAttribute(kind, 1));
  g.setIndex(idx);
  return g;
}

/** A flower bulb, one unit wide. */
function bulb(): THREE.BufferGeometry {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const r = 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * Math.pow(t, 0.72))), 0.85) * (1 - 0.35 * t * t) + 0.045 * (1 - t);
    p.push(new THREE.Vector2(Math.max(0.012, r), t * 1.12 - 0.45));
  }
  return new THREE.LatheGeometry(p, 40);
}

/** Connected posts share a root. Every tulip of a bed hangs on the same bulb, and the bulb on its publisher. */
export function sharedRoots(l: Layout, uniforms: Uniforms): THREE.Group {
  const rnd = random(11);
  const group = new THREE.Group();
  const list: Cable[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const busy = l.tiles.length;
  const thin = busy > 260 ? 0.0095 : busy > 120 ? 0.013 : 0.019;

  l.tiles.forEach((s) => {
    const b = l.boxes[s.root];
    const y0 = height(s.x, s.z);
    const sag = 0.3 + rnd() * 0.45;
    const jx = (rnd() - 0.5) * 0.6;
    const jz = (rnd() - 0.5) * 0.6;
    list.push({
      points: [
        V(s.x, y0 - 0.02, s.z),
        V(s.x + jx * 0.3, y0 - sag, s.z + jz * 0.3),
        V(s.x * 0.5 + b.x * 0.5 + jx, (y0 + b.y) / 2 - sag * 0.2, s.z * 0.5 + b.z * 0.5 + jz),
        V(b.x + (rnd() - 0.5) * 0.3, b.y + 0.66, b.z + (rnd() - 0.5) * 0.3),
        V(b.x + (rnd() - 0.5) * 0.06, b.y + 0.2, b.z + (rnd() - 0.5) * 0.06),
      ],
      radius: thin * (0.8 + rnd() * 0.5), birth: s.birth, root: s.root, phase: rnd(), kind: b.actor,
    });
  });
  l.boxes.forEach((b, i) => {
    const a = l.actors[b.actor];
    const first = Math.min(...l.tiles.filter((t) => t.root === i).map((t) => t.birth), 1);
    for (let k = 0; k < 5; k++) {
      const j = () => (rnd() - 0.5) * 0.34;
      list.push({
        points: [V(b.x, b.y - 0.12, b.z), V(b.x + j(), b.y - 0.65, b.z + j()), V((b.x + a.x) / 2 + j(), (b.y + a.y) / 2 - 0.1, (b.z + a.z) / 2 + j()), V(a.x + j() * 0.5, a.y + 1.05, a.z + j() * 0.5), V(a.x, a.y + 0.5, a.z)],
        radius: 0.02 + rnd() * 0.014, birth: first, root: i, phase: 1 + rnd() * 0.3, kind: b.actor,
      });
    }
  });
  const g = cables(list);
  const kinds = g.getAttribute("aKind");
  const color = new Float32Array(kinds.count * 3);
  for (let i = 0; i < kinds.count; i++) color.set(tint(kinds.getX(i)), i * 3);
  g.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `attribute vec4 aMeta; attribute vec3 aColor; varying vec4 vM; varying vec3 vN; varying vec3 vW; varying vec3 vC; void main(){ vM=aMeta; vN=normal; vW=position; vC=aColor; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uNow; uniform float uDig; uniform float uRoot;
        varying vec4 vM; varying vec3 vN; varying vec3 vW; varying vec3 vC;
        void main(){
          float born = smoothstep(vM.y, vM.y+.03, uNow*1.04);
          /* Roots appear from the flowers down, as we dig. */
          float shown = vM.w < 1. ? smoothstep(.30,.72,uDig) : smoothstep(.62,.95,uDig);
          if(born < .01 || vM.x > shown*1.02) discard;
          float lit = uRoot < -.5 ? 1. : step(abs(vM.z-uRoot), .5);
          vec3 v = normalize(cameraPosition-vW), n = normalize(vN);
          float d = .45+.55*max(dot(n, normalize(vec3(.3,.8,.5))), 0.);
          /* Water, slowly rising. Each root at its own pace. */
          float sap = pow(.5+.5*sin((vM.x*2.2 + uTime*.22 + vM.w*7.)*6.2832), 8.);
          vec3 c = vC*d*.60 + (vC*.7+vec3(.3,.22,.14))*sap*.55;
          c += vC*pow(1.-max(dot(n,v),0.), 2.)*.45;
          gl_FragColor = vec4(c*mix(.16, 1., lit), 1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  group.add(mesh);

  const shape = bulb();
  const skin = (root: number, actor: number, known: boolean, late: boolean) =>
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uMine: { value: root }, uOwner: { value: actor }, uColor: { value: new THREE.Vector3(...(known ? tint(actor) : ([0.55, 0.62, 0.68] as const))) } },
      transparent: true,
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        uniform float uDig; uniform float uTime; uniform float uRoot; uniform float uMine; uniform float uOwner; uniform float uActor; uniform vec3 uColor;
        varying vec3 vN; varying vec3 vP; varying vec3 vW;
        void main(){
          float a = smoothstep(${late ? ".72,.95" : ".45,.72"}, uDig);
          if(a < .01) discard;
          vec3 v = normalize(cameraPosition-vW), n = normalize(vN);
          float ang = atan(vP.z, vP.x);
          float veins = .5+.5*sin(ang*26.+sin(vP.y*5.+ang*3.)*1.4);
          float facing = max(dot(n,v),0.);
          vec3 flesh = mix(vec3(.93,.84,.72), uColor, .38+.30*smoothstep(.1,.6,vP.y));
          vec3 c = flesh*(.24+.55*max(dot(n, normalize(vec3(.25,.75,.6))),0.))*(.86+.20*veins);
          c = mix(c, vec3(.22,.12,.06), smoothstep(.42,.62,vP.y)*.7);
          /* Lit from inside. */
          c += uColor*pow(facing, 1.6)*(.30+.07*sin(uTime*1.1));
          c += uColor*pow(1.-facing, 3.)*.55;
          float lit = uRoot < -.5 ? 1. : uMine < -.5 ? step(abs(uOwner-uActor), .5) : step(abs(uMine-uRoot), .5);
          gl_FragColor = vec4(c*mix(.3,1.,lit), a);
        }`,
    });
  l.boxes.forEach((b, i) => {
    const m = new THREE.Mesh(shape, skin(i, b.actor, true, false));
    m.position.set(b.x, b.y, b.z);
    m.scale.setScalar(0.62);
    m.userData.root = i;
    group.add(m);
  });
  l.actors.forEach((a, i) => {
    const m = new THREE.Mesh(shape, skin(-1, i, a.known, true));
    m.position.set(a.x, a.y, a.z);
    m.scale.setScalar(1.5);
    // The publisher opens its largest group.
    m.userData.root = l.boxes.map((b, k) => ({ k, b })).filter((x) => x.b.actor === i).sort((x, y) => y.b.root.postIds.length - x.b.root.postIds.length)[0]?.k;
    group.add(m);
  });
  return group;
}
