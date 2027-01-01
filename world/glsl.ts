import { HEIGHT_GLSL } from "./layout";

export const COMMON = /* glsl */ `
uniform float uTime;
uniform float uNow;
uniform float uDig;
uniform vec3 uSun;
uniform float uHover;
uniform float uFocus;
${HEIGHT_GLSL}
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=p*2.03+17.1; a*=.5; } return v; }
float noise3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  float n = i.z*57.;
  float a = mix(mix(hash(i.xy+n), hash(i.xy+n+vec2(1,0)), f.x), mix(hash(i.xy+n+vec2(0,1)), hash(i.xy+n+vec2(1,1)), f.x), f.y);
  n += 57.;
  float b = mix(mix(hash(i.xy+n), hash(i.xy+n+vec2(1,0)), f.x), mix(hash(i.xy+n+vec2(0,1)), hash(i.xy+n+vec2(1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
/* Shadows of clouds drifting over the meadow. */
float clouds(vec2 p){ return smoothstep(.35, .7, fbm(p*.16 + vec2(uTime*.035, uTime*.02))); }
/* Gusts: a real wind, different everywhere. */
vec2 wind(vec2 p){
  float g = fbm(p*.28 - vec2(uTime*.42, uTime*.25));
  float f = sin(uTime*2.1 + p.x*1.7 + p.y*1.1)*.5+.5;
  return vec2(.85,.52) * (g*g*1.5 + f*.12*g);
}`;
