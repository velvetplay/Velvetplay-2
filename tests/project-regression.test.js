const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const publicDir = path.join(__dirname, '..', 'public');

test('external browser application script loads and parses', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const appScriptPath = path.join(publicDir, 'assets', 'app.js');
  const appScript = fs.readFileSync(appScriptPath, 'utf8');

  assert.match(html, /<script defer src="\/assets\/app\.js\?v=[^"]+"><\/script>/);
  assert.ok(appScript.trim().length > 1000, 'Expected the extracted application script');
  assert.doesNotThrow(() => new vm.Script(appScript), 'External browser application script must parse');

  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes, source]) => !/\bsrc\s*=/.test(attributes) && source.trim());

  for (const [, , source] of inlineScripts) {
    assert.doesNotThrow(() => new vm.Script(source), 'Inline browser script must parse');
  }
});

test('creator playlists retain sequential playback and one viewing-session flow', () => {
  const appScript = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');

  assert.match(appScript, /const playlist=Array\.isArray\(configuredVideos\)/);
  assert.match(appScript, /activeCreatorPlaylistIndex\+\+/);
  assert.match(appScript, /handleCreatorEnded/);
  assert.match(appScript, /startCreatorVideoClip/);
  assert.match(appScript, /flushPendingVideoUsage/);
  assert.match(appScript, /if\(!activeVideoSessionId\)/);

  const ended = appScript.slice(
    appScript.indexOf('async function handleCreatorEnded'),
    appScript.indexOf('function handleCreatorError')
  );

  assert.match(ended, /if\(id&&hasNext\)[\s\S]*?flushPendingVideoUsage/);
  assert.match(ended, /if\(hasNext\)[\s\S]*?startCreatorVideoClip/);
});

test('database retry migration handles duplicate usage events after pause or stop', () => {
  const migration = fs.readFileSync(
    path.join(
      __dirname,
      '..',
      'supabase',
      'migrations',
      '20261207014731_make_video_usage_retries_safe_after_session_state_changes.sql'
    ),
    'utf8'
  );

  assert.match(migration, /on conflict \(idempotency_key\)/i);
  assert.ok(
    migration.indexOf('if v_ledger_id is null') <
      migration.indexOf("if v_session.status <> 'playing'"),
    'Duplicate usage retries must be resolved before checking the current session state'
  );
});

test('new creator session closes previous active sessions and uses consistent lock order', () => {
  const migration = fs.readFileSync(
    path.join(
      __dirname,
      '..',
      'supabase',
      'migrations',
      '20261207020214_serialize_member_video_sessions_and_usage.sql'
    ),
    'utf8'
  );

  assert.match(migration, /status in \(\s*'playing', 'paused'\s*\)/i);
  assert.ok(
    migration.indexOf('from public.vp_members') <
      migration.indexOf('from public.vp_video_sessions'),
    'Both start and usage functions must lock the member before its video session'
  );
});
