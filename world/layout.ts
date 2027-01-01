import type { Field, Post, Root } from "../lib/types";

/** Where everything stands. Pure maths, no rendering: same field in, same island out. */

export const R = 10;

export interface Spot {
  post: Post;
  /** Position in the sorted list of posts, 0 to 1: the moment this post appears during the replay. */
  birth: number;
  x: number;
  y: number;
  z: number;
  story: number;
  root: number;
  rot: number;
}

export interface Box {
  root: Root;
  x: number;
  y: number;
  z: number;
  rug: { x: number; y: number; z: number; rot: number; w: number; d: number };
  actor: number;
}

export interface ActorSpot {
  id: string;
  x: number;
  y: number;
  z: number;
  known: boolean;
}

export interface Layout {
  wild: Spot[];
  press: Spot[];
  tiles: Spot[];
  tile: number;
  spacing: number;
  boxes: Box[];
  actors: ActorSpot[];
  stories: { id: string; title: string; count: number; x: number; y: number; z: number }[];
  /** Angle from which the wiring is clearest. */
  front: number;
}

/** Rolling ground. Mirrored in GLSL by HEIGHT_GLSL: keep both in step. */
export function height(x: number, z: number): number {
  const r = Math.hypot(x, z) / R;
  const edge = Math.max(0, (r - 0.8) / 0.2);
  return 0.42 * Math.sin(x * 0.34 + 1.3) * Math.cos(z * 0.29 - 0.4) + 0.2 * Math.sin(x * 0.71 - z * 0.52) - 0.55 * edge * edge;
}

export const HEIGHT_GLSL = /* glsl */ `
float ground(vec2 p){
  float r = length(p)/${R.toFixed(1)};
  float e = max(0., (r-.8)/.2);
  return .42*sin(p.x*.34+1.3)*cos(p.y*.29-.4) + .2*sin(p.x*.71-p.y*.52) - .55*e*e;
}`;

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function layout(field: Field): Layout {
  const rnd = random(7);
  const posts = [...field.posts].sort((a, b) => a.t - b.t);
  const n = Math.max(1, posts.length);
  const birthOf = new Map(posts.map((p, i) => [p.id, i / n]));
  const storyOf = new Map<string, number>();
  field.stories.forEach((s, i) => s.postIds.forEach((id) => storyOf.set(id, i)));
  const rootOf = new Map<string, number>();
  field.roots.forEach((r, i) => r.postIds.forEach((id) => rootOf.set(id, i)));

  const spacing = Math.sqrt((Math.PI * R * R * 0.86) / n);
  const tile = Math.min(0.62, Math.max(0.24, spacing * 0.92));

  // Rugs of plastic first: the meadow grows around them.
  const order = field.roots.map((r, i) => ({ r, i, size: r.postIds.length })).sort((a, b) => b.size - a.size);
  const rugs: (Box["rug"] & { cols: number; reach: number })[] = new Array(field.roots.length);
  order.forEach(({ i, size }, k) => {
    const cols = Math.max(1, Math.ceil(Math.sqrt(size * 1.5)));
    const rows = Math.ceil(size / cols);
    const w = cols * tile;
    const d = rows * tile;
    const reach = Math.hypot(w, d) / 2;
    let best = { x: 0, z: 0, score: -Infinity };
    for (let tries = 0; tries < 400; tries++) {
      const a = k === 0 && tries === 0 ? 0.9 : rnd() * Math.PI * 2;
      const q = Math.sqrt(rnd()) * Math.max(0.5, R * 0.84 - reach);
      const x = Math.cos(a) * q;
      const z = Math.sin(a) * q;
      let clear = R;
      for (const o of rugs) if (o) clear = Math.min(clear, Math.hypot(o.x - x, o.z - z) - o.reach - reach);
      // Prefer the front half, where the opening shot looks.
      const score = Math.min(clear, 1.2) * 4 + z * 0.12 - Math.abs(q - R * 0.45) * 0.1;
      if (score > best.score) best = { x, z, score };
    }
    rugs[i] = { x: best.x, y: height(best.x, best.z), z: best.z, rot: (rnd() - 0.5) * 0.9, w, d, cols, reach };
  });
  const onRug = (x: number, z: number, pad: number) =>
    rugs.some((g) => {
      const c = Math.cos(-g.rot);
      const s = Math.sin(-g.rot);
      const dx = x - g.x;
      const dz = z - g.z;
      return Math.abs(dx * c - dz * s) < g.w / 2 + pad && Math.abs(dx * s + dz * c) < g.d / 2 + pad;
    });

  const spot = (post: Post, x: number, z: number, rot: number): Spot => ({
    post, x, z, rot,
    y: height(x, z),
    birth: birthOf.get(post.id)!,
    story: storyOf.get(post.id) ?? -1,
    root: rootOf.get(post.id) ?? -1,
  });

  const tiles: Spot[] = [];
  const byId = new Map(posts.map((p) => [p.id, p]));
  field.roots.forEach((r, i) => {
    const g = rugs[i];
    const rows = Math.ceil(r.postIds.length / g.cols);
    r.postIds.map((id) => byId.get(id)).filter((p): p is Post => !!p).sort((a, b) => a.t - b.t).forEach((p, k) => {
      const u = ((k % g.cols) - (g.cols - 1) / 2) * tile;
      const v = (Math.floor(k / g.cols) - (rows - 1) / 2) * tile;
      const c = Math.cos(g.rot);
      const s = Math.sin(g.rot);
      tiles.push(spot(p, g.x + u * c - v * s, g.z + u * s + v * c, g.rot));
    });
  });

  // Free posts: stories take neighbouring sectors whose borders are bent by noise, so it reads as a meadow, not a pie.
  const free = posts.filter((p) => !rootOf.has(p.id));
  const ground: { x: number; z: number; key: number }[] = [];
  for (let density = 1; ground.length < free.length && density < 4; density *= 1.15) {
    ground.length = 0;
    const m = Math.ceil(n * density * 1.1);
    for (let i = 0; i < m; i++) {
      const q = R * 0.992 * Math.sqrt((i + 0.5) / m);
      const a = i * GOLDEN;
      const x = Math.cos(a) * q + (rnd() - 0.5) * spacing * 0.9;
      const z = Math.sin(a) * q + (rnd() - 0.5) * spacing * 0.9;
      if (Math.hypot(x, z) > R * 0.995 || onRug(x, z, 0.1)) continue;
      const bend = 0.55 * Math.sin(q * 0.6) + 0.22 * Math.sin(x * 0.9 + 2) * Math.cos(z * 0.8);
      ground.push({ x, z, key: (Math.atan2(z, x) + bend + Math.PI * 6) % (Math.PI * 2) });
    }
  }
  while (ground.length > free.length) ground.splice(Math.floor(rnd() * ground.length), 1);
  ground.sort((a, b) => a.key - b.key);
  const ordered = [...free].map((p) => ({ p, s: storyOf.get(p.id) ?? 99, r: rnd() })).sort((a, b) => a.s - b.s || a.r - b.r);
  const wild: Spot[] = [];
  const pressSpots: Spot[] = [];
  ordered.forEach(({ p }, i) => {
    const g = ground[i] ?? { x: 0, z: 0 };
    (p.platform === "press" ? pressSpots : wild).push(spot(p, g.x, g.z, rnd() * Math.PI * 2));
  });

  // Underground reads like a wiring diagram: seen from `front`, boxes and owners stand side by side and never hide each other.
  const actorIds = [...new Set(field.roots.map((r) => r.actorId))];
  const front = facing(rugs);
  const ux = Math.cos(front);
  const uz = -Math.sin(front);
  const across = (p: { x: number; z: number }) => p.x * ux + p.z * uz;
  const along = (p: { x: number; z: number }) => p.x * Math.sin(front) + p.z * Math.cos(front);
  const put = (u: number, v: number) => ({ x: u * ux + v * Math.sin(front), z: u * uz + v * Math.cos(front) });
  const meanOf = (id: string) => { const m = field.roots.flatMap((r, k) => (r.actorId === id ? [across(rugs[k])] : [])); return m.reduce((s, v) => s + v, 0) / m.length; };
  const actorU = line(actorIds.map((id) => meanOf(id) * 0.5), Math.min(3.7, 11 / Math.max(1, actorIds.length - 1)));
  const actors = actorIds.map((id, i): ActorSpot => {
    const known = field.actors.find((a) => a.id === id)?.attribution === "documented";
    return { id, ...put(actorU[i], 0.4), y: known ? -5.2 : -4.7, known };
  });
  // Boxes of the same owner stay together, so wires do not cross.
  const wish = field.roots.map((r, i) => actorU[actorIds.indexOf(r.actorId)] * 0.8 + across(rugs[i]) * 0.25);
  const boxU = line(wish, Math.min(2.5, 14 / Math.max(1, field.roots.length - 1)));
  const boxes = field.roots.map((root, i): Box => ({ root, actor: actorIds.indexOf(root.actorId), rug: rugs[i], ...put(boxU[i], along(rugs[i]) * 0.3), y: -2.5 }));

  const stories = field.stories.map((s, i) => {
    const mine = [...wild, ...pressSpots].filter((w) => w.story === i);
    const ax = mine.reduce((v, w) => v + w.x, 0) / (mine.length || 1);
    const az = mine.reduce((v, w) => v + w.z, 0) / (mine.length || 1);
    return { id: s.id, title: s.title, count: s.postIds.length, x: ax, z: az, y: height(ax, az) + 1.1 };
  });
  return { wild, press: pressSpots, tiles, tile, spacing, boxes, actors, stories, front };
}

/** The direction from which the rugs look the furthest apart. */
function facing(rugs: { x: number; z: number }[]): number {
  let best = { az: 0.5, room: -1 };
  for (let k = 0; k < 90; k++) {
    const az = (k / 90) * Math.PI * 2;
    const v = rugs.map((r) => r.x * Math.cos(az) - r.z * Math.sin(az)).sort((a, b) => a - b);
    const room = v.length < 2 ? 0 : Math.min(...v.slice(1).map((q, i) => q - v[i]));
    if (room > best.room + 1e-6) best = { az, room };
  }
  return best.az;
}

/** Keeps the order of the wished positions, guarantees a gap, and centres the row. */
function line(wish: number[], gap: number): number[] {
  const order = wish.map((u, i) => ({ u, i })).sort((a, b) => a.u - b.u);
  for (let k = 1; k < order.length; k++) order[k].u = Math.max(order[k].u, order[k - 1].u + gap);
  const mid = order.length ? (order[0].u + order[order.length - 1].u) / 2 : 0;
  const out = new Array<number>(wish.length);
  for (const o of order) out[o.i] = o.u - mid;
  return out;
}
