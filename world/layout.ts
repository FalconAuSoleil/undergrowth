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
  rug: { x: number; y: number; z: number; rot: number; w: number; d: number; rows: number; gap: number };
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
  /** Angle from which the shared roots are clearest. */
  front: number;
  /** What covers the ground, seen from above: red = footpath, green = flower bed. */
  map: { size: number; data: Uint8Array };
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

/** The map covers a little more than the island. Mirrored in GLSL by mapAt(). */
export const MAP_SPAN = 2 * R * 1.04;
const PATH = 0.17;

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
  const tile = Math.min(0.5, Math.max(0.25, spacing * 0.95));
  const step = tile * 0.74;
  const rowGap = tile * 1.4;

  // Flower beds first: the meadow grows around them.
  const order = field.roots.map((r, i) => ({ r, i, size: r.postIds.length })).sort((a, b) => b.size - a.size);
  const rugs: (Box["rug"] & { cols: number; reach: number })[] = new Array(field.roots.length);
  order.forEach(({ i, size }, k) => {
    // Rows like in a tulip field: close together along the row, a furrow between rows.
    const rows = Math.max(1, Math.round(Math.sqrt((size * step) / (1.45 * rowGap))));
    const cols = Math.max(1, Math.ceil(size / rows));
    const w = cols * step;
    const d = rows * rowGap;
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
    rugs[i] = { x: best.x, y: height(best.x, best.z), z: best.z, rot: (rnd() - 0.5) * 0.9, w, d, rows, gap: rowGap, cols, reach };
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
    const { rows } = g;
    r.postIds.map((id) => byId.get(id)).filter((p): p is Post => !!p).sort((a, b) => a.t - b.t).forEach((p, k) => {
      const u = ((k % g.cols) - (g.cols - 1) / 2) * step;
      const v = (Math.floor(k / g.cols) - (rows - 1) / 2) * rowGap;
      const c = Math.cos(g.rot);
      const s = Math.sin(g.rot);
      tiles.push(spot(p, g.x + u * c - v * s, g.z + u * s + v * c, g.rot));
    });
  });

  // Everything else is meadow. Each story is a part of it, and a footpath runs between two stories.
  const free = posts.filter((p) => !rootOf.has(p.id));
  const shelf = new Map<number, Post[]>();
  for (const p of free) { const k = storyOf.get(p.id) ?? 99; (shelf.get(k) ?? shelf.set(k, []).get(k)!).push(p); }
  const groups = [...shelf.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => shuffle(list, rnd));
  const key = (x: number, z: number) => {
    const q = Math.hypot(x, z);
    return (Math.atan2(z, x) + 0.55 * Math.sin(q * 0.6) + 0.22 * Math.sin(x * 0.9 + 2) * Math.cos(z * 0.8) + Math.PI * 6) % (Math.PI * 2);
  };
  const points = (density: number) => {
    const out: { x: number; z: number; key: number }[] = [];
    const m = Math.ceil(n * density);
    for (let i = 0; i < m; i++) {
      const q = R * 0.992 * Math.sqrt((i + 0.5) / m);
      const a = i * GOLDEN;
      const x = Math.cos(a) * q + (rnd() - 0.5) * spacing * 0.9;
      const z = Math.sin(a) * q + (rnd() - 0.5) * spacing * 0.9;
      if (Math.hypot(x, z) < R * 0.995 && !onRug(x, z, 0.12)) out.push({ x, z, key: key(x, z) });
    }
    return out;
  };
  // Borders are set where the open ground splits in the same proportions as the posts.
  const open = points(3).map((p) => p.key).sort((a, b) => a - b);
  const borders: number[] = [0];
  let seen = 0;
  for (const g of groups) { seen += g.length; borders.push(open[Math.min(open.length - 1, Math.floor((seen / Math.max(1, free.length)) * open.length))] ?? Math.PI * 2); }
  borders[borders.length - 1] = Math.PI * 2;
  // Small neighbours share one plot: a path every few steps would eat the meadow.
  const paths: number[] = [];
  if (groups.length > 1) {
    let since = Infinity;
    groups.forEach((g, i) => {
      if (since >= free.length * 0.07) { paths.push(borders[i]); since = 0; }
      since += g.length;
    });
    if (paths.length > 1 && since < free.length * 0.07) paths.pop();
  }
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const toPath = (x: number, z: number) => {
    if (!paths.length) return R;
    const k = key(x, z);
    const slope = Math.max(0.05, Math.hypot(turn(key(x + 0.04, z) - k), turn(key(x, z + 0.04) - k)) / 0.04);
    return Math.min(...paths.map((b) => Math.abs(turn(k - b)))) / slope;
  };
  const wild: Spot[] = [];
  const pressSpots: Spot[] = [];
  let shelves: { x: number; z: number }[][] = [];
  for (let density = 1.25; density < 7; density *= 1.3) {
    shelves = groups.map(() => []);
    for (const p of points(density)) {
      if (toPath(p.x, p.z) < PATH + 0.03) continue;
      const i = borders.findIndex((b, j) => j > 0 && p.key < b) - 1;
      if (i >= 0) shelves[i].push(p);
    }
    if (groups.every((g, i) => shelves[i].length >= g.length)) break;
  }
  groups.forEach((g, i) => {
    const room = shelves[i];
    g.forEach((p, j) => {
      const at = room.length ? room[Math.floor((j * room.length) / g.length) % room.length] : { x: 0, z: 0 };
      (p.platform === "press" ? pressSpots : wild).push(spot(p, at.x, at.z, rnd() * Math.PI * 2));
    });
  });

  const size = 320;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size - 0.5) * MAP_SPAN;
    const z = ((j + 0.5) / size - 0.5) * MAP_SPAN;
    const o = (j * size + i) * 4;
    data[o] = 255 * Math.max(0, Math.min(1, 1.5 - toPath(x, z) / PATH));
    data[o + 1] = onRug(x, z, 0.05) ? 255 : 0;
    data[o + 3] = 255;
  }

  // Seen from `front`, bulbs stand side by side and never hide each other.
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
  // Bulbs of the same publisher stay together, so roots do not cross.
  const wish = field.roots.map((r, i) => actorU[actorIds.indexOf(r.actorId)] * 0.8 + across(rugs[i]) * 0.25);
  const boxU = line(wish, Math.min(2.5, 14 / Math.max(1, field.roots.length - 1)));
  const boxes = field.roots.map((root, i): Box => ({ root, actor: actorIds.indexOf(root.actorId), rug: rugs[i], ...put(boxU[i], along(rugs[i]) * 0.3), y: -2.5 }));

  // A story is named at a plant of its own, well inside its plot: an average point can land in the neighbour's.
  const plants = [...wild, ...pressSpots, ...tiles];
  const stories = field.stories.map((s, i) => {
    const mine = [...wild, ...pressSpots].filter((w) => w.story === i);
    const others = plants.filter((w) => w.story !== i || w.root >= 0);
    const cx = mine.reduce((v, w) => v + w.x, 0) / (mine.length || 1);
    const cz = mine.reduce((v, w) => v + w.z, 0) / (mine.length || 1);
    const step = Math.max(1, Math.floor(mine.length / 150));
    let best = { x: cx, z: cz };
    let top = -Infinity;
    for (let k = 0; k < mine.length; k += step) {
      const { x, z } = mine[k];
      const room = others.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.z - z)), 1.5);
      const score = room - 0.06 * Math.hypot(x - cx, z - cz);
      if (score > top) { top = score; best = { x, z }; }
    }
    return { id: s.id, title: s.title, count: s.postIds.length, ...best, y: height(best.x, best.z) };
  });
  return { wild, press: pressSpots, tiles, tile, spacing, boxes, actors, stories, front, map: { size, data } };
}

const shuffle = <T,>(list: T[], rnd: () => number): T[] => list.map((v) => [rnd(), v] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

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
