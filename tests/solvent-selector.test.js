// Run with: node --test "tests/*.test.js"
const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../assets/js/solvents.js');
const { distance, mix, select, encode, decode, shown } = require('../assets/js/solvent-selector.js');

const get = (cas) => data.find((s) => s[1] === cas);
const TOLUENE = '108-88-3', HEPTANE = '142-82-5', METHANOL = '67-56-1', THF = '109-99-9', WATER = '7732-18-5';
const target = (...cas) => cas.map((c) => ({ solvent: get(c), parts: 1 }));
const none = { flash: null, low: null, high: null, suspected: false };

test('distance matches a hand calculation and is zero for the same solvent', () => {
  // acetone 15.5/10.4/7.0, MEK 16.0/9.0/5.1: 4(0.5^2) + 1.4^2 + 1.9^2 = 6.57
  const [a, m] = [get('67-64-1'), get('78-93-3')].map((s) => s.slice(2, 5));
  assert.ok(Math.abs(distance(a, m) - Math.sqrt(6.57)) < 1e-9);
  assert.equal(distance(a, a), 0);
});

test('a mixture is the volume average', () => {
  assert.deepEqual(mix([{ solvent: ['', '', 10, 0, 4], parts: 1 }, { solvent: ['', '', 20, 8, 0], parts: 3 }]), [17.5, 6, 1]);
});

test('data is complete and plausible', () => {
  assert.equal(new Set(data.map((s) => s[1])).size, data.length);
  for (const [name, cas, d, p, h, bp, flash, health] of data) {
    const digits = cas.replace(/-/g, '');
    const sum = [...digits.slice(0, -1)].reverse().reduce((t, x, i) => t + x * (i + 1), 0);
    assert.equal(sum % 10, +digits.at(-1), `${name}: CAS check digit`);
    assert.ok(d >= 14 && d <= 21 && p >= 0 && p <= 22 && h >= 0 && h <= 43, name);
    assert.ok(bp === null || (bp >= 30 && bp <= 300), name);
    assert.ok(flash === null || bp === null || flash < bp, name);
    assert.ok([0, 1, 2].includes(health), name);
  }
  assert.deepEqual(get(THF).slice(2, 5), [16.8, 5.7, 8]); // the value the chemical database had shifted by a row
});

test('the replaced solvents, water and serious health classes are never suggested', () => {
  const banned = new Set(data.filter((s) => s[7] === 2).map((s) => s[1]));
  for (const s of data) {
    for (const suspected of [false, true]) {
      const r = select(data, target(s[1]), { ...none, suspected });
      const used = [...r.singles.map((x) => x.solvent), ...r.blends.flatMap((x) => [x.a, x.b])];
      for (const u of used) {
        assert.ok(u[1] !== s[1] && u[1] !== WATER && !banned.has(u[1]), `${u[0]} for ${s[0]}`);
        if (!suspected) assert.equal(u[7], 0);
      }
    }
  }
});

test('solvents held back or flagged in review keep their class', () => {
  for (const cas of ['646-06-0', '105-58-8', '616-38-6', '109-66-0']) assert.equal(get(cas)[7], 2);
  for (const cas of ['100-41-4', '98-56-6', '119-64-2', '123-42-2', '110-12-3']) assert.equal(get(cas)[7], 1);
  for (const cas of [THF, '96-47-9', '142-96-1', '119-64-2', '67-63-0', '78-92-2', '108-93-0']) assert.equal(get(cas)[8], 1);
  assert.ok(!select(data, target('108-38-3'), { ...none, flash: 34 }).singles.some((x) => x.solvent[1] === '107-98-2'));
});

test('a close match is never shown as exact', () => {
  assert.deepEqual([0, 0.01, 0.05, 2.56].map(shown), ['0.0', '<0.1', '0.1', '2.6']);
});

test('suggestions are ranked, and a blend always beats both of its parts', () => {
  const t = target(TOLUENE), h = mix(t), r = select(data, t, none);
  assert.equal(r.singles.length, 5);
  assert.ok(r.blends.length > 0);
  for (const list of [r.singles, r.blends]) {
    for (let i = 1; i < list.length; i++) assert.ok(list[i].ra >= list[i - 1].ra);
  }
  for (const b of r.blends) {
    assert.ok(b.ra < distance(h, b.a.slice(2, 5)) && b.ra < distance(h, b.b.slice(2, 5)));
    assert.ok(b.share >= 10 && b.share <= 90);
  }
});

test('solvents that do not mix are not paired', () => {
  // Halfway between heptane and methanol: the pair would match exactly, but it separates.
  const r = select(data, target(HEPTANE, METHANOL), none);
  for (const b of r.blends) assert.ok(distance(b.a.slice(2, 5), b.b.slice(2, 5)) <= 12);
});

test('limits apply to every part, and missing data never passes', () => {
  const r = select(data, target(TOLUENE), { ...none, flash: 38, low: 120, high: 200, suspected: true });
  assert.ok(r.singles.length > 0);
  for (const s of [...r.singles.map((x) => x.solvent), ...r.blends.flatMap((x) => [x.a, x.b])]) {
    assert.ok(s[6] !== null && s[6] >= 38 && s[5] >= 120 && s[5] <= 200, s[0]);
  }
  assert.deepEqual(select(data, target(TOLUENE), { ...none, flash: 500 }), { count: 0, singles: [], blends: [] });
});

test('shared links survive a round trip and damaged ones do not throw', () => {
  const s = { target: [[TOLUENE, '1'], [HEPTANE, '2.5']], flash: '-5', low: '', high: '150', suspected: true };
  assert.deepEqual(decode('#' + encode(s)), s);
  for (const bad of ['', '#main', '#t=', '#%E0%A4%A']) assert.equal(decode(bad), null);
  assert.deepEqual(decode('#t=%3Cimg%3E:x,1:1,2:2,3:3&fp=abc'),
    { target: [['<img>', ''], ['1', '1'], ['2', '2']], flash: '', low: '', high: '', suspected: false });
});
