import * as THREE from "three";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import type { Field, Platform } from "../lib/types";
import { air, island, sky } from "./island";
import { height, layout, type Layout, R, type Spot } from "./layout";
import { daisies, grass, headOf, NETS, sunflowers, tulipOf, tulips, type Uniforms } from "./meadow";
import { roots, sharedRoots } from "./wires";

export interface Pin {
  id: string;
  kind: "plot" | "group" | "post";
  x: number;
  y: number;
  /** Length of the stem between the label and the ground, in pixels. */
  stem: number;
  visible: boolean;
}

interface Shot { target: THREE.Vector3; az: number; el: number; dist: number }

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const near = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

function texture(data: Uint8Array, size: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const blank = () => texture(new Uint8Array([0, 0, 0, 255]), 1);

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
  /** Size on screen of each label, given by the page. */
  sizes = new Map<string, { w: number; h: number }>();
  private sink = new Map<string, number>();
  /** The theme we are looking at: it keeps its name, the others hide theirs. */
  private theme: string | null = null;
  private only = 0;
  onFrame: ((pins: Pin[], now: number) => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, private opts: { blades?: number; still?: boolean } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.uniforms = {
      uTime: { value: 0 }, uNow: { value: 1 }, uDig: { value: 0 }, uHover: { value: -1 }, uFocus: { value: 0 }, uPixel: { value: 0.0006 }, uRoot: { value: -1 }, uNet: { value: -1 }, uOnly: { value: 0 },
      uSun: { value: new THREE.Vector3(-0.58, 0.55, -0.6).normalize() }, uMap: { value: blank() }, uPitch: { value: 0 }, uAspect: { value: 1 }, uSunAt: { value: new THREE.Vector2(0.8, 0.8) },
    };
    this.scene.add(sky(this.uniforms), island(this.uniforms).group, air(this.uniforms));
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: Math.min(4, this.renderer.capabilities.maxSamples) });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new EffectPass(
        this.camera,
        new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, intensity: 0.55, radius: 0.6 }),
        new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
        new VignetteEffect({ offset: 0.22, darkness: 0.3 }),
      ),
    );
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
    (this.uniforms.uMap.value as THREE.Texture).dispose();
    const l = (this.plan = layout(field));
    this.spots = [...l.own, ...l.tulips, ...l.press];
    this.uniforms.uMap.value = texture(l.map.data, l.map.size);
    const g = (this.content = new THREE.Group());
    g.add(grass(l, this.uniforms, this.opts.blades ?? 120_000), sunflowers(l, this.uniforms), daisies(l, this.uniforms), tulips(l, this.uniforms), roots(l, this.uniforms), sharedRoots(l, this.uniforms));
    this.scene.add(g);
    this.uniforms.uRoot.value = -1;
    this.uniforms.uFocus.value = 0;
    this.uniforms.uHover.value = -1;
    this.uniforms.uOnly.value = this.only = 0;
    this.pinned = null;
  }

  /** Shows one network alone, or all of them. */
  show(network: Platform | null) {
    this.only = network ? 1 : 0;
    if (network) this.uniforms.uNet.value = NETS.indexOf(network);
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
  overview() { this.digGoal = 0; this.clear(); this.go({ target: new THREE.Vector3(0, -0.6, 0), az: this.cam.az, el: 0.4, dist: 32.5 * THREE.MathUtils.clamp(1.85 / this.camera.aspect, 1, 1.1) }); this.drift = true; }
  underground() { this.digGoal = 1; this.clear(); this.go({ target: new THREE.Vector3(0, -2.5, 0), az: near(this.cam.az, this.plan?.front ?? this.cam.az), el: 0.02, dist: this.camera.aspect < 0.8 ? 24 : 32 }); this.drift = false; }

  private clear() {
    this.uniforms.uRoot.value = -1;
    this.uniforms.uFocus.value = 0;
    this.uniforms.uHover.value = -1;
    this.pinned = null;
    this.theme = null;
  }

  focusGroup(id: string) {
    const l = this.plan;
    const i = l?.bulbs.findIndex((b) => b.group.id === id) ?? -1;
    if (!l || i < 0) return false;
    const b = l.bulbs[i];
    this.clear();
    this.uniforms.uRoot.value = i;
    this.uniforms.uFocus.value = 1;
    this.drift = false;
    this.digGoal = 1;
    this.go({ target: new THREE.Vector3(b.x * 0.55, -2.3, b.z * 0.55), az: near(this.cam.az, l.front), el: 0.0, dist: 23 });
    return true;
  }

  /** Goes to the garden of one theme. */
  focusTheme(id: string) {
    const p = this.plan?.plots.find((x) => x.id === id);
    if (!p) return false;
    this.clear();
    this.theme = id;
    this.digGoal = 0;
    this.drift = false;
    this.go({ target: new THREE.Vector3(p.x, p.y + 0.4, p.z), az: near(this.cam.az, Math.atan2(p.x, p.z)), el: 0.36, dist: 15 });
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
    this.go({ target: new THREE.Vector3(s.x, s.y + s.tall * 0.7, s.z), az: near(this.cam.az, Math.atan2(s.x, s.z)), el: 0.3, dist: 6.5 + s.tall * 1.6 });
    return true;
  }

  drag(dx: number, dy: number) {
    this.shot.az = this.cam.az - dx * 0.0052;
    this.shot.el = THREE.MathUtils.clamp(this.cam.el + dy * 0.004, this.digGoal ? -0.3 : 0.06, this.digGoal ? 0.16 : 1.25);
    this.cam.az = this.shot.az;
    this.cam.el = this.shot.el;
    this.manualUntil = this.clock + 4;
  }
  zoom(k: number) { this.shot.dist = THREE.MathUtils.clamp(this.shot.dist * k, 5, 42); this.manualUntil = this.clock + 4; }

  /** The flower or the bulb under the pointer. */
  pick(px: number, py: number): { spot?: Spot; group?: string } | null {
    const l = this.plan;
    if (!l) return null;
    const r = this.canvas.getBoundingClientRect();
    if (this.dig > 0.6) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1), this.camera);
      const hit = ray.intersectObjects(this.content!.children, true).find((h) => h.object.userData.group !== undefined);
      return hit ? { group: l.bulbs[hit.object.userData.group as number].group.id } : null;
    }
    // Flowers are aimed at by their head, or by their stem. In a crowd, the closest to the eye wins.
    let best: Spot | undefined;
    let near = Infinity;
    const x = px - r.left;
    const y = py - r.top;
    for (const s of this.spots) {
      if (s.birth > this.now * 1.04 || (this.only && NETS.indexOf(s.post.platform) !== this.uniforms.uNet.value)) continue;
      const wide = s.post.platform === "press" ? 0.2 : s.group >= 0 ? 0.16 : headOf(s, l.spacing);
      const tall = s.post.platform === "press" ? 0.5 : s.group >= 0 ? tulipOf(s) * 0.86 : s.tall;
      const top = this.project(s.x, s.y + tall, s.z);
      if (!top.ok) continue;
      const foot = this.project(s.x, s.y, s.z);
      const depth = this.camera.position.distanceTo(new THREE.Vector3(s.x, s.y + tall, s.z));
      const px1 = (r.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))) / depth;
      const onHead = Math.hypot(top.x - x, top.y - y) < Math.max(9, wide * px1);
      const onStem = y > top.y && y < foot.y && Math.abs(x - (top.x + (foot.x - top.x) * ((y - top.y) / Math.max(1, foot.y - top.y)))) < 5;
      const score = depth + (onHead ? 0 : 6);
      if ((onHead || onStem) && score < near) { near = score; best = s; }
    }
    return best ? { spot: best, group: best.group >= 0 ? l.bulbs[best.group].group.id : undefined } : null;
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
    this.uniforms.uPixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / (h * this.renderer.getPixelRatio());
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
    const small = this.canvas.clientWidth < 820;
    // A label never moves away from its garden. When two would overlap, the one further away gets a longer stem.
    const signs = l.plots
      .map((p) => ({ p, at: this.project(p.x, p.y + 0.5, p.z), far: this.camera.position.distanceTo(new THREE.Vector3(p.x, p.y, p.z)) }))
      .sort((a, b) => a.far - b.far);
    const boxes: { x: number; top: number; w: number; h: number }[] = [];
    for (const { p, at } of signs) {
      // `top` is the lower edge of the label: it stands on its stem.
      const { w, h } = this.sizes.get(p.id) ?? { w: 200, h: 50 };
      let stem = small ? 30 : 84;
      for (let i = 0; i < 12; i++) {
        const top = at.y - stem;
        const hit = boxes.find((b) => Math.abs(b.x - at.x) < (b.w + w) / 2 + 6 && top > b.top - b.h - 6 && top - h < b.top + 6);
        if (!hit) break;
        stem = at.y - (hit.top - hit.h - 7);
      }
      boxes.push({ x: at.x, top: at.y - stem, w, h });
      out.push({ id: p.id, kind: "plot", x: at.x, y: at.y, stem, visible: at.ok && this.dig < 0.15 && !this.pinned && (!this.theme || this.theme === p.id) });
    }
    // Every group has its name under its bulb. Where there is no room, the name moves down until it is free.
    const bulbs = l.bulbs.map((b) => {
      const p = this.project(b.x, b.y - b.size * 0.5, b.z);
      const top = this.project(b.x, b.y + b.size * 0.6, b.z).y;
      return { b, p, box: { x: p.x, w: (p.y - top) * 0.9, top, bottom: p.y } };
    });
    const taken = bulbs.map((v) => v.box);
    for (const { b, p, box } of [...bulbs].sort((u, v) => u.p.y - v.p.y || u.p.x - v.p.x)) {
      const i = l.bulbs.indexOf(b);
      const { w, h } = this.sizes.get(b.group.id) ?? { w: 150, h: 80 };
      let top = p.y + 6;
      if (only < 0) for (let k = 0; k < 40; k++) {
        const hit = taken.find((o) => o !== box && Math.abs(o.x - p.x) < (o.w + w) / 2 + 6 && top < o.bottom + 4 && top + h > o.top);
        if (!hit) break;
        top = hit.bottom + 5;
      }
      taken.push({ x: p.x, w, top, bottom: top + h });
      // Eased, so that a name slides to its place while the camera moves.
      const goal = top - p.y - 6;
      const was = this.sink.get(b.group.id) ?? goal;
      const stem = was + (goal - was) * 0.15;
      this.sink.set(b.group.id, stem);
      out.push({ id: b.group.id, kind: "group", x: p.x, y: p.y, stem, visible: p.ok && this.dig > 0.92 && (only < 0 || only === i) });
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
    this.uniforms.uOnly.value = damp(this.uniforms.uOnly.value as number, this.only, 4, dt);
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
