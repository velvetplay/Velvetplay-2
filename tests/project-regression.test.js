const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('all inline browser scripts parse without syntax errors', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'index.html'),
    'utf8'
  );
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes, source]) => !/\bsrc\s*=/.test(attributes) && source.trim());

  assert.ok(scripts.length > 0, 'Expected at least one inline script');

  for (const [, , source] of scripts) {
    assert.doesNotThrow(() => new vm.Script(source), 'Inline browser script must parse');
  }
});

test('creator playlists retain sequential playback and one viewing-session flow', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'index.html'),
    'utf8'
  );

  assert.match(html, /const playlist=Array\.isArray\(configuredVideos\)/);
  assert.match(html, /activeCreatorPlaylistIndex\+\+/);
  assert.match(html, /handleCreatorEnded/);
  assert.match(html, /startCreatorVideoClip/);
  assert.match(html, /flushPendingVideoUsage/);
  assert.match(html, /if\(!activeVideoSessionId\)/);
  const ended = html.slice(
    html.indexOf('async function handleCreatorEnded'),
    html.indexOf('function handleCreatorError')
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
