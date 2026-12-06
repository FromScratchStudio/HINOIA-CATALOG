import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { bundle, writeSidecar } from '../scripts/pack.mjs';

test('writeSidecar : écrit le jumeau .js lisible par le navigateur, sans réécrire un jumeau à jour', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-'));
  const json = join(dir, 'sequence.json');
  writeFileSync(json, JSON.stringify({ title: 'a</script>b', sequences: [] }));
  assert.equal(writeSidecar(json), true);
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(join(dir, 'sequence.js'), 'utf8'), sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.__HINOIA_DATA__)), { title: 'a</script>b', sequences: [] });
  assert.equal(writeSidecar(json), false);
  const later = new Date(Date.now() + 5000);
  utimesSync(json, later, later); // JSON modifié → jumeau périmé
  assert.equal(writeSidecar(json), true);
});

test('bundle : retire import/export et reste un script classique valide', () => {
  const code = bundle(['js/render.js', 'js/theme.js', 'js/load.js', 'js/brand.js', 'js/home.js']);
  assert.doesNotMatch(code, /^(import|export)\s/m);
  assert.doesNotThrow(() => new vm.Script(code));
});
