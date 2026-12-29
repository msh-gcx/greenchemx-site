// Run with: node --test "tests/*.test.js"
// The calculators live in the private database app. Here: public pages, written by its make_public_tools.py.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const boxes = ['tools-materials-formulation.html', 'tools-formulation-additives.html', 'tools-thermoplastics.html', 'tools-surface-analysis.html', 'tools-corrosion-durability.html', 'tools-properties-units.html', 'tools-process-engineering.html', 'tools-heat-transfer.html', 'tools-chemical-species-transport.html', 'tools-fluid-flow-and-cfd.html', 'tools-electrochemistry.html', 'tools-batteries.html', 'tools-semiconductors.html', 'tools-plasma.html', 'tools-optics.html', 'tools-molecular-dynamics.html', 'tools-design-engineering.html', 'tools-mathematics.html', 'tools-statistics.html'];
const pages = fs.readdirSync(root).filter((f) => /-(calculator|selector|finder|match)\.html$/.test(f));

test('each older tool keeps its page with a worked example and a way in', () => {
  assert.equal(pages.length, 11);
  for (const name of pages) {
    const page = fs.readFileSync(path.join(root, name), 'utf8');
    assert.match(page, /Worked Example/, name);
    assert.match(page, /accepts no liability/, name);
    assert.ok(page.includes(`href="https://data.greenchemx.com/account/join?next=/tools/${name}"`), name);
    assert.ok(page.includes(`location.replace('https://data.greenchemx.com/tools/${name}'`), name);
    assert.ok(page.includes(`<link rel="canonical" href="https://greenchemx.com/${name}">`), name);
    assert.doesNotMatch(page, /<form/, name);
  }
});

test('no calculator script is in this public repository, and every script and page linked exists', () => {
  assert.deepEqual(fs.readdirSync(path.join(root, 'assets/js')), ['main.js']);
  for (const name of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
    const page = fs.readFileSync(path.join(root, name), 'utf8');
    for (const [, link] of page.matchAll(/(?:href|src)="(?![a-z]+:|#)([^"#?]+)/g)) assert.ok(fs.existsSync(path.join(root, link)), `${name}: ${link}`);
  }
});

test('every page has Sign In in its header', () => {
  for (const name of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
    const page = fs.readFileSync(path.join(root, name), 'utf8');
    assert.match(page, /<a class="nav__account" (?:data-join )?href="https:\/\/data\.greenchemx\.com\/account\/sign-in\?next=\/[^"]*"><svg.*?<\/svg>Sign In<\/a>/, name);
  }
});

test('every page has the Tools menu, and every link to a tool group finds it', () => {
  for (const name of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
    const page = fs.readFileSync(path.join(root, name), 'utf8');
    for (const part of ['data-menu-trigger="tools"', 'data-menu-panel="tools"', ...boxes.map((f) => `href="${f}"`)]) assert.ok(page.includes(part), `${name}: ${part}`);
    for (const [, file, id] of page.matchAll(/href="(tools[a-z-]*\.html)#([a-z-]+)"/g)) assert.ok(fs.readFileSync(path.join(root, file), 'utf8').includes(`id="${id}"`), `${name}: ${file}#${id}`);
    const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${name}: an id is used twice`);
  }
});

test('the subpages list all 270 tools once', () => {
  const listed = boxes.flatMap((f) =>
    [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/<h3><a href="https:\/\/data\.greenchemx\.com\/tools\/([^"]+)"/g)].map((m) => m[1]));
  assert.equal(listed.length, 270);
  assert.equal(new Set(listed).size, 270);
});

test('the header follows the shared sign-in cookie', () => {
  const code = fs.readFileSync(path.join(root, 'assets/js/main.js'), 'utf8').replace(/\r/g, '').match(/function initAccount\(\) \{[\s\S]*?\n  \}\n/)[0];
  const run = (cookie, href, isTool) => {
    const link = { href, lastChild: { textContent: 'Sign In' }, hasAttribute: () => isTool };
    let went = null;
    const location = { origin: 'https://greenchemx.com', pathname: '/about.html', hash: '', replace: (to) => { went = to; } };
    new Function('document', 'location', 'window', code + 'initAccount();')({ cookie, querySelector: () => link, addEventListener() {} }, location, { addEventListener() {} });
    return [link.lastChild.textContent, link.href, went];
  };
  const signIn = 'https://data.greenchemx.com/account/sign-in?next=/';
  assert.deepEqual(run('', signIn, false), ['Sign In', signIn.slice(0, -1) + 'https%3A%2F%2Fgreenchemx.com%2Fabout.html', null]);
  assert.deepEqual(run('a=b; gcx_member=1', signIn, false), ['Account', 'https://data.greenchemx.com/account', null]);
  assert.equal(run('gcx_member=1', signIn + 'tools/x.html', true)[2], 'https://data.greenchemx.com/tools/x.html');
  assert.deepEqual(run('', signIn + 'tools/x.html', true), ['Sign In', signIn + 'tools/x.html', null]);
});
