import * as THREE from "three";
import { COMMON } from "./glsl";
import { type Layout, random } from "./layout";

export type Uniforms = Record<string, THREE.IUniform>;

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
  g.setAttribute("position", base.getAttribute("position"));
  if (base.getAttribute("normal")) g.setAttribute("normal", base.getAttribute("normal"));
  for (const [k, [data, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(data, size));
  g.instanceCount = count;
  return g;
}

/** Wild grass: each post is a tuft, each tuft is different, and the wind never treats two blades alike. */
export function wildGrass(l: Layout, uniforms: Uniforms, budget: number): THREE.Mesh {
  const rnd = random(21);
  const per = Math.max(8, Math.min(150, Math.round(budget / Math.max(1, l.wild.length))));
  const count = l.wild.length * per;
  const place = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  const meta = new Float32Array(count * 3);
  const spread = Math.min(0.85, l.spacing * 0.95);
  let k = 0;
  l.wild.forEach((s, i) => {
    const vigour = 0.72 + rnd() * 0.62;
    const hue = rnd();
    for (let b = 0; b < per; b++, k++) {
      const a = rnd() * Math.PI * 2;
      const q = Math.sqrt(rnd()) * spread;
      place.set([s.x + Math.cos(a) * q, s.z + Math.sin(a) * q, rnd() * Math.PI * 2, 0.25 + rnd() * 0.75], k * 4);
      shape.set([(0.34 + rnd() * 0.46) * vigour * (1 - 0.35 * (q / spread)), 0.011 + rnd() * 0.013, hue * 0.6 + rnd() * 0.4, Math.max(0, s.story)], k * 4);
      meta.set([s.birth, i, rnd()], k * 3);
    }
  });
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute vec4 iPlace; attribute vec4 iShape; attribute vec3 iMeta;
      varying float vT; varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vHot;
      void main(){
        float t = position.y;
        float grow = smoothstep(iMeta.x, iMeta.x+.035, uNow*1.04);
        grow = grow*(1.+.25*sin(grow*3.14159));
        float h = iShape.x*grow;
        float hot = step(abs(iMeta.y-uHover), .5);
        h *= 1.+.45*hot;
        vec2 p = iPlace.xy;
        vec2 w = wind(p);
        vec2 face = vec2(cos(iPlace.z), sin(iPlace.z));
        vec2 lean = face.yx*vec2(-1,1)*iPlace.w*.42 + w*(.55+.45*iMeta.z);
        float bend = t*t;
        vec3 pos = vec3(p.x, ground(p), p.y);
        pos.xz += face*position.x*iShape.y*(1.-t*.55)*(1.+hot*.5);
        pos.xz += lean*bend*h;
        pos.y += h*t*(1.-.32*dot(lean,lean)*t);
        vT = t; vHot = hot;
        vec3 n = normalize(vec3(-face.y, .55, face.x));
        vN = n; vW = pos;
        float s = iShape.w;
        /* Each story is its own species: sage, straw, fern, heather, rush. */
        vec3 a = s<.5 ? vec3(.155,.215,.045) : s<1.5 ? vec3(.30,.255,.075) : s<2.5 ? vec3(.085,.19,.07) : s<3.5 ? vec3(.27,.165,.115) : s<4.5 ? vec3(.13,.205,.125) : vec3(.215,.235,.05);
        vec3 tip = s<.5 ? vec3(.62,.66,.20) : s<1.5 ? vec3(.93,.74,.33) : s<2.5 ? vec3(.34,.58,.20) : s<3.5 ? vec3(.80,.49,.37) : s<4.5 ? vec3(.47,.64,.43) : vec3(.78,.72,.25);
        vCol = mix(a*.34, mix(a, tip, smoothstep(.15,1.,t)), smoothstep(0.,.55,t));
        vCol *= .78+.44*iShape.z;
        vCol *= 1.-.42*clouds(p);
        gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uDig; uniform float uFocus;
      varying float vT; varying vec3 vCol; varying vec3 vN; varying vec3 vW; varying float vHot;
      void main(){
        vec3 v = normalize(cameraPosition-vW);
        vec3 n = gl_FrontFacing ? vN : -vN;
        float d = .55+.45*max(dot(n, uSun), 0.);
        float through = pow(max(dot(-v, uSun), 0.), 3.)*vT;
        vec3 c = vCol*d*1.16 + vCol*vec3(1.5,1.1,.42)*through*1.25;
        c += vec3(1.,.86,.6)*pow(max(dot(reflect(-uSun,n), v),0.), 24.)*.10*vT;
        c = mix(c, vec3(1.25,1.1,.7), vHot*.55*vT);
        c *= mix(1., .16, uDig);
        c *= mix(1., .5, uFocus);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(instanced(blade(4), count, { iPlace: [place, 4], iShape: [shape, 4], iMeta: [meta, 3] }), mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** News articles: daisies. Visible, useful, and not counted as grass. */
export function flowers(l: Layout, uniforms: Uniforms): THREE.Mesh {
  const rnd = random(5);
  const petals = 8;
  const pos: number[] = [];
  const idx: number[] = [];
  const kind: number[] = [];
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const o = pos.length / 3;
    const at = (r: number, side: number, y: number) => pos.push(c * r - s * side, y, s * r + c * side);
    at(0.12, 0, 0); at(0.62, 0.2, 0.1); at(1, 0, 0.02); at(0.62, -0.2, 0.1);
    kind.push(1, 1, 1, 1);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const o = pos.length / 3;
  pos.push(0, 0.2, 0);
  kind.push(2);
  for (let i = 0; i < 8; i++) {
    pos.push(Math.cos((i / 8) * 6.2832) * 0.3, 0.07, Math.sin((i / 8) * 6.2832) * 0.3);
    kind.push(2);
    idx.push(o, o + 1 + ((i + 1) % 8), o + 1 + i);
  }
  const st = pos.length / 3;
  pos.push(-0.045, 0, 0, 0.045, 0, 0, -0.045, -1, 0, 0.045, -1, 0);
  kind.push(0, 0, 0, 0);
  idx.push(st, st + 1, st + 2, st + 1, st + 3, st + 2);
  const base = new THREE.BufferGeometry();
  base.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  base.setIndex(idx);
  const n = l.press.length;
  const place = new Float32Array(n * 4);
  const meta = new Float32Array(n * 3);
  l.press.forEach((s, i) => {
    place.set([s.x, s.z, rnd() * 6.28, 0.07 + rnd() * 0.04], i * 4);
    meta.set([s.birth, l.wild.length + l.tiles.length + i, 0.42 + rnd() * 0.32], i * 3);
  });
  const g = instanced(base, n, { iPlace: [place, 4], iMeta: [meta, 3] });
  g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${COMMON}
        attribute vec4 iPlace; attribute vec3 iMeta; attribute float aKind;
        varying vec3 vCol;
        void main(){
          float grow = smoothstep(iMeta.x, iMeta.x+.03, uNow*1.04);
          float hot = step(abs(iMeta.y-uHover), .5);
          float c = cos(iPlace.z), s = sin(iPlace.z);
          vec2 w = wind(iPlace.xy)*.4;
          vec3 p = position;
          bool stem = aKind < .5;
          float k = stem ? -p.y : 0.;
          p.xz *= stem ? .18 : iPlace.w*grow*(1.+hot*.6);
          p.y = stem ? 0. : p.y*iPlace.w*grow;
          p.xz = mat2(c,-s,s,c)*p.xz;
          float h = iMeta.z*grow*(1.-k);
          vec3 pos = vec3(iPlace.x, ground(iPlace.xy)+h, iPlace.y) + p;
          pos.xz += w*h;
          if(!stem) pos.y -= dot(p.xz, normalize(w+1e-4))*.5;
          vCol = aKind < .5 ? vec3(.16,.24,.06) : aKind < 1.5 ? vec3(1.02,.99,.93) : vec3(1.,.62,.06);
          vCol *= (1.-.35*clouds(iPlace.xy))*mix(1.,.16,uDig)*mix(1.,.5,uFocus);
          gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader: `varying vec3 vCol; void main(){ gl_FragColor = vec4(vCol,1.); }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** Plastic turf: every tile identical, mown to the millimetre, moving as one. That is the whole point. */
export function plasticTurf(l: Layout, uniforms: Uniforms): THREE.Group {
  const group = new THREE.Group();
  const n = l.tiles.length;
  const side = n > 700 ? 6 : n > 300 ? 8 : 10;
  const count = n * side * side;
  const place = new Float32Array(count * 4);
  const meta = new Float32Array(count * 3);
  const tPlace = new Float32Array(n * 4);
  const tMeta = new Float32Array(n * 3);
  let k = 0;
  l.tiles.forEach((s, i) => {
    const c = Math.cos(s.rot);
    const q = Math.sin(s.rot);
    tPlace.set([s.x, s.z, s.rot, l.tile], i * 4);
    tMeta.set([s.birth, l.wild.length + i, s.root], i * 3);
    for (let a = 0; a < side; a++) for (let b = 0; b < side; b++, k++) {
      const u = ((a + 0.5) / side - 0.5) * l.tile * 0.97;
      const v = ((b + 0.5) / side - 0.5) * l.tile * 0.97;
      place.set([s.x + u * c - v * q, s.z + u * q + v * c, s.rot, a % 2], k * 4);
      meta.set([s.birth, l.wild.length + i, s.root], k * 3);
    }
  });
  const DROP = /* glsl */ `
    uniform float uRoot;
    /* A tile does not grow. It is laid: it falls, flat, and stops. */
    float laid(float birth){ return clamp((uNow*1.04-birth)/.02, 0., 1.); }
    float drop(float k){ return (1.-k*k)*2.4; }
    float lit(float root){ return uRoot < -.5 ? 1. : step(abs(root-uRoot), .5); }`;
  const blades = new THREE.Mesh(
    instanced(blade(2), count, { iPlace: [place, 4], iMeta: [meta, 3] }),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${COMMON} ${DROP}
        attribute vec4 iPlace; attribute vec3 iMeta;
        varying float vT; varying float vStripe; varying float vHot; varying float vLit;
        void main(){
          float t = position.y, k = laid(iMeta.x);
          float hot = step(abs(iMeta.y-uHover), .5);
          float h = .17*step(.001,k)*(1.+hot*.8);
          /* One motor for everyone: three steps, hold, three steps back. */
          float beat = floor(fract(uTime*.42)*6.)/6.;
          float push = sin(beat*6.28318)*.55;
          vec2 dir = vec2(cos(iPlace.z), sin(iPlace.z));
          vec3 pos = vec3(iPlace.x, ground(iPlace.xy)+.075+drop(k), iPlace.y);
          pos.xz += vec2(-dir.y, dir.x)*position.x*.013;
          pos.xz += dir*(push)*t*t*h;
          pos.y += h*t;
          vT = t; vStripe = iPlace.w; vHot = hot; vLit = lit(iMeta.z);
          gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDig; uniform float uFocus;
        varying float vT; varying float vStripe; varying float vHot; varying float vLit;
        void main(){
          vec3 c = mix(vec3(.0,.13,.075), vec3(.0,.66,.27), vT);
          c *= .86+.22*vStripe;
          c += vec3(.35,.9,.6)*pow(vT,6.)*.30;
          c = mix(c, vec3(1.3,1.35,1.2), vHot*.6*vT);
          c *= mix(1., .5, uDig)*mix(.25, 1., vLit);
          gl_FragColor = vec4(c,1.);
        }`,
    }),
  );
  const slab = new THREE.BoxGeometry(1, 1, 1);
  const mats = new THREE.Mesh(
    instanced(slab, n, { iPlace: [tPlace, 4], iMeta: [tMeta, 3] }),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        ${COMMON} ${DROP}
        attribute vec4 iPlace; attribute vec3 iMeta;
        varying vec3 vN; varying float vLit;
        void main(){
          float k = laid(iMeta.x);
          float c = cos(iPlace.z), s = sin(iPlace.z);
          vec3 p = position*vec3(iPlace.w*.985,.07,iPlace.w*.985)*step(.001,k);
          p.xz = vec2(p.x*c-p.z*s, p.x*s+p.z*c);
          vec2 at = iPlace.xy+p.xz;
          vN = normal; vLit = lit(iMeta.z);
          gl_Position = projectionMatrix*viewMatrix*vec4(at.x, ground(at)+.05+p.y+drop(k), at.y, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDig; varying vec3 vN; varying float vLit;
        void main(){ vec3 c = vN.y>.5 ? vec3(.0,.10,.06) : vec3(.022,.024,.026); gl_FragColor = vec4(c*mix(1.,.6,uDig)*mix(.4,1.,vLit),1.); }`,
    }),
  );
  blades.frustumCulled = mats.frustumCulled = false;
  group.add(mats, blades);
  return group;
}
