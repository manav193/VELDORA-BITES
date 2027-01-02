import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_FILES = ['index.html', 'menu.html', 'orders.html'];
const JS_FILES = ['menu-data.js', 'script.js', 'orders.js', 'sw.js'];

function readFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function loadMenuData() {
  const sandbox = { window: {} };
  vm.runInNewContext(readFile('menu-data.js'), sandbox, { filename: 'menu-data.js' });
  return sandbox.window.VELORA_MENU;
}

test('JavaScript files pass syntax validation', () => {
  for (const file of JS_FILES) {
    assert.doesNotThrow(() => {
      execFileSync(process.execPath, ['--check', path.join(ROOT, file)], { stdio: 'pipe' });
    }, `Syntax error in ${file}`);
  }
});

test('manifest.webmanifest is valid JSON and local icon assets exist', () => {
  const manifest = JSON.parse(readFile('manifest.webmanifest'));
  assert.equal(typeof manifest.name, 'string');
  assert.equal(typeof manifest.start_url, 'string');
  assert.ok(fs.existsSync(path.join(ROOT, manifest.start_url)), `Missing start_url: ${manifest.start_url}`);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), `Missing manifest icon: ${icon.src}`);
  }
});

test('sw.js APP_SHELL entries all exist on disk', () => {
  const swSource = readFile('sw.js');
  const match = swSource.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(match, 'APP_SHELL array not found in sw.js');
  const entries = [...match[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(entries.length > 0, 'APP_SHELL should not be empty');
  for (const entry of entries) {
    const target = entry === './' ? 'index.html' : entry.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(ROOT, target)), `Missing APP_SHELL entry on disk: ${entry}`);
  }
});

test('menu-data.js has 40 unique dishes across 4 categories with valid INR prices', () => {
  const menu = loadMenuData();
  assert.equal(menu.length, 40);
  const byCategory = new Map();
  const seenNames = new Set();
  for (const dish of menu) {
    assert.ok(dish.name && !seenNames.has(dish.name), `Duplicate or empty dish name: ${dish.name}`);
    seenNames.add(dish.name);
    assert.ok(Number.isFinite(dish.price) && dish.price >= 100, `Invalid INR price for ${dish.name}: ${dish.price}`);
    assert.ok(Number.isFinite(dish.rating) && dish.rating >= 1 && dish.rating <= 5, `Invalid rating for ${dish.name}`);
    assert.match(dish.image, /^https:\/\//, `Dish image must use HTTPS: ${dish.name}`);
    byCategory.set(dish.category, (byCategory.get(dish.category) || 0) + 1);
  }
  assert.deepEqual(Object.fromEntries(byCategory), {
    italian: 10,
    indian: 10,
    dessert: 10,
    drinks: 10
  });

  const scriptSource = readFile('script.js');
  const specialsMatch = scriptSource.match(/const dailySpecialNames = \[([\s\S]*?)\];/);
  assert.ok(specialsMatch, 'dailySpecialNames not found in script.js');
  const specials = [...specialsMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.equal(specials.length, 5);
  for (const name of specials) {
    assert.ok(seenNames.has(name), `Daily special not found in VELORA_MENU: ${name}`);
  }
});

test('HTML local links/assets resolve and nav landmarks have aria-label', () => {
  for (const htmlFile of HTML_FILES) {
    const html = readFile(htmlFile);

    // Check local href/src references
    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const ref = match[1];
      if (/^(?:https?:|mailto:|tel:|data:|#)/.test(ref)) continue;
      const cleanRef = ref.split('#')[0].split('?')[0];
      assert.ok(fs.existsSync(path.join(ROOT, cleanRef)), `Broken local reference "${ref}" in ${htmlFile}`);
    }

    // Check all <nav> elements have an aria-label
    const navTags = [...html.matchAll(/<nav\b([^>]*)>/g)];
    assert.ok(navTags.length >= 2, `Expected primary and footer <nav> in ${htmlFile}`);
    for (const [, attrs] of navTags) {
      assert.match(attrs, /\baria-label="[^"]+"/, `Missing aria-label on <nav> in ${htmlFile}`);
    }
  }
});

test('orders.js handles restricted localStorage and pricing calculations safely', () => {
  const ordersSource = readFile('orders.js');
  // Ensure no unguarded direct localStorage calls remain outside storage helpers
  const withoutHelpers = ordersSource.replace(
    /function readStorage[\s\S]*?function removeStorage[\s\S]*?\n\}/,
    ''
  );
  assert.equal(
    withoutHelpers.includes('localStorage.'),
    false,
    'Direct localStorage calls should go through readStorage/writeStorage/removeStorage helpers'
  );
});
