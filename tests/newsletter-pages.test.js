// Run with: node --test "tests/*.test.js"
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const count = (text, part) => text.split(part).length - 1;

test('every page has the newsletter strip and footer links once', () => {
  for (const name of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
    const page = read(name);
    const footer = page.slice(page.indexOf('<footer class="site-footer">'));
    assert.equal(count(page, 'class="footer__newsletter"'), 1, name);
    assert.equal(count(footer, 'href="newsletter.html"'), 2, name); // strip button and link list
    assert.equal(count(footer, 'href="privacy.html"'), 1, name);
  }
});

test('the form posts straight to the confirmation service', () => {
  const page = read('newsletter.html');
  assert.match(page, /<form[^>]*action="https:\/\/data\.greenchemx\.com\/newsletter\/join"[^>]*method="post"/);
  assert.doesNotMatch(page, /data-validate/); // the contact form's script would send it to Web3Forms' format
  assert.match(page, /<label[^>]*for="newsletter-email"/);
  assert.match(page, /<input[^>]*type="email"[^>]*name="email"[^>]*required/);
  assert.match(page, /name="website"/);
});

test('both pages are complete, listed for search engines', () => {
  for (const name of ['newsletter.html', 'privacy.html']) {
    const page = read(name);
    assert.equal(count(page, '<h1'), 1, name);
    assert.equal(count(page, `<link rel="canonical" href="https://greenchemx.com/${name}">`), 1, name);
    assert.equal(count(read('sitemap.xml'), `https://greenchemx.com/${name}<`), 1, name);
  }
});

test('every issue is listed as a past issue and complete, without a postal address', () => {
  const issues = fs.readdirSync(root).filter((f) => /^newsletter-\d{4}-\d{2}\.html$/.test(f));
  assert.ok(issues.length);
  for (const name of issues) {
    const page = read(name);
    assert.equal(count(read('newsletter.html'), `href="${name}"`), 1, name);
    assert.equal(count(page, '<h1'), 1, name);
    assert.equal(count(page, `<link rel="canonical" href="https://greenchemx.com/${name}">`), 1, name);
    assert.equal(count(read('sitemap.xml'), `https://greenchemx.com/${name}<`), 1, name);
    assert.doesNotMatch(page, /\bTX,? \d{5}|RESEND_/i, name); // the address goes only in the email
    for (const [, id] of page.matchAll(/href="#(src-\d+)"/g)) assert.equal(count(page, `id="${id}"`), 1, `${name} ${id}`);
  }
});
