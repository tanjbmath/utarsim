import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path,root));
test('install manifest preserves the repository-relative app identity and valid icon sizes', () => {
  const manifest = JSON.parse(read('public/utarsim.webmanifest'));
  assert.equal(manifest.id,'/utarsim/');
  const page='https://tanjbmath.github.io/utarsim/';
  assert.equal(new URL(manifest.id,new URL(page).origin).href,page);
  assert.equal(manifest.start_url,'./');
  assert.equal(manifest.scope,'./');
  assert.equal(manifest.display,'standalone');
  assert.ok(manifest.name && manifest.short_name && manifest.theme_color && manifest.background_color);
  for (const [size,purpose] of [[192,'any'],[512,'any'],[512,'maskable']]) {
    const icon=manifest.icons.find(i=>i.sizes===size+'x'+size && i.purpose===purpose);
    assert.ok(icon);
    const bytes=read('public/'+icon.src);
    assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16),size);
    assert.equal(bytes.readUInt32BE(20),size);
  }
  const html=read('index.html').toString();
  assert.match(html,/rel="manifest"/);
  assert.match(html,/rel="apple-touch-icon"/);
});
test('installation is opt-in and independent from world save or cache operations', () => {
  const source=read('src/install-app.js').toString();
  for (const event of ['beforeinstallprompt','appinstalled','click']) assert.ok(source.includes(event));
  assert.match(source,/\.prompt\(\)/);
  assert.match(source,/Add to Home Screen/);
  assert.match(source,/Internet access is still required/);
  assert.doesNotMatch(source,/localStorage|sessionStorage|indexedDB|serviceWorker|caches\./);
});
