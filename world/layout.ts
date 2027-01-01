import type { Field, Group, Post } from "../lib/types";

/** Where everything stands. Pure maths, no rendering: same field in, same island out. */

export const R = 10;

export interface Spot {
  post: Post;
  /** Position in the sorted list of posts, 0 to 1: the moment this post appears during the replay. */
  birth: number;
  x: number;
  y: number;
  z: number;
  /** Index of its group, or -1. */
  group: number;
  rot: number;
  /** 0 to 1: how far the post went. */
  reach: number;
  /** Height of the plant, in world units. */
  tall: number;
}

/** Rows of tulips: the posts of one group in one theme. */
export interface Bed { group: number; x: number; y: number; z: number; rot: number; w: number; d: number; rows: number; gap: number }

const FLOOR = 0.95;

/**
 * The groups that have their name written in the earth. With many groups, only the ones that matter:
 * the others show their name under the pointer, and in the list. A phone has room for four names.
 */
export function signed(groups: Group[], small = false): Set<string> {
  if (small && groups.length > 4) return new Set();
  const rank = (g: Group) => (g.level === "warning" ? 2 : 1);
  const deep = groups.filter((g) => g.level !== "shared").sort((a, b) => rank(b) - rank(a) || (b.views ?? 0) - (a.views ?? 0)).slice(0, 6);
  const near = groups.filter((g) => g.level === "shared");
  return new Set([...deep, ...(near.length <= 5 ? near : [])].map((g) => g.id));
}

/** One bulb per group. Its tulips can stand in several gardens. */
export interface Bulb { group: Group; x: number; y: number; z: number; size: number }

/** One theme, one garden. */
export interface Plot { id: string; x: number; y: number; z: number }

export interface Layout {
  own: Spot[];
  press: Spot[];
  tulips: Spot[];
  spacing: number;
  step: number;
  beds: Bed[];
  bulbs: Bulb[];
  plots: Plot[];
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
const PATH = 0.2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * How far a post went, from 0 (nobody) to 1 (tens of millions).
 * Each step of ten times more views adds the same amount. Facebook hides the views of texts and photos: there, one like counts as 25 views.
 */
export function reachOf(p: Pick<Post, "views" | "likes">): number {
  const v = p.views ?? (p.likes ?? 0) * 25;
  return Math.min(1, Math.max(0, (Math.log10(v + 10) - 1) / 6.3));
}
/** Most posts stay small, and the few that everybody saw stand far above them. */
const tallOf = (reach: number) => 0.38 + 2.9 * reach ** 2.9;

export function layout(field: Field): Layout {
  const rnd = random(7);
  const posts = [...field.posts].sort((a, b) => a.t - b.t);
  const n = Math.max(1, posts.length);
  const birthOf = new Map(posts.map((p, i) => [p.id, i / n]));
  const groupOf = new Map<string, number>();
  field.groups.forEach((g, i) => g.postIds.forEach((id) => groupOf.set(id, i)));

  const spacing = Math.min(1.25, Math.sqrt((Math.PI * R * R * 0.8) / n));
  const step = Math.min(0.5, Math.max(0.28, spacing * 0.5));
  const rowGap = step * 1.5;
  const spot = (post: Post, x: number, z: number, rot: number): Spot => {
    const reach = reachOf(post);
    return { post, x, z, rot, y: height(x, z), birth: birthOf.get(post.id)!, group: groupOf.get(post.id) ?? -1, reach, tall: tallOf(reach) };
  };

  // The island is cut like a cake with wavy edges, one slice per theme. A small theme still gets a slice you can see.
  const key = (x: number, z: number) => {
    const q = Math.hypot(x, z);
    return (Math.atan2(z, x) + 0.4 * Math.sin(q * 0.55) + 0.16 * Math.sin(x * 0.9 + 2) * Math.cos(z * 0.8) + Math.PI * 6) % (Math.PI * 2);
  };
  const present = field.themes.filter((t) => t.postIds.length);
  const themeOf = new Map(present.flatMap((t, i) => t.postIds.map((id) => [id, i] as const)));
  const counts = present.map((t) => t.postIds.length);
  const weights = counts.map((c) => Math.max(c, n * 0.09));
  const sum = weights.reduce((a, b) => a + b, 0);
  const keys: number[] = [];
  for (let i = 0; i < 6000; i++) { const q = R * Math.sqrt((i + 0.5) / 6000); keys.push(key(Math.cos(i * GOLDEN) * q, Math.sin(i * GOLDEN) * q)); }
  keys.sort((a, b) => a - b);
  const borders: number[] = [0];
  let part = 0;
  for (const w of weights) { part += w; borders.push(keys[Math.min(keys.length - 1, Math.floor((part / sum) * keys.length))]); }
  borders[borders.length - 1] = Math.PI * 2;
  const paths = present.length > 1 ? borders.slice(0, -1) : [];
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const toPath = (x: number, z: number) => {
    if (!paths.length) return R;
    const k = key(x, z);
    const slope = Math.max(0.05, Math.hypot(turn(key(x + 0.04, z) - k), turn(key(x, z + 0.04) - k)) / 0.04);
    return Math.min(...paths.map((b) => Math.abs(turn(k - b)))) / slope;
  };
  const plotAt = (x: number, z: number) => { const k = key(x, z); return Math.max(0, borders.findIndex((b, j) => j > 0 && k < b) - 1); };

  // Flower beds first: the other plants grow around them.
  const wanted = field.groups.flatMap((g, group) => present.map((_, plot) => ({ group, plot, list: g.postIds.map((id) => posts[Math.round(birthOf.get(id)! * n)]).filter((p) => p && themeOf.get(p.id) === plot).sort((a, b) => a.t - b.t) }))).filter((w) => w.list.length);
  wanted.sort((a, b) => b.list.length - a.list.length);
  const beds: (Bed & { reach: number })[] = [];
  const tulips: Spot[] = [];
  for (const w of wanted) {
    const size = w.list.length;
    const rows = Math.max(1, Math.round(Math.sqrt((size * step) / (1.5 * rowGap))));
    const cols = Math.ceil(size / rows);
    const bw = cols * step;
    const bd = rows * rowGap;
    const reach = Math.hypot(bw, bd) / 2;
    let best = { x: 0, z: 0, score: -Infinity };
    for (let tries = 0; tries < 900; tries++) {
      const a = rnd() * Math.PI * 2;
      const q = Math.sqrt(rnd()) * Math.max(0.5, R * 0.9 - reach);
      const x = Math.cos(a) * q;
      const z = Math.sin(a) * q;
      if (plotAt(x, z) !== w.plot) continue;
      const clear = beds.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.z - z) - o.reach - reach), 2);
      const inside = toPath(x, z) - reach - PATH;
      const score = Math.min(clear, 0.5) * 4 + Math.min(inside, 0.3) * 4 + q * 0.04;
      if (score > best.score) best = { x, z, score };
    }
    const bed = { group: w.group, x: best.x, y: height(best.x, best.z), z: best.z, rot: (rnd() - 0.5) * 0.9, w: bw, d: bd, rows, gap: rowGap, reach };
    beds.push(bed);
    w.list.forEach((p, k) => {
      const u = ((k % cols) - (cols - 1) / 2) * step;
      const v = (Math.floor(k / cols) - (rows - 1) / 2) * rowGap;
      const c = Math.cos(bed.rot);
      const s = Math.sin(bed.rot);
      tulips.push(spot(p, bed.x + u * c - v * s, bed.z + u * s + v * c, bed.rot));
    });
  }
  const onBed = (x: number, z: number, pad: number) =>
    beds.some((g) => {
      const c = Math.cos(-g.rot);
      const s = Math.sin(-g.rot);
      const dx = x - g.x;
      const dz = z - g.z;
      return Math.abs(dx * c - dz * s) < g.w / 2 + pad && Math.abs(dx * s + dz * c) < g.d / 2 + pad;
    });

  // Everyone else stands alone in the garden of their theme.
  const free = present.map((_, i) => shuffle(posts.filter((p) => themeOf.get(p.id) === i && !groupOf.has(p.id)), rnd));
  let room: { x: number; z: number }[][] = [];
  for (let density = 1.1; present.length && density < 12; density *= 1.2) {
    room = present.map(() => []);
    const m = Math.ceil(n * density);
    for (let i = 0; i < m; i++) {
      const q = R * 0.975 * Math.sqrt((i + 0.5) / m);
      const jig = spacing * 0.35;
      const x = Math.cos(i * GOLDEN) * q + (rnd() - 0.5) * jig;
      const z = Math.sin(i * GOLDEN) * q + (rnd() - 0.5) * jig;
      if (Math.hypot(x, z) < R * 0.985 && toPath(x, z) > PATH + 0.1 && !onBed(x, z, 0.16)) room[plotAt(x, z)].push({ x, z });
    }
    if (free.every((g, i) => room[i].length >= g.length)) break;
  }
  const own: Spot[] = [];
  const press: Spot[] = [];
  free.forEach((list, i) => list.forEach((p, j) => {
    const r = room[i];
    const at = r.length ? r[Math.floor((j * r.length) / list.length) % r.length] : { x: 0, z: 0 };
    (p.platform === "press" ? press : own).push(spot(p, at.x, at.z, rnd() * Math.PI * 2));
  }));

  const size = 320;
  const data = new Uint8Array(size * size * 4);
  const mid = present.map(() => ({ x: 0, z: 0, n: 0 }));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size - 0.5) * MAP_SPAN;
    const z = ((j + 0.5) / size - 0.5) * MAP_SPAN;
    const o = (j * size + i) * 4;
    data[o] = 255 * Math.max(0, Math.min(1, 1.5 - toPath(x, z) / PATH));
    data[o + 1] = onBed(x, z, 0.05) ? 255 : 0;
    data[o + 3] = 255;
    if (present.length && Math.hypot(x, z) < R) { const m = mid[plotAt(x, z)]; m.x += x; m.z += z; m.n++; }
  }
  // The name of a garden stands well inside it: as far as possible from the paths, and close to its middle.
  const plots = present.map(({ id }, i): Plot => {
    const cx = mid[i].x / (mid[i].n || 1);
    const cz = mid[i].z / (mid[i].n || 1);
    let best = { x: cx, z: cz, score: -Infinity };
    for (let x = -R; x <= R; x += 0.4) for (let z = -R; z <= R; z += 0.4) {
      if (Math.hypot(x, z) > R * 0.86 || plotAt(x, z) !== i) continue;
      const score = Math.min(toPath(x, z), 2.2) - Math.hypot(x - cx, z - cz) * 0.35;
      if (score > best.score) best = { x, z, score };
    }
    return { id, x: best.x, y: height(best.x, best.z), z: best.z };
  });

  // Seen from `front`, bulbs stand side by side, on two levels, and never hide each other.
  const front = facing(beds.length ? beds : [{ x: 0, z: 0 }]);
  const ux = Math.cos(front);
  const uz = -Math.sin(front);
  const across = (p: { x: number; z: number }) => p.x * ux + p.z * uz;
  const wish = field.groups.map((_, i) => { const mine = beds.filter((b) => b.group === i); return mine.reduce((v, b) => v + across(b), 0) / (mine.length || 1); });
  const row = (pick: (g: Group) => boolean) => [...wish.keys()].filter((i) => pick(field.groups[i])).sort((a, b) => wish[a] - wish[b]);
  const place = new Map<number, { at: number; y: number; most: number }>();
  // The deeper a group hangs, the less ordinary it looks. Ordinary groups stay near the flowers, on one to three lines.
  const near = row((g) => g.level === "shared");
  const floors = near.length <= 7 ? 1 : near.length <= 18 ? 2 : 3;
  const gap = Math.min(3.4, 11.6 / Math.max(1, near.length - 1));
  near.forEach((i, k) => place.set(i, { at: (k - (near.length - 1) / 2) * gap, y: -2.9 - (k % floors) * FLOOR, most: Math.min(floors * gap, floors > 1 ? Math.hypot(gap, FLOOR) : 9) - 0.14 }));
  const end = -2.9 - (floors - 1) * FLOOR;
  // The others share one line of columns, so that no name has a bulb under it.
  const deep = row((g) => g.level !== "shared");
  const wide = Math.min(3.3, 7 / Math.max(1, deep.length - 1));
  deep.forEach((i, k) => place.set(i, { at: (k - (deep.length - 1) / 2) * wide, y: field.groups[i].level === "warning" ? Math.min(-6.3, end - 2.5) : Math.min(-4.8, end - 1.3), most: wide - 0.14 }));
  const bulbs = field.groups.map((group, i): Bulb => {
    const p = place.get(i)!;
    return { group, x: p.at * ux, z: p.at * uz, y: p.y, size: Math.max(0.3, Math.min(1.7, p.most, 0.75 + 0.16 * Math.sqrt(group.postIds.length))) };
  });
  return { own, press, tulips, spacing, step, beds, bulbs, plots, front, map: { size, data } };
}

const shuffle = <T,>(list: T[], rnd: () => number): T[] => list.map((v) => [rnd(), v] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** The direction from which the beds look the furthest apart. */
function facing(beds: { x: number; z: number }[]): number {
  let best = { az: 0.5, room: -1 };
  for (let k = 0; k < 90; k++) {
    const az = (k / 90) * Math.PI * 2;
    const v = beds.map((r) => r.x * Math.cos(az) - r.z * Math.sin(az)).sort((a, b) => a - b);
    const room = v.length < 2 ? 0 : v[v.length - 1] - v[0];
    if (room > best.room + 1e-6) best = { az, room };
  }
  return best.az;
}
