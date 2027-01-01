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
          vec2 p = vW.xz;
          float n = fbm(p*1.4), m = fbm(p*7.);
          vec4 map = mapAt(p);
          /* Moss between the tufts, sand on the footpaths. */
          vec3 c = mix(vec3(.045,.100,.024), vec3(.105,.170,.040), n);
          c = mix(c, vec3(.10,.075,.035), smoothstep(.56,.74,m)*.45);
          float path = smoothstep(.22,.62, map.r + (m-.5)*.45);
          float grit = noise(p*34.);
          vec3 sand = mix(vec3(.40,.29,.17), vec3(.62,.49,.32), fbm(p*3.))*(.86+.24*grit);
          sand = mix(sand, vec3(.66,.61,.53), smoothstep(.84,.90,noise(p*13.))*.7);
          c = mix(c, sand, path);
          c *= 1.-.35*clouds(p);
          if(!gl_FrontFacing) c = vec3(.10,.058,.032)*(.6+m);
          c = gl_FrontFacing ? moonlit(c) : c*mix(1.,.8,uDig);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  group.add(ground);

  // The body: rings of vertices going down, narrowing and roughening like torn earth.
  const seg = 160;
  const rows = 46;
  const depth = 8.8;
  const pos: number[] = [];
  const idx: number[] = [];
  const noise = (a: number, y: number) =>
    Math.sin(a * 3 + y * 0.9) * 0.3 + Math.sin(a * 7 - y * 1.7 + 1) * 0.17 + Math.sin(a * 13 + y * 2.9) * 0.09 + Math.sin(a * 29 + y * 5.1) * 0.05;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const profile = Math.pow(1 - t, 0.5) * (1 - 0.16 * Math.sin(t * Math.PI));
      const r = R * profile * (1 + noise(a, t * 7) * 0.3 * Math.min(1, t * 4));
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
          /* Bumps on the near wall can face away from us: near is decided by place, not by slope alone. */
          bool inside = dot(n, v) < 0. && (uDig < .02 || dot(normalize(vW.xz+1e-4), normalize(cameraPosition.xz)) < .25);
          /* The wall facing us crumbles away; the far wall stays and becomes the backdrop. */
          float g = noise3(vW*1.3)*.65 + noise3(vW*4.2)*.35;
          if(!inside && g < uDig*1.25-.1) discard;
          float rim = (!inside && uDig > .02) ? smoothstep(.07, .0, g-(uDig*1.25-.1)) : 0.;
          float grain = noise3(vW*9.);
          vec3 turf = vec3(.050,.085,.022), humus = vec3(.115,.062,.034), clay = vec3(.34,.185,.095), ochre = vec3(.50,.325,.175), rock = vec3(.27,.235,.205);
          float layer = y + .10*sin(a*5.+y*1.4);
          vec3 c = mix(turf, humus, smoothstep(-.05,-.28,y));
          c = mix(c, clay, smoothstep(-.85,-1.25,layer));
          c = mix(c, ochre, smoothstep(-2.0,-2.25,layer)*(1.-smoothstep(-2.7,-3.05,layer)));
          c = mix(c, rock, smoothstep(-3.5,-4.6,layer));
          /* Fine beds in the earth and the stone. */
          float beds = noise(vec2(layer*5.5, a*1.3))*.6 + noise(vec2(layer*14., a*2.1))*.4;
          c *= .74+.5*beds;
          float crag = noise3(vW*vec3(2.1,1.1,2.1));
          c *= mix(1., .62+.72*crag, smoothstep(-3.2,-4.4,layer));
          float peb = smoothstep(.70,.76, noise3(vW*vec3(3.4,4.8,3.4)))*smoothstep(-.4,-1.,y)*(1.-smoothstep(-3.4,-4.2,y));
          c = mix(c, vec3(.56,.48,.38), peb*.45);
          c *= .80+.36*grain;
          float l;
          if(inside) l = mix(.10, .30+.16*smoothstep(-6.5,0.,vW.y), uDig);
          else l = .50+.85*max(dot(n,uSun),0.)+.30*max(-n.y,0.);
          c *= l;
          c *= mix(vec3(1.), inside ? vec3(.92,.86,.95) : vec3(.34,.42,.56), uDig);
          c += vec3(1.,.55,.25)*rim*.10;
          gl_FragColor = vec4(c,1.);
        }`,
    }),
  );
  group.add(soil);

  // Stones, seen only from inside. Those between the camera and the bulbs shrink away.
  const rnd = random(99);
  const stones = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(instanceMatrix)*normal); vec3 c = instanceMatrix[3].xyz; vec4 w = instanceMatrix*vec4(position,1.); w.xyz = mix(w.xyz, c, smoothstep(.05,.3,dot(normalize(c.xz), normalize(cameraPosition.xz)))); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uDig; varying vec3 vN; varying vec3 vW; void main(){ if(uDig<.05) discard; float l = .05+.13*max(vN.y,0.)+.05*max(dot(normalize(cameraPosition-vW), vN),0.); gl_FragColor = vec4(vec3(.78,.68,.60)*l*1.5*uDig,1.); }`,
    }),
    90,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 90; i++) {
    const y = -0.9 - rnd() * 5;
    const r = (0.72 + 0.28 * rnd()) * R * 0.84 * Math.pow(1 - -y / 9, 0.5);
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

/** Morning above, night when we go underground. One full-screen triangle behind everything. */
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
          vec3 low = vec3(.96,.90,.78), mid = vec3(.74,.86,.90), high = vec3(.34,.58,.78);
          vec3 day = mix(low, mid, smoothstep(-.15,.38,y));
          day = mix(day, high, smoothstep(.30,1.2,y));
          vec2 q = (vU-uSunAt)*vec2(uAspect,1.);
          day += vec3(1.,.88,.62)*(.42*exp(-dot(q,q)*10.) + .14*exp(-dot(q,q)*1.5));
          /* Soft clouds, flat at the base, lit from above. */
          vec2 cp = vec2(vU.x*1.5*uAspect+uTime*.005, y*3.6);
          float body = fbm(cp) + .35*fbm(cp*2.7+9.) - .17;
          float above = fbm(cp+vec2(.03,.16)) + .35*fbm((cp+vec2(.03,.16))*2.7+9.) - .17;
          float cloud = smoothstep(.50,.80,body)*smoothstep(1.25,.45,y)*smoothstep(-.25,.15,y);
          day = mix(day, mix(vec3(.82,.86,.89), vec3(1.0,.985,.95), smoothstep(-.06,.16,body-above)), cloud*.62);
          float h = smoothstep(-.1,1.,vU.y);
          vec3 night = mix(vec3(.022,.040,.062), vec3(.006,.013,.030), h);
          vec2 sp = vU*vec2(uAspect,1.)*70.;
          float star = step(.994, hash(floor(sp)))*smoothstep(.22,.03,length(fract(sp)-.3-.4*vec2(hash(floor(sp)+7.),hash(floor(sp)+11.))));
          night += vec3(.75,.85,1.)*star*(.35+.35*sin(uTime*1.3+hash(floor(sp)+3.)*40.))*smoothstep(.35,.75,vU.y);
          vec3 c = mix(day, night, uDig);
          c += (hash(gl_FragCoord.xy+fract(uTime))-.5)*.010*mix(1.,.3,uDig);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Pollen by day, fireflies by night. Only air: none of it stands for a post. */
export function air(uniforms: Uniforms): THREE.Points {
  const rnd = random(77);
  const n = 150;
  const pos = new Float32Array(n * 3);
  const own = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.2832;
    const q = Math.sqrt(rnd()) * R * 1.02;
    pos.set([Math.cos(a) * q, 0.45 + rnd() * rnd() * 3.2, Math.sin(a) * q], i * 3);
    own.set([rnd(), 0.6 + rnd() * 0.8], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aOwn", new THREE.BufferAttribute(own, 2));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      ${COMMON} attribute vec2 aOwn; varying float vGlow;
      void main(){
        float k = aOwn.x*6.2832, t = uTime*.22*aOwn.y;
        vec3 p = position + vec3(sin(t+k)*.9, sin(t*1.7+k*3.)*.28, cos(t*.8+k*2.)*.9);
        p.y += ground(p.xz)*(1.-step(10., length(p.xz)));
        /* A firefly blinks. Pollen only catches the light. */
        vGlow = mix(.30+.25*sin(t*3.+k), pow(.5+.5*sin(uTime*.9*aOwn.y+k*5.), 4.), uDig);
        vec4 v = viewMatrix*vec4(p,1.);
        gl_PointSize = mix(46., 95., uDig)*aOwn.y/-v.z*1.6;
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDig; varying float vGlow;
      void main(){
        float d = length(gl_PointCoord-.5)*2.;
        float a = smoothstep(1.,0.,d); a *= a;
        gl_FragColor = vec4(mix(vec3(.95,.95,.80)*.55, vec3(1.25,1.1,.42), uDig)*a*vGlow, 1.);
      }`,
  }));
  points.frustumCulled = false;
  return points;
}
