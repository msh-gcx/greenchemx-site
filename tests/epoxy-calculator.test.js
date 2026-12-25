// Run with: node --test "tests/*.test.js"
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate, encode, decode, format } = require('../assets/js/epoxy-calculator.js');

const near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const simple = (over = {}) => ({
  resins: [{ eq: 190, parts: 100 }], hardeners: [{ eq: 24.4, parts: 100 }], index: 1, batch: 100, ...over,
});

test('single resin and hardener', () => {
  near(calculate(simple()).phr, 12.84);
  near(calculate(simple({ index: 0.9 })).phr, 11.56);
});

test('blends are averaged by equivalents, not by weight', () => {
  const pair = [{ eq: 190, parts: 50 }, { eq: 500, parts: 50 }];
  near(calculate(simple({ resins: pair })).eew, 275.36);
  near(calculate(simple({ hardeners: pair })).ahew, 275.36);
});

test('batch weights add up and equivalents balance', () => {
  const r = calculate({
    resins: [{ eq: 190, parts: 3 }, { eq: 500, parts: 1 }],
    hardeners: [{ eq: 24.4, parts: 20 }, { eq: 115, parts: 80 }],
    index: 0.95, batch: 2500,
  });
  near([...r.resins, ...r.hardeners].reduce((a, b) => a + b), 2500, 1e-6);
  near(r.resins[0] / r.resins[1], 3, 1e-9);
  const epoxy = r.resins[0] / 190 + r.resins[1] / 500;
  const amine = r.hardeners[0] / 24.4 + r.hardeners[1] / 115;
  near(amine / epoxy, 0.95, 1e-9);
});

test('volume ratio needs every density', () => {
  const resins = [{ eq: 190, parts: 100, density: 1.16 }];
  near(calculate(simple({ resins, hardeners: [{ eq: 24.4, parts: 100, density: 0.98 }] })).volume, 15.2);
  assert.equal(calculate(simple({ resins })).volume, null);
});

test('anything but a positive number gives no result', () => {
  for (const bad of [0, -5, NaN, Infinity, '', 'abc', undefined, null]) {
    assert.equal(calculate(simple({ resins: [{ eq: bad, parts: 100 }] })), null);
    assert.equal(calculate(simple({ hardeners: [{ eq: 24.4, parts: bad }] })), null);
    assert.equal(calculate(simple({ index: bad })), null);
    assert.equal(calculate(simple({ batch: bad })), null);
  }
  assert.equal(calculate(simple({ resins: [] })), null);
});

test('shared links survive a round trip and damaged ones do not throw', () => {
  const s = {
    resins: [['190', '60', '1.16'], ['500', '40', '']], hardeners: [['24.4', '100', '']], index: '0.9', batch: '250',
  };
  assert.deepEqual(decode('#' + encode(s)), s);
  for (const bad of ['', '#', '#main', '#r=', '#%E0%A4%A']) assert.equal(decode(bad), null);
  const odd = decode('#r=<img>,-1,x;1,2,3;1,2,3;1,2,3;1,2,3&h=24.4');
  assert.deepEqual(odd.resins[0], ['', '', '']);
  assert.equal(odd.resins.length, 3);
  assert.equal(odd.index, '');
});

test('results show 1 decimal, 2 below 10, and never a false zero', () => {
  assert.equal(format(12.842), '12.8');
  assert.equal(format(9.876), '9.88');
  assert.equal(format(9.996), '10.0');
  assert.equal(format(2500), '2,500.0');
  assert.equal(format(0.0004), '0.0004');
});
