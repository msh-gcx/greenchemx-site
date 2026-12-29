const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html')).map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8').replace(/\r/g, '')])
  .filter(([, html]) => html.includes('id="menu-tools"'));

test('the Tools menu opens with the Tool Advisor and the Chemical Database on every page', () => {
  assert.ok(pages.length >= 53);
  for (const [name, html] of pages) {
    const menu = html.slice(html.indexOf('id="menu-tools"'), html.indexOf('</header>'));
    const links = [...menu.slice(0, menu.indexOf('megamenu__inner')).matchAll(/class="megamenu__feature" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(links, ['advisor.html', 'https://data.greenchemx.com/'], name);
  }
});

// The real script with a page that has only the account link.
function account(href, cookie, address) {
  const listeners = {}, on = (type, run) => { (listeners[type] = listeners[type] || []).push(run); };
  const link = { href, lastChild: { textContent: 'Sign In' }, hasAttribute: () => /\/tools\//.test(href) };
  const location = Object.assign(new URL(address), { replace: (to) => { location.went = to; }, reload: () => { location.reloads = (location.reloads || 0) + 1; } });
  const document = { cookie, visibilityState: 'visible', addEventListener: on, querySelector: () => link };
  const source = fs.readFileSync(path.join(root, 'assets/js/main.js'), 'utf8').replace(/\r/g, '');
  const code = source.slice(source.indexOf('  function initAccount()'), source.indexOf('  /* ---', source.indexOf('  function initAccount()')));
  vm.runInNewContext(code + '\ninitAccount();', { document, window: { addEventListener: on }, location, URL, encodeURIComponent });
  return { link, location, document, back: (type, persisted = true) => listeners[type].forEach((run) => run({ type, persisted })) };
}
const SIGN_IN = 'https://data.greenchemx.com/account/sign-in?next=/';

test('an open page follows a sign-in and a sign-out made in another tab', () => {
  for (const type of ['visibilitychange', 'pageshow']) {
    const page = account(SIGN_IN, '', 'https://greenchemx.com/insights.html');
    assert.strictEqual(page.link.lastChild.textContent, 'Sign In');
    const before = page.link.href;
    assert.strictEqual(new URL(before).searchParams.get('next'), 'https://greenchemx.com/insights.html');
    page.document.cookie = 'a=1; gcx_member=1';
    page.back(type);
    assert.deepStrictEqual([page.link.lastChild.textContent, page.link.href], ['Account', 'https://data.greenchemx.com/account']);
    page.document.cookie = 'a=1';
    page.back(type);
    assert.deepStrictEqual([page.link.lastChild.textContent, page.link.href], ['Sign In', before]);
  }
});

test('an open tool follows a sign-out, and signing in again returns to the tool', () => {
  const page = account('https://data.greenchemx.com/account', 'gcx_member=1', 'https://data.greenchemx.com/tools/optics.html');
  assert.strictEqual(page.link.lastChild.textContent, 'Account');
  page.document.cookie = '';
  page.back('visibilitychange');
  assert.strictEqual(page.link.lastChild.textContent, 'Sign In');
  assert.strictEqual(new URL(page.link.href).searchParams.get('next'), '/tools/optics.html');
});

test('a page that invites visitors to join opens the tool after a sign-in', () => {
  const page = account('https://data.greenchemx.com/account/sign-in?next=/tools/optics.html', '', 'https://data.greenchemx.com/tools/optics.html');
  assert.strictEqual(page.location.went, undefined);
  page.document.cookie = 'gcx_member=1';
  page.back('visibilitychange');
  assert.strictEqual(page.location.reloads, 1, 'the same address needs a reload');
  const older = account('https://data.greenchemx.com/account/sign-in?next=/tools/optics.html', 'gcx_member=1', 'https://greenchemx.com/optics.html#a=1');
  assert.strictEqual(older.location.went, 'https://data.greenchemx.com/tools/optics.html#a=1');
});

test('a sign-in cookie without a session never reloads a page in a loop', () => {
  const page = account('https://data.greenchemx.com/account/sign-in?next=/tools/optics.html', 'gcx_member=1', 'https://data.greenchemx.com/tools/optics.html');
  page.back('pageshow', false); // every page load ends with this event
  assert.deepStrictEqual([page.location.went, page.location.reloads], [undefined, undefined]);
});
