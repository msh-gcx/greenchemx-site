// Run with: node --test "tests/*.test.js"
// The Tool Advisor: its routes are plain HTML in advisor.html, and main.js turns them into questions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8').replace(/\r/g, '');
const all = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
const menu = read('tools.html').match(/id="menu-tools"[\s\S]*?\n  <\/div>/)[0];
const boxes = all(menu, /href="(tools-[a-z-]+\.html)"/g);

const page = fs.existsSync(path.join(__dirname, '..', 'advisor.html')) ? read('advisor.html') : '';
const goals = all(page, /<section class="tool-group" data-goal>\s*<h2>(.*?)<\/h2>/g);
const routes = page.split('<section class="advisor__route"').slice(1).map((part) => part.split('</section>')[0]).map((part) => ({
  id: part.match(/ id="([^"]+)"/)[1],
  answers: all(part, /<li data-answer="([^"]+)"/g),
  limits: part.match(/<p data-limits>(.*?)<\/p>/)[1],
  steps: [...part.matchAll(/<li(?: data-for="([^"]*)")?><a href="([^"]+)">(.*?)<\/a>/g)].map((m) => ({ for: m[1] ? m[1].split(' ') : [], href: m[2], title: m[3] })),
}));

test('there are 30 routes under six goals, each with its own address', () => {
  assert.equal(goals.length, 6);
  assert.equal(routes.length, 30);
  assert.equal(new Set(routes.map((r) => r.id)).size, 30);
});

test('every tool in a route is on a toolbox page under the same name', () => {
  const titles = Object.fromEntries(boxes.flatMap((f) => [...read(f).matchAll(/<h3><a href="([^"]+)">(.*?)<\/a><\/h3>/g)].map((m) => [m[1], m[2]])));
  assert.notEqual(routes.length, 0);
  for (const r of routes) for (const s of r.steps) assert.equal(s.title, titles[s.href], `${r.id}: ${s.href}`);
});

test('every answer gives one to five tools, and not sure at most six', () => {
  assert.notEqual(routes.length, 0);
  for (const r of routes) {
    assert.ok(r.steps.length >= 1 && r.steps.length <= (r.answers.length ? 6 : 5), r.id);
    for (const a of r.answers) {
      const n = r.steps.filter((s) => !s.for.length || s.for.includes(a)).length;
      assert.ok(n >= 1 && n <= 5, `${r.id}/${a}: ${n}`);
    }
    for (const s of r.steps) for (const f of s.for) assert.ok(r.answers.includes(f), `${r.id}: ${f}`);
    assert.ok(!r.answers.includes('not-sure'), `${r.id}: not-sure is added by the script`);
  }
});

test('every route says what its tools cannot tell', () => {
  assert.notEqual(routes.length, 0);
  for (const r of routes) assert.ok(r.limits.length > 20, r.id);
});

test('the page is in the sitemap', () => {
  assert.match(read('sitemap.xml'), /<loc>https:\/\/greenchemx\.com\/advisor\.html<\/loc>/);
});

const mainJs = read('assets/js/main.js');
const pull = (name) => new Function(`${(mainJs.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n  \\}\\n`)) || [''])[0]}; return typeof ${name} === 'function' ? ${name} : null;`)();

test('the address opens the right question or tool set', () => {
  const advisorState = pull('advisorState');
  assert.ok(advisorState, 'advisorState is missing');
  const at = (hash) => { const s = advisorState(hash, { 'bond-moisture': [], 'cure-problem': ['epoxy', 'pu'] }); return [s.route, s.answer]; };
  assert.deepEqual(at(''), [null, null]);
  assert.deepEqual(at('#bond-moisture'), ['bond-moisture', null]);
  assert.deepEqual(at('#cure-problem'), ['cure-problem', null]);
  assert.deepEqual(at('#cure-problem/epoxy'), ['cure-problem', 'epoxy']);
  assert.deepEqual(at('#cure-problem/not-sure'), ['cure-problem', 'not-sure']);
  assert.deepEqual(at('#cure-problem/xyz'), ['cure-problem', null]);
  assert.deepEqual(at('#bond-moisture/epoxy'), ['bond-moisture', null]);
  assert.deepEqual(at('#bond-moisture/not-sure'), ['bond-moisture', null]);
  assert.deepEqual(at('#nonsense'), [null, null]);
  assert.deepEqual(at('#constructor'), [null, null]);
});

test('the contact form knows the advisor', () => {
  assert.ok(mainJs.includes("'#from=tool-advisor': 'Tool Advisor: '"));
});

test('search finds tools by name and by description, names first', () => {
  const advisorSearch = pull('advisorSearch');
  assert.ok(advisorSearch, 'advisorSearch is missing');
  const plain = (s) => s.replace(/<[^>]+>/g, '');
  const tools = boxes.flatMap((f) => read(f).split('<article class="article">').slice(1).map((a) => ({
    name: plain(a.match(/<h3>(.*?)<\/h3>/)[1]), label: plain(a.match(/article__meta">(.*?)<\/span>/)[1]),
    text: plain(a.match(/<p>(.*?)<\/p>/)[1]), category: '', href: a.match(/href="([^"]+)"/)[1],
  })));
  const hits = (q) => advisorSearch(tools, q).map((t) => t.href.split('/').pop());
  assert.ok(hits('thiele').includes('thiele-modulus-calculator.html'));
  assert.ok(hits('coupon weight').includes('corrosion-rate-calculator.html'));
  assert.deepEqual(hits('THIELE'), hits('thiele'));
  assert.deepEqual(hits('zzzz'), []);
  assert.deepEqual(hits('   '), []);
  assert.doesNotThrow(() => hits('c++ ('));
  const small = [{ name: 'A', label: '', text: 'pump', category: '', href: 'a' }, { name: 'Pump', label: '', text: '', category: '', href: 'b' }];
  assert.deepEqual(advisorSearch(small, 'pump').map((t) => t.href), ['b', 'a']);
});

test('every page links to the advisor from the Tools menu and the phone menu', () => {
  for (const name of fs.readdirSync(path.join(__dirname, '..')).filter((f) => f.endsWith('.html'))) {
    const text = read(name);
    if (!text.includes('data-menu-panel="tools"')) continue;
    assert.equal(all(text, /(<li><a href="advisor\.html"[^>]*>Tool Advisor<\/a><\/li>)/g).length, 1, name);
    assert.equal(all(text, /(<a class="megamenu__feature" href="advisor\.html")/g).length, 1, name);
  }
});

test('the Tools page offers the advisor before the list of areas', () => {
  const main = read('tools.html').split('<main')[1];
  const at = main.indexOf('href="advisor.html"');
  assert.ok(at > 0 && at < main.indexOf('class="tool-nav"'));
});

test('search ignores the kind of dash and apostrophe, and tool names show plain characters', () => {
  const advisorSearch = pull('advisorSearch');
  const tools = [['Epoxy–Amine Mix Ratio Calculator', 'a'], ['Poisson’s Ratio', 'b'], ['Gage R&R Calculator', 'c']].map(([name, href]) => ({ name, label: '', text: '', category: '', href }));
  for (const [q, href] of [['epoxy-amine', 'a'], ['epoxy–amine', 'a'], ['epoxy amine', 'a'], ["poisson's", 'b'], ['poisson’s', 'b'], ['gage r&r', 'c']]) assert.deepEqual(advisorSearch(tools, q).map((t) => t.href), [href], q);
  assert.deepEqual(advisorSearch(tools, ' - '), []);
  for (const name of ['advisor.html', ...boxes]) assert.doesNotMatch(read(name), /&amp;amp;/, name);
});

test('the pump step comes after the pressure drop it needs', () => {
  const steps = routes.find((r) => r.id === 'pump-fluid').steps.map((s) => s.href.split('/').pop());
  for (const first of ['pipe-pressure-drop-calculator.html', 'shear-thinning-flow-calculator.html']) assert.ok(steps.indexOf(first) < steps.indexOf('pump-power-npsh-calculator.html'), first);
});

test('the routes still show when the script does not load', () => {
  assert.match(page, /<script src="assets\/js\/main\.js\?v=\w+" defer onerror="document\.documentElement\.classList\.remove\('has-js'\)"><\/script>/);
});

test('a screen reader hears which tool set is shown', () => {
  assert.match(mainJs, /status\.textContent = done \? [^;]*querySelector\('h3'\)\.textContent/);
});
