import * as THREE from "three";
import { COMMON } from "./glsl";
import { height, R, random } from "./layout";
import type { Uniforms } from "./meadow";

/** The floating slab of ground: a mossy top, and a body of soil that dissolves when we go looking inside. */
export function island(uniforms: Uniforms): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();

  const top = new THREE.CircleGeometry(R * 1.0, 128, 0, Math.PI * 2);
  const rings = new THREE.RingGeometry(0.001, R, 160, 48);
  top.dispose();
  rings.rotateX(-Math.PI / 2);
  const p = rings.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)) - 0.01);
  const ground = new THREE.Mesh(
    rings,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        ${COMMON} varying vec3 vW;
        void main(){
          float n = fbm(vW.xz*1.6), m = fbm(vW.xz*7.);
          vec3 c = mix(vec3(.035,.042,.014), vec3(.085,.088,.03), n);
          c = mix(c, vec3(.15,.095,.05), smoothstep(.52,.72,m)*.6);
          c *= 1.-.4*clouds(vW.xz);
          if(!gl_FrontFacing) c = vec3(.035,.02,.012)*(.6+m);
          c *= mix(1.,.35,uDig);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  group.add(ground);

  // The body: rings of vertices going down, narrowing and roughening like torn earth.
  const seg = 160;
  const rows = 46;
  const depth = 7.4;
  const pos: number[] = [];
  const idx: number[] = [];
  const noise = (a: number, y: number) =>
    Math.sin(a * 3 + y * 0.9) * 0.3 + Math.sin(a * 7 - y * 1.7 + 1) * 0.17 + Math.sin(a * 13 + y * 2.9) * 0.09 + Math.sin(a * 29 + y * 5.1) * 0.05;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const profile = Math.pow(1 - t, 0.62) * (1 - 0.16 * Math.sin(t * Math.PI));
      const r = R * profile * (1 + noise(a, t * 7) * 0.34 * Math.min(1, t * 4));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      pos.push(x, j === 0 ? height(x, z) - 0.01 : height(Math.cos(a) * R, Math.sin(a) * R) * (1 - t) - t * depth + noise(a * 2, t * 9) * 0.35 * Math.min(1, t * 5), z);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i;
    const b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  const soil = new THREE.Mesh(
    body,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        ${COMMON} varying vec3 vW; varying vec3 vN;
        void main(){
          float a = atan(vW.z, vW.x);
          float y = vW.y + .28*noise(vec2(a*4., vW.y*.7)) + .12*noise(vec2(a*16., vW.y*2.));
          vec3 v = normalize(cameraPosition-vW);
          vec3 n = normalize(vN);
          bool inside = dot(n, v) < 0.;
          /* The wall facing us crumbles away; the far wall stays and becomes the backdrop. */
          float g = noise3(vW*1.3)*.65 + noise3(vW*4.2)*.35;
          if(!inside && g < uDig*1.25-.1) discard;
          float rim = (!inside && uDig > .02) ? smoothstep(.07, .0, g-(uDig*1.25-.1)) : 0.;
          float grain = noise3(vW*9.);
          vec3 turf = vec3(.05,.045,.016), humus = vec3(.085,.046,.024), clay = vec3(.30,.155,.075), ochre = vec3(.42,.27,.13), rock = vec3(.15,.125,.11);
          vec3 c = mix(turf, humus, smoothstep(-.1,-.35,y));
          c = mix(c, clay, smoothstep(-.9,-1.25,y));
          c = mix(c, ochre, smoothstep(-2.1,-2.3,y)*(1.-smoothstep(-2.75,-3.05,y)));
          c = mix(c, rock, smoothstep(-3.6,-4.5,y));
          float peb = smoothstep(.66,.74, noise3(vW*vec3(3.2,4.4,3.2)));
          c = mix(c, vec3(.44,.38,.31), peb*.55*smoothstep(-.3,-.9,y));
          c *= .68+.6*grain;
          float l = inside ? .10 : .42+.75*max(dot(n,uSun),0.)+.18*max(n.y*-1.,0.);
          c *= l;
          if(inside) c *= mix(1., 1.25, smoothstep(-7.,0.,vW.y));
          c += vec3(.9,.38,.1)*rim*.10;
          gl_FragColor = vec4(c,1.);
        }`,
    }),
  );
  group.add(soil);

  // Stones, seen only from inside.
  const rnd = random(99);
  const stones = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(instanceMatrix)*normal); vec4 w = instanceMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uDig; varying vec3 vN; varying vec3 vW; void main(){ if(uDig<.05) discard; float l = .05+.13*max(vN.y,0.)+.05*max(dot(normalize(cameraPosition-vW), vN),0.); gl_FragColor = vec4(vec3(.72,.58,.46)*l*uDig,1.); }`,
    }),
    90,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 90; i++) {
    const y = -0.9 - rnd() * 5;
    const r = (0.55 + 0.45 * rnd()) * R * 0.86 * Math.pow(1 - -y / 7.6, 0.62);
    const a = rnd() * 6.28;
    const s = 0.04 + rnd() * rnd() * 0.24;
    q.setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
    m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, new THREE.Vector3(s * 1.3, s * 0.8, s));
    stones.setMatrixAt(i, m);
  }
  stones.frustumCulled = false;
  group.add(stones);

  return { group, dispose: () => [rings, body].forEach((g) => g.dispose()) };
}

/** Morning above, night below. One full-screen triangle behind everything. */
export function sky(uniforms: Uniforms): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }`,
      fragmentShader: /* glsl */ `
        ${COMMON} varying vec2 vU; uniform float uPitch; uniform float uAspect; uniform vec2 uSunAt;
        void main(){
          float y = vU.y + uPitch*.55;
          vec3 low = vec3(.93,.60,.36), mid = vec3(.86,.72,.56), high = vec3(.36,.55,.62);
          vec3 day = mix(low, mid, smoothstep(-.1,.42,y));
          day = mix(day, high, smoothstep(.35,1.15,y));
          vec2 q = (vU-uSunAt)*vec2(uAspect,1.);
          day += vec3(1.,.66,.32)*(.55*exp(-dot(q,q)*9.) + .18*exp(-dot(q,q)*1.6));
          float band = fbm(vec2(vU.x*2.2*uAspect+uTime*.006, y*7.));
          day = mix(day, vec3(1.,.88,.72), smoothstep(.52,.78,band)*.32*smoothstep(1.1,.2,y));
          vec3 night = mix(vec3(.010,.007,.006), vec3(.040,.022,.014), smoothstep(-.2,1.1,vU.y));
          vec3 c = mix(day, night, uDig);
          c += (hash(gl_FragCoord.xy+fract(uTime))-.5)*.012*mix(1.,.25,uDig);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
