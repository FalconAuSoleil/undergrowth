import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COMMON, tint } from "./glsl";
import type { Platform } from "../lib/types";
import { height, type Layout, R, random, type Spot } from "./layout";

export type Uniforms = Record<string, THREE.IUniform>;

export const NETS: Platform[] = ["tiktok", "instagram", "youtube", "facebook", "press"];
const netsOf = (spots: Spot[]): [Float32Array, number] => [Float32Array.from(spots, (s) => NETS.indexOf(s.post.platform)), 1];

/** A single blade: a strip that narrows to a point. */
function blade(segments: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    pos.push(-1, t, 0, 1, t, 0);
  }
  pos.push(0, 1, 0);
  for (let i = 0; i < segments - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const l = (segments - 1) * 2;
  idx.push(l, l + 1, l + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function instanced(base: THREE.BufferGeometry, count: number, attrs: Record<string, [Float32Array, number]>) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
  for (const [k, [data, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(data, size));
  g.instanceCount = count;
  return g;
}

/** Grass is only the ground. It stands for nothing: every flower is a post, and no blade is. */
export function grass(l: Layout, uniforms: Uniforms, count: number): THREE.Mesh {
  const rnd = random(21);
  const place = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  const meta = new Float32Array(count * 3);
  for (let k = 0; k < count; k++) {
    const a = rnd() * Math.PI * 2;
    const q = Math.sqrt(rnd()) * R * 1.005;
    place.set([Math.cos(a) * q, Math.sin(a) * q, rnd() * Math.PI * 2, 0.2 + rnd() * 0.8], k * 4);
    shape.set([0.16 + rnd() * rnd() * 0.3, 0.013 + rnd() * 0.014, rnd(), rnd()], k * 4);
    meta.set([-1, -9, rnd()], k * 3);
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute vec4 iPlace; attribute vec4 iShape; attribute vec3 iMeta;
      varying float vT; varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vHot; varying float vSide; varying float vSun;
      void main(){
        float t = position.y;
        float grow = smoothstep(iMeta.x, iMeta.x+.035, uNow*1.04);
        grow = grow*(1.+.25*sin(grow*3.14159));
        vec2 p = iPlace.xy;
        vec4 m = mapAt(p);
        /* Grass is short beside a path, and does not grow on it. */
        float h = iShape.x*grow*(1.-smoothstep(.12,.75,m.r))*(1.-m.g);
        float hot = step(abs(iMeta.y-uHover), .5);
        h *= 1.+.55*hot;
        vec2 w = wind(p);
        vec2 face = vec2(cos(iPlace.z), sin(iPlace.z));
        /* At the rim the grass hangs over the edge. */
        float rim = smoothstep(.955, 1.02, length(p)/10.);
        vec2 lean = face.yx*vec2(-1,1)*iPlace.w*.5 + w*(.5+.5*iMeta.z) + normalize(p+1e-4)*rim*.95;
        float bend = t*t;
        vec3 pos = vec3(p.x, ground(p), p.y);
        /* Never thinner than a pixel, or blades break into dots against the sky. */
        float wide = max(iShape.y*(1.-t*.45)*(1.+hot*.5), .8*uPixel*distance(cameraPosition, pos));
        pos.xz += face*position.x*wide*step(.002,h);
        pos.xz += lean*bend*h;
        pos.y += h*t*(1.-.34*min(dot(lean,lean),2.2)*t);
        vT = t; vHot = hot; vSide = position.x; vW = pos;
        vN = normalize(vec3(-face.y, .0, face.x) + vec3(lean.x,0.,lean.y)*.35);
        /* Cool and warm greens drift across the meadow, slowly enough to read as light, not as a patchwork. */
        float drift = fbm(p*.13+4.), fine = noise(p*1.1);
        vec3 deep = mix(vec3(.030,.095,.028), vec3(.055,.105,.018), drift);
        vec3 tip = mix(vec3(.145,.33,.085), vec3(.33,.43,.105), smoothstep(.25,.75,drift*.65+fine*.18+iShape.z*.3));
        tip = mix(tip, vec3(.62,.55,.28), step(.94, iShape.w)*.7);
        vCol = mix(deep*.45, mix(deep, tip, smoothstep(.1,1.,t)), smoothstep(0.,.5,t));
        vCol *= .82+.36*iShape.z;
        vSun = 1.-.55*clouds(p);
        gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying float vT; varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vHot; varying float vSide; varying float vSun;
      void main(){
        vec3 v = normalize(cameraPosition-vW);
        vec3 n = normalize(vN + vec3(0.,.55,0.) + cross(vN, vec3(0.,1.,0.))*vSide*.6);
        float d = max(dot(n, uSun), 0.)*.75 + max(dot(-n, uSun), 0.)*.3;
        float through = pow(max(dot(-v, uSun), 0.), 2.5)*vT;
        vec3 c = vCol*(vec3(.46,.56,.66) + vec3(1.35,1.18,.86)*d*vSun);
        c += vCol*vec3(1.6,1.35,.42)*through*vSun*1.15;
        vec3 hv = normalize(v+uSun);
        c += vec3(1.,.95,.78)*pow(max(dot(n,hv),0.), 30.)*.09*vT*vSun;
        c = mix(c, vec3(1.5,1.4,.8), vHot*.6*vT);
        c = moonlit(c)*mix(1., .72, uFocus*(1.-uDig));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(instanced(blade(5), count, { iPlace: [place, 4], iShape: [shape, 4], iMeta: [meta, 3] }), mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** News articles: daisies. All the same size, because newspapers do not show how many people read them. */
export function daisies(l: Layout, uniforms: Uniforms): THREE.Mesh {
  const rnd = random(5);
  const petals = 12;
  const pos: number[] = [];
  const idx: number[] = [];
  const kind: number[] = [];
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const lift = p % 2 ? 0.05 : 0;
    const o = pos.length / 3;
    const at = (r: number, side: number, y: number) => pos.push(c * r - s * side, y + lift, s * r + c * side);
    at(0.18, 0, 0.02); at(0.6, 0.15, 0.12); at(0.92, 0.1, 0.09); at(1, 0, 0.04); at(0.92, -0.1, 0.09); at(0.6, -0.15, 0.12);
    kind.push(1, 1.4, 1.7, 1.8, 1.7, 1.4);
    idx.push(o, o + 1, o + 5, o + 1, o + 2, o + 5, o + 2, o + 4, o + 5, o + 2, o + 3, o + 4);
  }
  const o = pos.length / 3;
  pos.push(0, 0.24, 0);
  kind.push(3);
  for (let i = 0; i < 10; i++) {
    pos.push(Math.cos((i / 10) * 6.2832) * 0.29, 0.09, Math.sin((i / 10) * 6.2832) * 0.29);
    kind.push(2.5);
    idx.push(o, o + 1 + ((i + 1) % 10), o + 1 + i);
  }
  const st = pos.length / 3;
  pos.push(-0.045, 0, 0, 0.045, 0, 0, -0.045, -1, 0, 0.045, -1, 0);
  kind.push(0, 0, 0, 0);
  idx.push(st, st + 1, st + 2, st + 1, st + 3, st + 2);
  const base = new THREE.BufferGeometry();
  base.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  base.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
  base.setIndex(idx);
  const n = l.press.length;
  const place = new Float32Array(n * 4);
  const meta = new Float32Array(n * 3);
  l.press.forEach((s, i) => {
    place.set([s.x, s.z, rnd() * 6.28, 0.15 + rnd() * 0.05], i * 4);
    meta.set([s.birth, l.own.length + l.tulips.length + i, 0.42 + rnd() * 0.2], i * 3);
  });
  const mesh = new THREE.Mesh(
    instanced(base, n, { iPlace: [place, 4], iMeta: [meta, 3], iNet: netsOf(l.press) }),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 iPlace; attribute vec3 iMeta; attribute float aKind; attribute float iNet;
        varying vec3 vCol;
        void main(){
          float grow = smoothstep(iMeta.x, iMeta.x+.03, uNow*1.04)*shown(iNet);
          float hot = step(abs(iMeta.y-uHover), .5);
          float c = cos(iPlace.z), s = sin(iPlace.z);
          vec2 w = wind(iPlace.xy)*.4;
          vec3 p = position;
          bool stem = aKind < .5;
          float k = stem ? -p.y : 0.;
          p.xz *= stem ? .16 : iPlace.w*grow*(1.+hot*.6);
          p.y = stem ? 0. : p.y*iPlace.w*grow;
          p.xz = mat2(c,-s,s,c)*p.xz;
          float h = iMeta.z*grow*(1.-k);
          vec3 pos = vec3(iPlace.x, ground(iPlace.xy)+h, iPlace.y) + p;
          pos.xz += w*h;
          /* Daisies look at the sun. */
          vec2 tilt = -uSun.xz*.35 + normalize(w+1e-4)*.25;
          if(!stem) pos.y -= dot(p.xz, tilt);
          vCol = stem ? vec3(.10,.22,.05) : aKind < 2. ? mix(vec3(.72,.74,.70), vec3(1.06,1.05,1.02), aKind-.9) : mix(vec3(.85,.42,.02), vec3(1.05,.70,.06), (aKind-2.5)*2.);
          vCol = moonlit(vCol*(1.-.25*clouds(iPlace.xy)))*mix(1., .72, uFocus*(1.-uDig));
          gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader: `varying vec3 vCol; void main(){ gl_FragColor = vec4(vCol,1.); }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** One tulip, one unit high: stem, two leaves, six petals. aPart: 0 stem, 1 leaf, 2 petal. aT: position along the part. */
function tulip(): THREE.BufferGeometry {
  const sheet = (cols: number, rows: number, part: number, at: (u: number, t: number) => [number, number, number]) => {
    const pos: number[] = [];
    const ts: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      pos.push(...at((i / cols) * 2 - 1, j / rows));
      ts.push(j / rows);
      if (i < cols && j < rows) { const a = j * (cols + 1) + i; idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aT", new THREE.Float32BufferAttribute(ts, 1));
    g.setAttribute("aPart", new THREE.Float32BufferAttribute(ts.map(() => part), 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const parts = [sheet(4, 3, 0, (u, t) => [Math.cos(u * Math.PI) * 0.017, t * 0.74, Math.sin(u * Math.PI) * 0.017])];
  for (const side of [0, 1]) parts.push(sheet(2, 5, 1, (u, t) => {
    const a = side * Math.PI + 0.4;
    const w = 0.06 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)) * (1 - t * 0.3);
    const out = 0.03 + 0.17 * t * t + 0.04 * t;
    return [Math.cos(a) * (out - 0.03 * u * u) - Math.sin(a) * u * w, t * (side ? 0.5 : 0.58) - 0.08 * t * t * t, Math.sin(a) * (out - 0.03 * u * u) + Math.cos(a) * u * w];
  }));
  for (let p = 0; p < 6; p++) parts.push(sheet(4, 5, 2, (u, t) => {
    const inner = p % 2;
    const wide = 0.72 * Math.pow(Math.sin(Math.PI * (0.2 + 0.78 * t)), 0.6);
    const a = (p / 6) * Math.PI * 2 + u * wide;
    const r = (inner ? 0.088 : 0.1) * Math.pow(Math.sin(Math.PI * (0.1 + 0.62 * t)), 0.75) * (1 + 0.1 * t * (1 - u * u));
    return [Math.cos(a) * r, 0.715 + t * 0.285 - 0.05 * u * u * t, Math.sin(a) * r];
  }));
  return mergeGeometries(parts)!;
}

/** Never hidden by the grass, whatever its views. */
export const tulipOf = (s: Spot): number => 0.8 + (s.tall - 0.38) * 0.6;

/** Posts that share the same words: tulips in rows, one colour per group. A tulip grows with its views too. */
export function tulips(l: Layout, uniforms: Uniforms): THREE.Group {
  const group = new THREE.Group();
  const n = l.tulips.length;
  const place = new Float32Array(n * 4);
  const meta = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  l.tulips.forEach((s, i) => {
    place.set([s.x, s.z, s.rot, tulipOf(s)], i * 4);
    meta.set([s.birth, l.own.length + i, s.group], i * 3);
    color.set(tint(s.group), i * 3);
  });
  const flowersMesh = new THREE.Mesh(
    instanced(tulip(), n, { iPlace: [place, 4], iMeta: [meta, 3], iColor: [color, 3], iNet: netsOf(l.tulips) }),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${COMMON}
        uniform float uRoot;
        attribute vec4 iPlace; attribute vec3 iMeta; attribute vec3 iColor; attribute float aT; attribute float aPart; attribute float iNet;
        varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vT; varying float vPetal; varying float vSun;
        void main(){
          float k = clamp((uNow*1.04-iMeta.x)/.03, 0., 1.);
          float up = k*k*(3.-2.*k)*shown(iNet), open = smoothstep(.55, 1., k);
          /* Taken away: one after the other, from left to right. */
          up *= 1.-smoothstep(0., .35, uGone*1.35-(iPlace.x*.05+.5));
          float hot = step(abs(iMeta.y-uHover), .5);
          float c = cos(iPlace.z), s = sin(iPlace.z);
          vec3 p = position;
          if(aPart > 1.5) p.xz *= mix(.45, 1., open);
          /* A tall tulip has a longer stem more than a wider cup. */
          p *= vec3(mix(1., iPlace.w, .55), iPlace.w, mix(1., iPlace.w, .55))*up*(1.+hot*.25);
          p.xz = mat2(c,s,-s,c)*p.xz;
          /* The whole bed moves as one. */
          float sway = sin(uTime*1.15)*.05+.05;
          float y = position.y*position.y;
          p.xz += vec2(.85,.52)*sway*y*up;
          vec3 pos = vec3(iPlace.x, ground(iPlace.xy)+.03, iPlace.y)+p;
          vec3 n = normal; n.xz = mat2(c,s,-s,c)*n.xz;
          vN = n; vW = pos; vT = aT; vPetal = step(1.5, aPart);
          vec3 green = mix(vec3(.05,.13,.05), vec3(.20,.38,.16), aPart > .5 ? aT : .4);
          vec3 petal = mix(iColor*vec3(.62,.5,.55), iColor, smoothstep(0.,.6,aT));
          petal = mix(petal, min(iColor*1.1+.14, vec3(1.15)), smoothstep(.7,1.,aT)*.55);
          vCol = mix(green, petal, vPetal);
          float lit = uRoot < -.5 ? 1. : mix(.45, 1., step(abs(iMeta.z-uRoot), .5));
          vCol *= lit; vCol = mix(vCol, vec3(1.3,1.25,1.05), hot*.35);
          vSun = 1.-.4*clouds(iPlace.xy);
          gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vT; varying float vPetal; varying float vSun;
        void main(){
          vec3 v = normalize(cameraPosition-vW);
          vec3 n = normalize(vN); if(dot(n,v) < 0.) n = -n;
          float d = max(dot(n, uSun), 0.);
          float through = max(dot(-n, uSun), 0.);
          vec3 c = vCol*(vec3(.42,.47,.56) + vec3(1.15,1.05,.88)*d*vSun + vec3(1.0,.72,.5)*through*vSun*mix(.35,.85,vPetal));
          c *= mix(.72,1.,smoothstep(0.,.35,vT));
          c += vec3(1.,.95,.9)*pow(1.-max(dot(n,v),0.), 3.)*.10*vPetal;
          c += vec3(1.)*pow(max(dot(normalize(v+uSun), n),0.), 40.)*.14*vPetal*vSun;
          gl_FragColor = vec4(mix(c, moonlit(c)*1.5+vCol*vPetal*.16, uDig), 1.);
        }`,
    }),
  );
  flowersMesh.frustumCulled = false;

  // Tilled earth under each bed, one ridge per row.
  l.beds.forEach((rug) => {
    const pad = 0.16;
    const g = new THREE.PlaneGeometry(rug.w + pad * 2, rug.d + pad * 2, Math.min(60, Math.ceil(rug.w * 5) + 2), Math.min(220, rug.rows * 6 + 4));
    g.rotateX(-Math.PI / 2);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const local = new Float32Array(p.count * 2);
    const c = Math.cos(rug.rot);
    const s = Math.sin(rug.rot);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const v = p.getZ(i);
      const ridge = 0.5 + 0.5 * Math.cos(((v + rug.d / 2) / rug.gap) * Math.PI * 2 + Math.PI);
      const edge = Math.min(rug.w / 2 + pad - Math.abs(u), rug.d / 2 + pad - Math.abs(v));
      local.set([edge, ridge], i * 2);
      const x = rug.x + u * c - v * s;
      const z = rug.z + u * s + v * c;
      p.setXYZ(i, x, height(x, z) + 0.008 + 0.05 * ridge * Math.min(1, edge * 6), z);
    }
    g.setAttribute("aLocal", new THREE.BufferAttribute(local, 2));
    const birth = Math.min(1, ...l.tulips.filter((t) => t.group === rug.group && Math.hypot(t.x - rug.x, t.z - rug.z) < rug.w + rug.d).map((t) => t.birth));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uBirth: { value: birth } },
      vertexShader: `attribute vec2 aLocal; varying vec2 vL; varying vec3 vW; void main(){ vL = aLocal; vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        ${COMMON} uniform float uBirth; varying vec2 vL; varying vec3 vW;
        void main(){
          float crumbs = noise(vW.xz*22.)*.6+noise(vW.xz*55.)*.4;
          if(vL.x < .07*noise(vW.xz*9.)+.02 || uNow*1.04 < uBirth-.01) discard;
          vec3 c = mix(vec3(.045,.024,.014), vec3(.20,.115,.062), vL.y*.75+crumbs*.35)*(.65+.55*crumbs);
          gl_FragColor = vec4(moonlit(c*(1.-.3*clouds(vW.xz))), 1.);
        }`,
    }));
    group.add(m);
  });
  group.add(flowersMesh);
  return group;
}

/** One sunflower head, one unit wide, looking along +y. aKind: 1 petal, 2 disc. aT: from the heart to the tip. */
function head(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const t: number[] = [];
  const kind: number[] = [];
  const idx: number[] = [];
  for (let ring = 0; ring < 2; ring++) for (let p = 0; p < 15; p++) {
    const a = ((p + ring * 0.5) / 15) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const len = ring ? 0.94 : 1;
    const o = pos.length / 3;
    for (const [r, side, y] of [[0.3, 0.055, 0], [0.3, -0.055, 0], [0.62, 0.125, 0.07], [0.62, -0.125, 0.07], [0.86, 0.08, 0.05], [0.86, -0.08, 0.05], [1, 0, -0.03]]) {
      pos.push(c * r * len - s * side, y + ring * 0.045, s * r * len + c * side);
      nor.push(-s * side * 3.2, 1, c * side * 3.2);
      t.push((r - 0.3) / 0.7);
      kind.push(1);
    }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6);
  }
  const rings = [[0.02, 0.15], [0.16, 0.14], [0.29, 0.1], [0.38, 0.02]];
  const o = pos.length / 3;
  rings.forEach(([r, y], j) => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      nor.push(Math.cos(a) * r * 1.6, 1, Math.sin(a) * r * 1.6);
      t.push(r / 0.38);
      kind.push(2);
      if (j < 3) { const k = (i + 1) % 16; idx.push(o + j * 16 + i, o + j * 16 + k, o + (j + 1) * 16 + i, o + j * 16 + k, o + (j + 1) * 16 + k, o + (j + 1) * 16 + i); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aT", new THREE.Float32BufferAttribute(t, 1));
  g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  return g;
}

/** Stem and leaves, one unit high. aKind 0. */
function stalk(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const t: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= 5; j++) for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    pos.push(Math.cos(a), j / 5, Math.sin(a)); nor.push(Math.cos(a), 0, Math.sin(a)); t.push(-1);
    if (i < 5 && j < 5) { const q = j * 6 + i; idx.push(q, q + 1, q + 6, q + 1, q + 7, q + 6); }
  }
  for (const [at, turn, size] of [[0.3, 0.3, 0.3], [0.45, 2.5, 0.27], [0.62, 4.4, 0.2]]) {
    const o = pos.length / 3;
    for (let j = 0; j <= 4; j++) for (const side of [-1, 0, 1]) {
      const u = j / 4;
      const r = size * u;
      const w = size * 0.42 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) * side;
      pos.push(Math.cos(turn) * r - Math.sin(turn) * w, at + size * (0.5 * u - 0.75 * u * u) + Math.abs(side) * 0.02, Math.sin(turn) * r + Math.cos(turn) * w);
      nor.push(-Math.sin(turn) * side * 0.3, 1, Math.cos(turn) * side * 0.3);
      t.push(u);
      if (j < 4 && side < 1) { const q = o + j * 3 + side + 1; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aT", new THREE.Float32BufferAttribute(t, 1));
  g.setAttribute("aKind", new THREE.Float32BufferAttribute(t.map(() => 0), 1));
  g.setIndex(idx);
  return g;
}

/** From lemon to rust: no two people say it the same way. */
const SUNS: [number, number, number][] = [[1.0, 0.72, 0.05], [1.0, 0.6, 0.03], [1.0, 0.82, 0.22], [0.98, 0.46, 0.04], [1.0, 0.88, 0.5], [0.82, 0.3, 0.05]];

/** How wide a sunflower is for its height. Also used to find the flower under the pointer. */
export const headOf = (s: Spot, spacing: number): number => Math.min(0.13 + s.tall * 0.22, 0.42 + spacing * 0.42);

/** Posts with their own words: sunflowers. The more people saw the post, the taller it stands. */
export function sunflowers(l: Layout, uniforms: Uniforms): THREE.Mesh {
  const rnd = random(33);
  const n = l.own.length;
  const place = new Float32Array(n * 4);
  const meta = new Float32Array(n * 4);
  const color = new Float32Array(n * 3);
  l.own.forEach((s, i) => {
    place.set([s.x, s.z, s.rot, s.tall * (0.92 + rnd() * 0.16)], i * 4);
    meta.set([s.birth, i, headOf(s, l.spacing), rnd()], i * 4);
    const c = SUNS[Math.floor(rnd() ** 1.5 * SUNS.length)];
    const k = 0.9 + rnd() * 0.15;
    color.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
  });
  const mesh = new THREE.Mesh(
    instanced(mergeGeometries([stalk(), head()])!, n, { iPlace: [place, 4], iMeta: [meta, 4], iColor: [color, 3], iNet: netsOf(l.own) }),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 iPlace; attribute vec4 iMeta; attribute vec3 iColor; attribute float aT; attribute float aKind; attribute float iNet;
        varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vT; varying float vKind; varying float vSun; varying vec2 vDisc;
        void main(){
          float k = clamp((uNow*1.04-iMeta.x)/.035, 0., 1.);
          float up = k*k*(3.-2.*k), open = smoothstep(.5, 1., k);
          up *= (1.+.12*sin(up*3.14159))*shown(iNet);
          float hot = step(abs(iMeta.y-uHover), .5);
          float tall = iPlace.w*up*(1.+hot*.12);
          float c = cos(iPlace.z), s = sin(iPlace.z);
          vec3 foot = vec3(iPlace.x, ground(iPlace.xy), iPlace.y);
          vec2 w = wind(iPlace.xy);
          vec2 lean = w*.16 + vec2(c,s)*.07;
          /* Flowers turn to the visitor, a little. */
          vec3 to = cameraPosition-foot;
          vec3 look = normalize(vec3(0.,.62,0.)+normalize(vec3(to.x,0.,to.z)+1e-4)*.9+vec3(c,0.,s)*.28+vec3(w.x,0.,w.y)*.25);
          vec3 pos, n;
          if(aKind < .5){
            vec3 p = position;
            if(aT < 0.) p.xz *= max((.018+.012*iPlace.w)*(1.-.35*p.y), .7*uPixel*distance(cameraPosition, foot));
            else p.xz *= mix(1., tall, .6);
            p.xz = mat2(c,s,-s,c)*p.xz;
            n = normal; n.xz = mat2(c,s,-s,c)*n.xz;
            pos = foot+vec3(p.x, p.y*tall, p.z);
            pos.xz += lean*p.y*p.y*tall;
          } else {
            vec3 x = normalize(cross(vec3(0.,1.,0.), look)), z = cross(x, look);
            float size = iMeta.z*mix(.25, 1., open)*up*(1.+hot*.35);
            float a = iMeta.w*6.28, ca = cos(a), sa = sin(a);
            vec3 p = position; p.xz = mat2(ca,sa,-sa,ca)*p.xz;
            vec3 q = normal; q.xz = mat2(ca,sa,-sa,ca)*q.xz;
            /* A closed bud opens. */
            p.y += (1.-open)*length(p.xz)*.9;
            pos = foot+vec3(lean.x,1.,lean.y)*tall + (x*p.x+look*p.y+z*p.z)*size;
            n = x*q.x+look*q.y+z*q.z;
          }
          vN = n; vW = pos; vT = aT; vKind = aKind; vDisc = position.xz;
          vec3 green = mix(vec3(.07,.17,.04), vec3(.22,.40,.12), aT < 0. ? position.y : aT);
          vec3 petal = mix(iColor*vec3(.80,.52,.5), min(iColor*1.06+vec3(0.,.03,.02), vec3(1.1)), smoothstep(0.,.7,aT));
          vCol = aKind < .5 ? green : petal;
          vCol = mix(vCol, vec3(1.3,1.25,1.0), hot*.25);
          vSun = 1.-.35*clouds(iPlace.xy);
          gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vT; varying float vKind; varying float vSun; varying vec2 vDisc;
        void main(){
          vec3 v = normalize(cameraPosition-vW);
          vec3 n = normalize(vN); if(dot(n,v) < 0.) n = -n;
          vec3 base = vCol;
          if(vKind > 1.5){
            /* Seeds in a spiral. */
            float r = length(vDisc), a = atan(vDisc.y, vDisc.x);
            float seeds = sin(a*13.+r*52.)*sin(a*21.-r*40.);
            base = mix(vec3(.10,.05,.02), vec3(.36,.19,.05), smoothstep(.1,.38,r)) * (1.+.35*seeds);
          }
          float d = max(dot(n, uSun), 0.), through = max(dot(-n, uSun), 0.);
          vec3 c = base*(vec3(.50,.53,.58) + vec3(1.05,.96,.80)*d*vSun + vec3(.95,.72,.35)*through*vSun*(vKind < 1.5 ? .75 : .1));
          c *= mix(1., .72, uFocus*(1.-uDig));
          gl_FragColor = vec4(moonlit(c), 1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
