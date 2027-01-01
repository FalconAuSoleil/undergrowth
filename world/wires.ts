import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { COMMON } from "./glsl";
import { height, type Layout, random } from "./layout";
import type { Uniforms } from "./meadow";

/** Natural roots: short, branching, each on its own. Wires: all going to the same place. */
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
      fragmentShader: `uniform float uFocus; varying float vA; void main(){ if(vA<.01) discard; gl_FragColor = vec4(vec3(.95,.80,.60)*.72, vA*.62*mix(1.,.3,uFocus)); }`,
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

export const WIRE = new THREE.Color(1.0, 0.24, 0.045);

export function wires(l: Layout, uniforms: Uniforms): THREE.Group {
  const rnd = random(11);
  const group = new THREE.Group();
  const list: Cable[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const busy = l.tiles.length;
  const thin = busy > 260 ? 0.011 : busy > 120 ? 0.015 : 0.021;

  l.tiles.forEach((s) => {
    const b = l.boxes[s.root];
    const y0 = height(s.x, s.z);
    const sag = 0.35 + rnd() * 0.5;
    const jx = (rnd() - 0.5) * 0.5;
    const jz = (rnd() - 0.5) * 0.5;
    list.push({
      points: [
        V(s.x, y0 - 0.02, s.z),
        V(s.x + jx * 0.3, y0 - sag, s.z + jz * 0.3),
        V(s.x * 0.5 + b.x * 0.5 + jx, (y0 + b.y) / 2 - sag * 0.3, s.z * 0.5 + b.z * 0.5 + jz),
        V(b.x + (rnd() - 0.5) * 0.42, b.y + 0.62, b.z + (rnd() - 0.5) * 0.3),
        V(b.x + (rnd() - 0.5) * 0.4, b.y + 0.2, b.z + (rnd() - 0.5) * 0.24),
      ],
      radius: thin, birth: s.birth, root: s.root, phase: rnd(), kind: 0,
    });
  });
  l.boxes.forEach((b, i) => {
    const a = l.actors[b.actor];
    const first = Math.min(...l.tiles.filter((t) => t.root === i).map((t) => t.birth), 1);
    const end = a.known ? V(a.x, a.y + 0.3, a.z) : V(a.x, a.y, a.z);
    list.push({
      points: [V(b.x, b.y - 0.15, b.z), V(b.x + 0.1, b.y - 0.7, b.z), V((b.x + a.x) / 2, (b.y + a.y) / 2 - 0.35, (b.z + a.z) / 2), V(a.x, a.y + 0.9, a.z), end],
      radius: 0.065, birth: first, root: i, phase: 0, kind: a.known ? 1 : 2,
    });
  });
  const mesh = new THREE.Mesh(
    cables(list),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `attribute vec4 aMeta; attribute float aKind; varying vec4 vM; varying vec3 vN; varying vec3 vW; varying float vK; void main(){ vM=aMeta; vN=normal; vW=position; vK=aKind; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uNow; uniform float uDig; uniform float uRoot;
        varying vec4 vM; varying vec3 vN; varying vec3 vW; varying float vK;
        void main(){
          float born = smoothstep(vM.y, vM.y+.03, uNow*1.04);
          /* The wire is revealed from the turf down, as we dig. */
          float reach = vK < .5 ? smoothstep(.30,.72,uDig) : smoothstep(.66,.95,uDig);
          if(born < .01 || vM.x > reach*1.02) discard;
          /* A cut end: nobody documented who holds the other side. */
          if(vK > 1.5 && vM.x > .80 && fract(vM.x*46.) < .5) discard;
          float lit = uRoot < -.5 ? 1. : step(abs(vM.z-uRoot), .5);
          vec3 v = normalize(cameraPosition-vW);
          float d = .35+.65*max(dot(normalize(vN), normalize(vec3(.3,.8,.5))), 0.);
          vec3 base = vec3(.95,.20,.035);
          /* Orders travel up, from the box to the lawn, all of them at once. */
          float go = fract(vM.x + uTime*.42 + (vK<.5 ? vM.w*.05 : 0.));
          float pulse = smoothstep(.86,1.,go)*(1.-smoothstep(.985,1.,go));
          vec3 c = base*d*.62 + vec3(1.,.42,.12)*pulse*(vK<.5 ? 2.1 : 3.2);
          c += base*pow(1.-max(dot(normalize(vN),v),0.), 2.)*.5;
          c *= mix(.14, 1., lit);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  group.add(mesh);

  const boxGeo = new RoundedBoxGeometry(1.05, 0.46, 0.66, 4, 0.07);
  const nodeGeo = new RoundedBoxGeometry(1.5, 0.72, 0.95, 4, 0.1);
  const boxMat = (root: number, big: boolean) =>
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uMine: { value: root } },
      transparent: true,
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        uniform float uDig; uniform float uTime; uniform float uRoot; uniform float uMine; uniform float uNow;
        varying vec3 vN; varying vec3 vP; varying vec3 vW;
        void main(){
          float a = smoothstep(${big ? ".72,.95" : ".45,.72"}, uDig);
          if(a < .01) discard;
          vec3 v = normalize(cameraPosition-vW);
          vec3 n = normalize(vN);
          float l = .20+.62*max(dot(n, normalize(vec3(.25,.75,.6))),0.)+.35*pow(1.-max(dot(n,v),0.),3.);
          vec3 c = ${big ? "vec3(.90,.78,.62)" : "vec3(.20,.19,.185)"}*l;
          ${big
            ? "c = mix(c, vec3(.05,.035,.03), step(abs(vP.y-.02),.012)); vec2 s = vec2(abs(vP.x)-.34, vP.y+.12); if(vP.z>.4 && length(s)<.07) c = vec3(.03,.02,.02);"
            : "float led = smoothstep(.055,.035,length(vec2(vP.x-.37, vP.y-.08))); if(vP.z>.3) c += led*vec3(3.,.75,.15)*(.55+.45*step(.5,fract(uTime*.84))); if(vP.z>.3 && abs(vP.y+.06)<.05 && vP.x<.2 && vP.x>-.4) c *= .35+.5*step(.5,fract(vP.x*14.));"}
          float lit = uRoot < -.5 || uMine < -.5 ? 1. : step(abs(uMine-uRoot), .5);
          gl_FragColor = vec4(c*mix(.35,1.,lit), a);
        }`,
    });
  l.boxes.forEach((b, i) => {
    const m = new THREE.Mesh(boxGeo, boxMat(i, false));
    m.position.set(b.x, b.y, b.z);
    m.rotation.y = b.rug.rot * 0.5;
    m.userData.root = i;
    group.add(m);
  });
  l.actors.forEach((a) => {
    if (!a.known) return;
    const m = new THREE.Mesh(nodeGeo, boxMat(-1, true));
    m.position.set(a.x, a.y, a.z);
    group.add(m);
  });
  return group;
}
