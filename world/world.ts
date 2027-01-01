import * as THREE from "three";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import type { Field } from "../lib/types";
import { island, sky } from "./island";
import { height, layout, type Layout, R, type Spot } from "./layout";
import { flowers, plasticTurf, type Uniforms, wildGrass } from "./meadow";
import { roots, wires } from "./wires";

export interface Pin {
  id: string;
  kind: "story" | "box" | "actor" | "post";
  x: number;
  y: number;
  visible: boolean;
}

interface Shot { target: THREE.Vector3; az: number; el: number; dist: number }

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const near = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Everything that is drawn, and the handful of moves the page and Gemini can ask for. */
export class World {
  readonly uniforms: Uniforms;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
  private content: THREE.Group | null = null;
  private plan: Layout | null = null;
  private spots: Spot[] = [];
  private field: Field | null = null;
  private shot: Shot = { target: new THREE.Vector3(0, 0.4, 0), az: 0.5, el: 0.2, dist: 15 };
  private cam: Shot = { target: new THREE.Vector3(0, 0.4, 0), az: 0.2, el: 0.14, dist: 19 };
  private offset = { x: 0, y: 0 };
  private offsetNow = { x: 0, y: 0 };
  private dig = 0;
  private digGoal = 0;
  private playing: { from: number; to: number; t: number; seconds: number; done?: () => void } | null = null;
  private last = 0;
  private raf = 0;
  private quality = 1;
  private slow = 0;
  private drift = true;
  private manualUntil = 0;
  private clock = 0;
  private pinned: string | null = null;
  onFrame: ((pins: Pin[], now: number) => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, private opts: { blades?: number; still?: boolean } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.uniforms = {
      uTime: { value: 0 }, uNow: { value: 1 }, uDig: { value: 0 }, uHover: { value: -1 }, uFocus: { value: 0 }, uRoot: { value: -1 },
      uSun: { value: new THREE.Vector3(-0.55, 0.42, -0.72).normalize() }, uPitch: { value: 0 }, uAspect: { value: 1 }, uSunAt: { value: new THREE.Vector2(0.8, 0.8) },
    };
    this.scene.add(sky(this.uniforms), island(this.uniforms).group);
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new EffectPass(
        this.camera,
        new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, intensity: 0.7, radius: 0.62 }),
        new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
        new VignetteEffect({ offset: 0.22, darkness: 0.42 }),
      ),
    );
    this.composer.addPass(new EffectPass(this.camera, new SMAAEffect()));
    this.resize();
  }

  load(field: Field) {
    if (this.content) {
      this.scene.remove(this.content);
      this.content.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    }
    this.field = field;
    const l = (this.plan = layout(field));
    this.spots = [...l.wild, ...l.tiles, ...l.press];
    const g = (this.content = new THREE.Group());
    g.add(wildGrass(l, this.uniforms, this.opts.blades ?? 90_000), flowers(l, this.uniforms), plasticTurf(l, this.uniforms), roots(l, this.uniforms), wires(l, this.uniforms));
    this.scene.add(g);
    this.uniforms.uRoot.value = -1;
    this.uniforms.uFocus.value = 0;
    this.uniforms.uHover.value = -1;
    this.pinned = null;
  }

  /** Replays the event from its first post to its last. */
  grow(seconds: number, done?: () => void) {
    this.playing = { from: 0, to: 1, t: 0, seconds, done };
    this.uniforms.uNow.value = 0;
  }

  /** The reader is scrubbing: show the island as it was at this moment. */
  setNow(v: number) {
    this.playing = null;
    this.uniforms.uNow.value = v;
  }
  get now() { return this.uniforms.uNow.value as number; }
  get digging() { return this.digGoal > 0.5; }

  /** Keeps the subject clear of the text: fractions of the screen. */
  setOffset(x: number, y: number) { this.offset = { x, y }; }

  private go(s: Partial<Shot>) {
    Object.assign(this.shot, s);
    this.manualUntil = 0;
  }

  hero() { this.digGoal = 0; this.clear(); this.go({ target: new THREE.Vector3(0, 0.5, 0), az: 0.5, el: 0.17, dist: 24 }); this.drift = true; }
  overview() { this.digGoal = 0; this.clear(); this.go({ target: new THREE.Vector3(0, -0.6, 0), az: this.cam.az, el: 0.42, dist: 33 }); this.drift = true; }
  underground() { this.digGoal = 1; this.clear(); this.go({ target: new THREE.Vector3(0, -2.7, 0), az: near(this.cam.az, this.clearest()), el: 0.02, dist: 29 }); this.drift = false; }

  /** The side from which boxes and owners hide each other the least. */
  private clearest(): number {
    const l = this.plan;
    if (!l || !l.boxes.length) return this.cam.az;
    let best = { az: this.cam.az, score: -Infinity };
    for (let k = 0; k < 120; k++) {
      const az = (k / 120) * Math.PI * 2;
      const across = (p: { x: number; z: number }) => Math.cos(az) * p.x - Math.sin(az) * p.z;
      const room = (list: { x: number; z: number }[]) => {
        const v = list.map(across).sort((a, b) => a - b);
        return v.length < 2 ? 4 : Math.min(...v.slice(1).map((q, i) => q - v[i]));
      };
      const turn = Math.abs(Math.atan2(Math.sin(az - this.cam.az), Math.cos(az - this.cam.az)));
      const score = Math.min(room(l.boxes), 3.6) + Math.min(room(l.actors), 4) - turn * 0.12;
      if (score > best.score) best = { az, score };
    }
    return best.az;
  }

  private clear() {
    this.uniforms.uRoot.value = -1;
    this.uniforms.uFocus.value = 0;
    this.uniforms.uHover.value = -1;
    this.pinned = null;
  }

  focusRoot(id: string, below: boolean) {
    const l = this.plan;
    const i = l?.boxes.findIndex((b) => b.root.id === id) ?? -1;
    if (!l || i < 0) return false;
    const b = l.boxes[i];
    this.clear();
    this.uniforms.uRoot.value = i;
    this.uniforms.uFocus.value = 1;
    this.drift = false;
    const az = Math.atan2(b.rug.x, b.rug.z);
    if (below) {
      const a = l.actors[b.actor];
      this.digGoal = 1;
      this.go({ target: new THREE.Vector3((b.x + a.x) / 2, -2.6, (b.z + a.z) / 2), az: near(this.cam.az, az), el: 0.0, dist: 20.5 });
    } else {
      this.digGoal = 0;
      this.go({ target: new THREE.Vector3(b.rug.x, b.rug.y, b.rug.z), az: near(this.cam.az, az), el: 0.5, dist: Math.max(8, Math.hypot(b.rug.w, b.rug.d) * 2.1) });
    }
    return true;
  }

  focusStory(id: string) {
    const s = this.plan?.stories.find((x) => x.id === id);
    if (!s) return false;
    this.clear();
    this.digGoal = 0;
    this.drift = false;
    this.go({ target: new THREE.Vector3(s.x, s.y - 1, s.z), az: near(this.cam.az, Math.atan2(s.x, s.z)), el: 0.33, dist: 13 });
    return true;
  }

  focusPost(id: string) {
    const i = this.spots.findIndex((s) => s.post.id === id);
    if (i < 0) return false;
    const s = this.spots[i];
    this.clear();
    this.digGoal = 0;
    this.drift = false;
    this.pinned = id;
    this.uniforms.uHover.value = i;
    this.go({ target: new THREE.Vector3(s.x, s.y + 0.35, s.z), az: near(this.cam.az, Math.atan2(s.x, s.z)), el: 0.34, dist: 7 });
    return true;
  }

  drag(dx: number, dy: number) {
    this.shot.az = this.cam.az - dx * 0.0052;
    this.shot.el = THREE.MathUtils.clamp(this.cam.el + dy * 0.004, this.digGoal ? -0.45 : 0.06, 1.25);
    this.cam.az = this.shot.az;
    this.cam.el = this.shot.el;
    this.manualUntil = this.clock + 4;
  }
  zoom(k: number) { this.shot.dist = THREE.MathUtils.clamp(this.shot.dist * k, 5, 42); this.manualUntil = this.clock + 4; }

  /** Post or junction box under the pointer. */
  pick(px: number, py: number): { spot?: Spot; root?: string } | null {
    if (!this.plan) return null;
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1), this.camera);
    if (this.dig > 0.6) {
      const hit = ray.intersectObjects(this.content!.children, true).find((h) => h.object.userData.root !== undefined);
      return hit ? { root: this.plan.boxes[hit.object.userData.root as number].root.id } : null;
    }
    // Walk the ray down to the ground, then take the closest post.
    const { origin: o, direction: d } = ray.ray;
    let t = Math.max(0, (o.y - 1.6) / -d.y);
    if (!(d.y < 0)) return null;
    for (let i = 0; i < 90; i++) {
      const x = o.x + d.x * t;
      const z = o.z + d.z * t;
      if (o.y + d.y * t <= height(x, z) + 0.22) {
        if (Math.hypot(x, z) > R) return null;
        let best: Spot | undefined;
        let bd = 0.45 ** 2;
        for (const s of this.spots) {
          const q = (s.x - x) ** 2 + (s.z - z) ** 2;
          if (q < bd && s.birth <= this.now * 1.04) { bd = q; best = s; }
        }
        return best ? { spot: best, root: best.root >= 0 ? this.plan.boxes[best.root].root.id : undefined } : null;
      }
      t += 0.14;
    }
    return null;
  }

  hover(s: Spot | null) {
    if (this.pinned) return;
    this.uniforms.uHover.value = s ? this.spots.indexOf(s) : -1;
  }

  resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * this.quality);
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.uniforms.uAspect.value = w / h;
  }

  private project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * this.canvas.clientHeight, ok: v.z < 1 };
  }

  private pins(): Pin[] {
    const l = this.plan;
    if (!l) return [];
    const out: Pin[] = [];
    const only = this.uniforms.uRoot.value as number;
    for (const s of l.stories) {
      const p = this.project(s.x, s.y, s.z);
      out.push({ id: s.id, kind: "story", x: p.x, y: p.y, visible: p.ok && this.dig < 0.2 });
    }
    l.boxes.forEach((b, i) => {
      const p = this.project(b.x, b.y, b.z);
      out.push({ id: b.root.id, kind: "box", x: p.x, y: p.y, visible: p.ok && this.dig > 0.75 && (only < 0 || only === i) });
    });
    l.actors.forEach((a, i) => {
      const p = this.project(a.x, a.y - 0.1, a.z);
      out.push({ id: a.id, kind: "actor", x: p.x, y: p.y, visible: p.ok && this.dig > 0.92 && (only < 0 || l.boxes[only].actor === i) });
    });
    // Labels never sit on top of each other: the lower one slides down.
    for (const kind of ["story", "box", "actor"] as const) {
      const shown = out.filter((p) => p.kind === kind && p.visible).sort((a, b) => a.y - b.y);
      const [w, h] = kind === "story" ? [150, 46] : kind === "box" ? [150, 42] : [190, 58];
      shown.forEach((p, i) => shown.slice(0, i).forEach((o) => {
        if (Math.abs(o.x - p.x) < w && p.y - o.y < h) p.y = o.y + h;
      }));
    }
    if (this.pinned) {
      const s = this.spots[this.uniforms.uHover.value as number];
      if (s) { const p = this.project(s.x, s.y + 0.6, s.z); out.push({ id: s.post.id, kind: "post", x: p.x, y: p.y, visible: p.ok }); }
    }
    return out;
  }

  /** One step of the world. Separate from the clock so that the film can be rendered frame by frame. */
  step(dt: number) {
    this.clock += dt;
    this.uniforms.uTime.value = this.clock;
    if (this.playing) {
      const p = this.playing;
      p.t = Math.min(1, p.t + dt / p.seconds);
      this.uniforms.uNow.value = p.from + (p.to - p.from) * p.t;
      if (p.t >= 1) { this.playing = null; p.done?.(); }
    }
    this.dig = damp(this.dig, this.digGoal, 1.9, dt);
    if (Math.abs(this.dig - this.digGoal) < 0.004) this.dig = this.digGoal;
    this.uniforms.uDig.value = this.dig;
    if (this.drift && this.clock > this.manualUntil) this.shot.az += dt * 0.035;
    const c = this.cam;
    const s = this.shot;
    c.az = damp(c.az, s.az, 2.1, dt);
    c.el = damp(c.el, s.el, 2.1, dt);
    c.dist = damp(c.dist, s.dist * Math.max(1, 1.35 / this.camera.aspect), 2.1, dt);
    c.target.lerp(s.target, 1 - Math.exp(-2.1 * dt));
    this.offsetNow.x = damp(this.offsetNow.x, this.offset.x, 2.4, dt);
    this.offsetNow.y = damp(this.offsetNow.y, this.offset.y, 2.4, dt);
    this.camera.position.set(c.target.x + Math.sin(c.az) * Math.cos(c.el) * c.dist, c.target.y + Math.sin(c.el) * c.dist, c.target.z + Math.cos(c.az) * Math.cos(c.el) * c.dist);
    this.camera.lookAt(c.target);
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.camera.setViewOffset(w, h, -this.offsetNow.x * w, -this.offsetNow.y * h, w, h);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.uniforms.uPitch.value = -Math.sin(c.el) * 0.55;
    const sun = (this.uniforms.uSun.value as THREE.Vector3).clone().multiplyScalar(60).add(this.camera.position).project(this.camera);
    (this.uniforms.uSunAt.value as THREE.Vector2).set(sun.z < 1 ? sun.x * 0.5 + 0.5 : 9, sun.y * 0.5 + 0.5);
    this.composer.render(dt);
    this.onFrame?.(this.pins(), this.now);
  }

  start() {
    const tick = (ms: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (ms - this.last) / 1000 || 0.016);
      // A struggling machine gets fewer pixels, never a slideshow.
      if (this.last && ms - this.last > 30) this.slow++;
      else this.slow = Math.max(0, this.slow - 0.5);
      if (this.slow > 45 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality - 0.2); this.slow = 0; this.resize(); }
      this.last = ms;
      this.step(dt);
    };
    this.raf = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.raf); }
  dispose() { this.stop(); this.composer.dispose(); this.renderer.dispose(); }
}
