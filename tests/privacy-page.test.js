// Run with: node --test "tests/*.test.js"
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('every page links to the privacy page once in the footer', () => {
  for (const name of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
    const page = read(name);
    assert.equal(page.slice(page.indexOf('<footer class="site-footer">')).split('href="privacy.html"').length, 2, name);
  }
});

test('the privacy page is complete, in the sitemap and carries no personal name', () => {
  const page = read('privacy.html');
  assert.equal(page.split('<h1').length, 2);
  assert.match(read('sitemap.xml'), /https:\/\/greenchemx\.com\/privacy\.html</);
  assert.doesNotMatch(page, /Majid|Sharifi/i);
});
