import { HEIGHT_GLSL, MAP_SPAN } from "./layout";

export const COMMON = /* glsl */ `
uniform float uTime;
uniform float uNow;
uniform float uDig;
uniform vec3 uSun;
uniform float uHover;
uniform float uFocus;
uniform float uPixel;
uniform sampler2D uMap;
/* One network alone: its number, and how far the change has gone. */
uniform float uNet;
uniform float uOnly;
/* 1 when the posts that share their words are taken away. */
uniform float uGone;
${HEIGHT_GLSL}
/* Whole-number hash: float hashes round differently from one graphics card to the next, and clouds turn into tiles. */
float cell(ivec2 p){
  uvec2 q = uvec2(p);
  q = 1103515245u*((q>>1u)^q.yx);
  return float((1103515245u*(q.x^(q.y>>3u)))>>8u)/16777216.;
}
float hash(vec2 p){ return cell(ivec2(floor(p*61.))); }
float noise(vec2 p){
  vec2 f = fract(p); f = f*f*(3.-2.*f); ivec2 i = ivec2(floor(p));
  return mix(mix(cell(i), cell(i+ivec2(1,0)), f.x), mix(cell(i+ivec2(0,1)), cell(i+ivec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=p*2.03+17.1; a*=.5; } return v; }
float noise3(vec3 p){
  float z = floor(p.z), f = p.z-z; f = f*f*(3.-2.*f);
  return mix(noise(p.xy+z*vec2(57.,113.)), noise(p.xy+(z+1.)*vec2(57.,113.)), f);
}
float shown(float net){ return mix(1., step(abs(net-uNet), .5), uOnly); }
/* r = footpath, g = flower bed. */
vec4 mapAt(vec2 p){ return texture2D(uMap, p/${MAP_SPAN.toFixed(3)}+.5); }
/* Shadows of clouds drifting over the meadow. */
float clouds(vec2 p){ return smoothstep(.38, .72, fbm(p*.15 + vec2(uTime*.035, uTime*.02))); }
/* Gusts: a real wind, different everywhere. */
vec2 wind(vec2 p){
  float g = fbm(p*.28 - vec2(uTime*.42, uTime*.25));
  float f = sin(uTime*2.1 + p.x*1.7 + p.y*1.1)*.5+.5;
  return vec2(.85,.52) * (g*g*1.35 + f*.12*g);
}
/* Night falls when we go underground: same scene, moonlight. */
vec3 moonlit(vec3 c){ float l = dot(c, vec3(.3,.55,.15)); return mix(c, mix(vec3(l), c, .35)*vec3(.20,.34,.50), uDig); }`;

/** One colour per group. The order is arbitrary and means nothing. Yellow is for the sunflowers. */
export const TINTS: [number, number, number][] = [[1.0, 0.16, 0.12], [0.6, 0.22, 0.86], [1.0, 0.36, 0.62], [0.2, 0.42, 1.0], [1.0, 0.95, 0.9], [0.78, 0.06, 0.34]];
export const tint = (i: number) => TINTS[i % TINTS.length];
