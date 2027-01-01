import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COMMON, tint } from "./glsl";
import { height, type Layout, random } from "./layout";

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
  for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
  for (const [k, [data, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(data, size));
  g.instanceCount = count;
  return g;
}

/** Wild grass: each separate post is a tuft. One meadow, one family of greens, and no two blades alike. */
export function wildGrass(l: Layout, uniforms: Uniforms, budget: number): THREE.Mesh {
  const rnd = random(21);
  const per = Math.max(10, Math.min(170, Math.round(budget / Math.max(1, l.wild.length))));
  const count = l.wild.length * per;
  const place = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  const meta = new Float32Array(count * 3);
  const spread = Math.min(0.8, l.spacing * 1.05);
  let k = 0;
  l.wild.forEach((s, i) => {
    const vigour = 0.78 + rnd() * 0.5;
    const own = rnd();
    for (let b = 0; b < per; b++, k++) {
      const a = rnd() * Math.PI * 2;
      const q = Math.sqrt(rnd()) * spread;
      place.set([s.x + Math.cos(a) * q, s.z + Math.sin(a) * q, rnd() * Math.PI * 2, 0.2 + rnd() * 0.8], k * 4);
      shape.set([(0.26 + rnd() * rnd() * 0.5) * vigour * (1 - 0.3 * (q / spread)), 0.013 + rnd() * 0.014, own * 0.45 + rnd() * 0.55, rnd()], k * 4);
      meta.set([s.birth, i, rnd()], k * 3);
    }
  });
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

/** News articles: daisies. Visible, useful, and not counted as grass. */
export function flowers(l: Layout, uniforms: Uniforms): THREE.Mesh {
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
    place.set([s.x, s.z, rnd() * 6.28, 0.085 + rnd() * 0.045], i * 4);
    meta.set([s.birth, l.wild.length + l.tiles.length + i, 0.4 + rnd() * 0.24], i * 3);
  });
  const mesh = new THREE.Mesh(
    instanced(base, n, { iPlace: [place, 4], iMeta: [meta, 3] }),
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

/** Connected posts: tulips in rows. Same height, same colour, same sway. Nothing wrong with a flower bed, but you can see it is one. */
export function tulips(l: Layout, uniforms: Uniforms): THREE.Group {
  const group = new THREE.Group();
  const n = l.tiles.length;
  const place = new Float32Array(n * 4);
  const meta = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const size = 0.68 * Math.min(1.5, Math.max(0.95, l.tile / 0.27));
  l.tiles.forEach((s, i) => {
    place.set([s.x, s.z, s.rot, size], i * 4);
    meta.set([s.birth, l.wild.length + i, s.root], i * 3);
    color.set(tint(l.boxes[s.root].actor), i * 3);
  });
  const flowersMesh = new THREE.Mesh(
    instanced(tulip(), n, { iPlace: [place, 4], iMeta: [meta, 3], iColor: [color, 3] }),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${COMMON}
        uniform float uRoot;
        attribute vec4 iPlace; attribute vec3 iMeta; attribute vec3 iColor; attribute float aT; attribute float aPart;
        varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying float vT; varying float vPetal; varying float vSun;
        void main(){
          float k = clamp((uNow*1.04-iMeta.x)/.03, 0., 1.);
          float up = k*k*(3.-2.*k), open = smoothstep(.55, 1., k);
          float hot = step(abs(iMeta.y-uHover), .5);
          float c = cos(iPlace.z), s = sin(iPlace.z);
          vec3 p = position;
          if(aPart > 1.5) p.xz *= mix(.45, 1., open);
          p *= iPlace.w*up*(1.+hot*.25);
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
  l.boxes.forEach((b) => {
    const { rug } = b;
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
    const birth = Math.min(1, ...l.tiles.filter((t) => t.root === l.boxes.indexOf(b)).map((t) => t.birth));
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
