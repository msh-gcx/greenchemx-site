// Run with: node --test "tests/*.test.js"
// The calculators live in the private database app. Here: public pages, written by its make_public_tools.py.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter((f) => /-(calculator|selector|finder|match)\.html$/.test(f));

test('each older tool keeps its page with a worked example and a way in', () => {
  assert.equal(pages.length, 11);
  for (const name of pages) {
    const page = fs.readFileSync(path.join(root, name), 'utf8');
    assert.match(page, /Worked Example/, name);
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
