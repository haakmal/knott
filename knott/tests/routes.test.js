import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBasePath, slugify, knotSlug, knotHref, stringPath } from '../core/routes.js';

const config = { strings: { games: { publish: { enabled: true, path: 'games' } }, plays: {} } };

test('URLs use stable ids or explicit slugs independently of title edits', () => {
  assert.equal(knotHref(config, 'games', { id: 'azul', title: 'Azul' }), '/games/azul/');
  assert.equal(knotHref(config, 'games', { id: 'azul', title: 'Renamed' }, { basePath: '/collection/' }), '/collection/games/azul/');
  assert.equal(knotHref(config, 'games', { id: 'id-123', slug: 'azul' }), '/games/azul/');
  assert.equal(slugify('Ázul: summer pavilion'), 'azul-summer-pavilion');
  assert.equal(knotSlug({ id: 'Record 4' }), 'record-4');
});

test('disabled strings have no public detail route', () => {
  assert.equal(stringPath(config, 'plays'), null);
  assert.equal(knotHref(config, 'plays', { id: 'play-1' }), null);
  assert.throws(() => stringPath(config, 'unknown'), /Unknown string/);
});

test('unsafe and reserved publishing paths and slugs are rejected', () => {
  for (const path of ['../games', '/games', 'games/', 'games//new', 'Games', 'games%2fnew', 'knott', 'data/games', 'fabric/games', 'docs', 'dist']) {
    assert.throws(() => stringPath({ strings: { games: { publish: { enabled: true, path } } } }, 'games'));
  }
  for (const slug of ['../x', 'a/b', 'Uppercase', 'a?b', '<script>', 'a%2fb']) assert.throws(() => knotSlug({ id: 'good', slug }));
  assert.throws(() => knotSlug({ id: '🪢' }), /lowercase slug/);
});

test('base paths support local, project and custom-domain roots', () => {
  assert.equal(normalizeBasePath(''), '/');
  assert.equal(normalizeBasePath('/'), '/');
  assert.equal(normalizeBasePath('/My-Collection'), '/My-Collection/');
  for (const path of ['/../repo/', '/a//b', '/a%2fb', '/a?b', 'https://example.test/', '/a\\b']) assert.throws(() => normalizeBasePath(path));
});
