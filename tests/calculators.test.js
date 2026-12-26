// Run with: node --test "tests/*.test.js"
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../assets/js/calculators.js');
const solvents = require('../assets/js/solvents.js');
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

const surface = (o = {}) => c.surfaceEnergy({ ad: 21.8, ap: 51, aangle: 80, bd: 50.8, bp: 0, bangle: 40, cd: null, cp: null, cangle: null, gd: null, gp: null, ...o });
test('surface energy: hand-worked pair, and angles rebuilt from a known solid', () => {
  near(surface().total, 43.1, 0.05);
  // Solid with 30 dispersive and 9 polar: work out its angles, then recover it from two and three liquids.
  const angle = (d, p) => Math.acos(2 * (Math.sqrt(30 * d) + Math.sqrt(9 * p)) / (d + p) - 1) * 180 / Math.PI;
  const v = { aangle: angle(21.8, 51), bangle: angle(50.8, 0) };
  near(surface(v).d, 30); near(surface(v).p, 9);
  const three = surface({ ...v, cd: 29, cp: 19, cangle: angle(29, 19), gd: 21.8, gp: 51 });
  near(three.d, 30); near(three.p, 9); near(three.angle, v.aangle);
});
test('surface energy: unusable input is explained', () => {
  assert.ok(surface({ ad: 50, ap: 0 }).error);
  assert.ok(surface({ aangle: 170, bangle: 10 }).error);
});

test('cure: published constants, end points and the inverse', () => {
  const k = { total: 450, tg0: -35.8, tg1: 125.7, lambda: 0.4 };
  near(c.cure({ ...k, residual: 0, tg: null }).tg, 125.7); near(c.cure({ ...k, residual: 450, tg: null }).tg, -35.8);
  const r = c.cure({ ...k, residual: 90, tg: null });
  near(r.x, 0.8); near(c.cure({ ...k, residual: 90, tg: r.tg }).xTg, 0.8, 1e-9);
  assert.ok(c.cure({ ...k, residual: 451, tg: null }).error);
  assert.equal(c.cure({ total: 450, residual: 45, tg0: null, tg1: null, lambda: null, tg: null }).rows.length, 0);
});

const cell = (o = {}) => c.electrode({ loading: 24, thickness: 80, active: 95, carbon: 2, binder: 3, rhoa: 4.76, rhoc: 2.25, rhob: 1.77, capacity: 175, role: 'positive', other: null, ...o });
test('electrode: published solids density of 4.436 g/cm3, and porosity at the published density of 2.47', () => {
  near(cell().solid, 4.436, 0.001);
  near(cell({ loading: 2.47 * 8 }).porosity, 0.44, 0.005);
  near(cell().area, 3.99);
  near(cell({ other: 3.99 * 1.1 }).np, 1.1, 0.001); near(cell({ other: 3.99 / 1.1, role: 'negative' }).np, 1.1, 0.001);
  assert.ok(cell({ binder: 5 }).error); assert.ok(cell({ thickness: 40 }).error); assert.ok(cell({ rhob: null }).error);
  assert.ok(!cell({ active: 97, carbon: 0, rhoc: null }).error);
});

test('laminate: a void-free laminate gives zero voids, and voids lower the density', () => {
  const v = { faw: 200, plies: 8, rhof: 1.8, thickness: 1.6, target: null, wf: 60, rhom: 1.2 };
  const full = 1 / (0.6 / 1.8 + 0.4 / 1.2);
  near(c.laminate({ ...v, density: full }).voids, 0, 1e-9); near(c.laminate({ ...v, density: full * 0.97 }).voids, 0.03, 1e-9);
  near(c.laminate({ ...v, density: null }).vf, 0.5556, 1e-4);
  near(c.laminate({ ...v, density: null, target: 55.5556 }).need, 1.6, 1e-3);
  assert.ok(c.laminate({ ...v, density: null, thickness: 0.8 }).error);
});

test('exotherm and coating', () => {
  const e = { heat: 450, reactive: 100, cp: 1.8, start: 25, cured: 0 };
  near(c.exotherm(e).peak, 275); near(c.exotherm({ ...e, reactive: 50, cured: 50 }).rise, 62.5);
  const p = { dry: 100, solids: 65, thinner: 0, area: 100, loss: 0, density: null, weight: null, water: null };
  near(c.coating(p).spread, 6.5); near(c.coating(p).wet, 153.85); near(c.coating(p).litres, 15.38); near(c.coating({ ...p, loss: 50 }).litres, 30.77);
  // Solids volume laid down is the same with thinner: wet film x reduced solids = dry film.
  near(c.coating({ ...p, thinner: 10 }).wet * 0.65 / 1.1, 100, 1e-9);
  const w = c.coating({ ...p, density: 1.2, weight: 50, water: 40 });
  near(w.voc, 120); near(w.vocLess, 230.77);
  assert.ok(c.coating({ ...p, density: 1.2, weight: 70, water: 40 }).error);
  assert.ok(c.coating({ ...p, density: 1.2, weight: 10, water: 85 }).error);
});

test('resin match: a resin placed on a solvent scores zero, and held-back solvents never show', () => {
  const s = solvents.find((x) => x[0] === '1-Butanol');
  const r = c.resinMatch({ d: s[2], p: s[3], h: s[4], r: 5, flash: null }, solvents);
  assert.equal(r.list[0].s[0], '1-Butanol'); assert.equal(r.list[0].red, 0);
  assert.ok(r.list.every((q) => q.s[7] === 0 && q.s[1] !== '7732-18-5'));
  assert.ok(c.resinMatch({ d: 18, p: 10, h: 8, r: 8, flash: 60 }, solvents).list.every((q) => q.s[6] >= 60));
});

test('XPS: charge correction and table order', () => {
  const r = c.xps({ energy: 286.5, window: 0.3, carbon: 285.3, reference: 284.8 });
  near(r.energy, 286); assert.equal(r.hits[0].p[1], 'C–O');
  assert.equal(c.xps({ energy: 50, window: 0.5, carbon: null, reference: 284.8 }).hits.length, 0);
  c.PEAKS.forEach((p) => assert.ok(p[2] <= p[3]));
});

test('curing agents: every combination gives an answer or a way forward', () => {
  const on = (list) => Object.fromEntries(Object.keys(c.WORDS.want).map((k) => [k, list.includes(k)]));
  const wants = Object.keys(c.WORDS.want), sets = [[], ...wants.map((w) => [w]), ...wants.flatMap((a, i) => wants.slice(i + 1).map((b) => [a, b]))];
  for (const app in c.WORDS.app) for (const temp in c.WORDS.temp) for (const time in c.WORDS.time)
    for (const w of sets) for (const limit of ['none', 'odour', 'viscosity']) {
      const r = c.curing({ app, temp, time, limit, ...on(w) });
      assert.ok(!r.error && r.cards.length && r.cards.every((k) => k.rows.length));
      if (r.names.length) r.cards.forEach((k) => assert.match(k.find, /^https:\/\/www\.knowde\.com\/f\/k_[a-z%0-9]+\/products$/));
      r.names.forEach((n) => { const a = c.AGENTS.find((x) => x.name === n); assert.ok(a.app.includes(app) && a.temp.includes(temp) && a.time.split(' ').includes(time)); });
    }
  assert.equal(c.curing({ app: 'coating', temp: 'cold', time: 'hour', limit: 'none', ...on(['damp']) }).names[0], 'Phenalkamine');
  assert.equal(c.curing({ app: 'adhesive', temp: 'hot', time: 'onepart', limit: 'none', ...on([]) }).names[0], 'Dicyandiamide');
  assert.equal(c.curing({ app: 'composite', temp: 'warm', time: 'hours', limit: 'none', ...on(['flexible']) }).names[0], 'Polyetheramine');
  assert.ok(c.curing({ app: 'coating', temp: 'room', time: 'hour', limit: 'none', ...on(['heat', 'damp', 'colour']) }).error);
});

test('numbers read cleanly', () => {
  assert.equal(c.fmt(153.846), '153.8'); assert.equal(c.fmt(9.996), '10.0'); assert.equal(c.fmt(0.2), '0.20'); assert.equal(c.fmt(0.012), '0.012');
  assert.equal(c.fmt(-0.97), '−0.97'); assert.equal(c.fmt(-1e-9), '0.0');
});
