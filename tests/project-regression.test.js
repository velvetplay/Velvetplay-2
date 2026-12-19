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


test('creator catalog is loaded before application logic and preserves configured data', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const catalogPath = path.join(publicDir, 'assets', 'catalog.js');
  const catalog = fs.readFileSync(catalogPath, 'utf8');
  const catalogTag = html.indexOf('/assets/catalog.js');
  const appTag = html.indexOf('/assets/app.js');

  assert.ok(catalogTag >= 0 && appTag > catalogTag, 'Catalog must load before app.js');
  assert.doesNotThrow(() => new vm.Script(catalog), 'Catalog script must parse');
  assert.match(catalog, /const creators=\[/);
  assert.match(catalog, /const creatorVideoUrls=\{/);
  assert.match(catalog, /const packages=\[/);
  assert.match(catalog, /minutes:15,price:50,hot:true/);
});


test('standalone video player module loads before app and parses independently', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const playerPath = path.join(publicDir, 'assets', 'player.js');
  const player = fs.readFileSync(playerPath, 'utf8');
  const catalogTag = html.indexOf('/assets/catalog.js');
  const playerTag = html.indexOf('/assets/player.js');
  const appTag = html.indexOf('/assets/app.js');

  assert.ok(catalogTag >= 0 && playerTag > catalogTag && appTag > playerTag);
  assert.doesNotThrow(() => new vm.Script(player), 'Player module must parse independently');
  assert.match(player, /function VelvetPlayer\(/);
  assert.match(player, /const VP_SPEEDS=/);
});


test('pending M-Pesa attempts cannot be resubmitted after navigation or reload', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');

  assert.match(app, /if\(!selectedPackage\|\|paymentInProgress\|\|currentPaymentId\)return/);
  assert.match(app, /if\(currentPaymentId\)\{/);
  assert.match(app, /sessionStorage\.setItem\(PENDING_PAYMENT_STORAGE_KEY/);
  assert.match(app, /function restorePendingPayment\(/);
  assert.match(app, /restorePendingPayment\(\);/);
  assert.match(app, /paymentPollDelay=Math\.min\(20000/);
});


test('creator totals use the actual catalog size instead of a stale hard-coded number', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const catalog = fs.readFileSync(path.join(publicDir, 'assets', 'catalog.js'), 'utf8');

  assert.match(html, /id="profileCreatorCount"/);
  assert.match(app, /profileCreatorCount\.textContent=creators\.length/);
  assert.match(catalog, /const creators=\[/);
});


test('application bundle uses a cache-busting URL that matches the current release', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  assert.match(html, /\/assets\/app\.js\?v=[^"]+/);
});

test('updated browser assets use the current release cache key while unchanged catalog keeps its version', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const release = '20261219-wave-loader-1';
  assert.ok(html.includes('/assets/app.css?v=' + release));
  assert.ok(html.includes('/assets/app.js?v=' + release));
  assert.ok(html.includes('/assets/catalog.js?v=20261218-drive-direct-1'));
});

test('wave loaders are present at page entry and inside the creator video player', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(publicDir, 'assets', 'app.css'), 'utf8');
  const player = fs.readFileSync(path.join(publicDir, 'assets', 'player.js'), 'utf8');
  assert.ok(html.indexOf('<!-- VelvetPlay entrance loader -->') > html.indexOf('<body>'));
  assert.match(html, /Date\.now\(\) - startedAt < 4000/);
  assert.match(css, /#loader \.pill/);
  assert.match(css, /\.vp-busy \.vp-wave-loader/);
  assert.match(player, /vp-wave-loader/);
});

test('browser Back restores payment steps while the free preview is enabled', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');

  assert.match(html, /backToPayScreen\('checkoutScreen'\)/);
  assert.match(html, /backToPayScreen\('paymentScreen'\)/);
  const promoInit = app.slice(app.indexOf('function initializePromoVideo()'), app.indexOf('function closePromoVideo()'));
  assert.match(promoInit, /localStorage\.getItem\(PROMO_WATCHED_KEY\)/);
  assert.match(promoInit, /pushVelvetRoute\("videos","promo"\)/);
  assert.match(promoInit, /loadPromoVideo\(\)/);
  assert.match(app, /velvetRoute\.overlay==="promo"\)\{history\.back\(\);return;/);
  assert.match(app, /closeCall\(true\);\s*addActivity\("Declined call/);
});

test('changing pages stop promotional media through the safe player cleanup helper', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const navigation = app.slice(app.indexOf('function showPage(page)'), app.indexOf('function showCallsPage'));
  const cleanup = app.slice(app.indexOf('function stopPromoVideo()'), app.indexOf('function initializePromoVideo()'));
  assert.match(navigation, /stopPromoVideo\(\)/);
  assert.match(cleanup, /frame\.removeAttribute\("src"\)/);
  assert.doesNotMatch(navigation, /\.pause\(\)/);
});


test('browser scripts parse together without duplicate top-level lexical declarations', () => {
  const assetsDir = path.join(publicDir, 'assets');
  const combined = ['catalog.js', 'player.js', 'app.js']
    .map(file => fs.readFileSync(path.join(assetsDir, file), 'utf8'))
    .join('\n;\n');

  assert.doesNotThrow(
    () => new vm.Script(combined),
    'All deferred classic scripts share one global lexical scope and must not redeclare top-level const/let names'
  );
});


test('all answered calls, including automatic calls, show insufficient minutes before any video starts', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const handler = app.slice(app.indexOf('function finishCall(action)'), app.indexOf('async function openCreatorVideo'));
  assert.match(handler, /if\(action==="answered"\)[\s\S]*?if\(availableViewingSeconds\(\)<=0\)[\s\S]*?insufficientMinutesPanel/);
  assert.match(handler, /insufficientMinutesText/);
  assert.ok(handler.indexOf('availableViewingSeconds()<=0') < handler.indexOf('openCreatorVideo()'));
  assert.match(html, /id="insufficientMinutesPanel"[\s\S]*?Buy Minutes/);
  assert.doesNotMatch(handler, /automaticCallCurrent\)\{automaticCallCurrent=false;automaticCallAccepted=true/);
});

test('page navigation never calls pause() on the promotional iframe', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const handler = app.slice(app.indexOf('function showPage(page)'), app.indexOf('function showCallsPage'));
  assert.match(handler, /stopPromoVideo\(\)/);
  assert.doesNotMatch(handler, /promoVideo\.pause\(\)/);
});

test('free promotional video plays once before the automatic call simulator is enabled', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const handler = app.slice(app.indexOf('function initializePromoVideo()'), app.indexOf('function closePromoVideo()'));
  assert.match(handler, /localStorage\.getItem\(PROMO_WATCHED_KEY\)/);
  assert.match(handler, /automaticCallFlowEnabled=false/);
  assert.match(handler, /loadPromoVideo\(\)/);
  assert.match(handler, /scheduleAutomaticCall\(2000\)/);
});

test('Buy Minutes delegates video cleanup to showPage only once', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const handler = app.slice(app.indexOf('function stopCreatorVideoAndBuy'), app.indexOf('function toggleVideoFullscreen'));
  assert.match(handler, /showPage\("packages"\)/);
  assert.doesNotMatch(handler, /stopCreatorVideo\(/);
});


test('all answered calls show an insufficient-minutes message before the Buy Minutes action', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const handler = app.slice(app.indexOf('function finishCall(action)'), app.indexOf('async function openCreatorVideo'));
  assert.match(handler, /availableViewingSeconds\(\)<=0[\s\S]*?insufficientMinutesPanel/);
  assert.match(handler, /insufficientMinutesText/);
  const noMinutesBranch = handler.slice(handler.indexOf('if(availableViewingSeconds()<=0)'), handler.indexOf('/* Handle automatic and manually opened calls through the same balance check. */'));
  assert.doesNotMatch(noMinutesBranch, /showPage\("packages"\)/);
  assert.match(handler, /openCreatorVideo\(\)/);
});

test('insufficient-minutes Buy Minutes button and header Get minutes both open Packages', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  assert.match(html, /id="headerGetMinutes"[\s\S]*?onclick="openPackages\(\)"/);
  assert.match(html, /class="insufficient-buy"[\s\S]*?onclick="openPackages\(\)"/);
  assert.match(app, /function openPackages\(\)[\s\S]*?showPage\("packages"\)/);
  assert.match(app, /window\.openPackages=openPackages/);
});

test('declining any call returns to creator profiles and restarts the 15-second simulator', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const handler = app.slice(app.indexOf('function finishCall(action)'), app.indexOf('async function openCreatorVideo'));
  const navigation = app.slice(app.indexOf('function showPage(page)'), app.indexOf('function openPackages()'));
  assert.match(handler, /Every declined call returns to creator profiles[\s\S]*?showPage\("videos"\)/);
  assert.doesNotMatch(handler, /showPage\("packages"\)/);
  assert.match(navigation, /page==="videos"&&automaticCallFlowEnabled&&!automaticCallCurrent\)scheduleAutomaticCall\(AUTO_CALL_REPEAT_DELAY_MS\)/);
  assert.match(app, /const AUTO_CALL_REPEAT_DELAY_MS=15000/);
});

test('video usage idempotency fallback always generates a valid UUID', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const handler = app.slice(
    app.indexOf('function makeIdempotencyKey()'),
    app.indexOf('function availableViewingSeconds()')
  );
  assert.match(handler, /return hex\.slice\(0,8\).*hex\.slice\(20\)/);
  assert.match(handler, /bytes\[6\].*64/);
  assert.match(handler, /bytes\[8\].*128/);
  assert.doesNotMatch(handler, /return "vp-"/);
});

test('video Buy Minutes appears only when the wallet is empty and the insufficient-minutes message is active', () => {
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(publicDir, 'assets', 'app.css'), 'utf8');

  assert.match(html, /class="video-buy-bottom"[^>]*hidden/);
  assert.ok(css.includes('.video-buy-bottom[hidden]{display:none!important}'));

  const visibility = app.slice(
    app.indexOf('function updateVideoMinutes()'),
    app.indexOf('function stopCreatorVideoAndBuy()')
  );
  assert.match(visibility, /remainingSeconds>0&&status\.classList\.contains\("insufficient"\)/);
  assert.match(visibility, /remainingSeconds<=0&&status\.classList\.contains\("insufficient"\)/);
  assert.match(visibility, /function showVideoInsufficientMinutes\(/);

  const timeUpdate = app.slice(
    app.indexOf('function handleCreatorTimeUpdate()'),
    app.indexOf('function handleCreatorPlay()')
  );
  assert.match(timeUpdate, /showVideoInsufficientMinutes\(/);
});

 
test('Google Drive playback uses a lightweight redirect with the original proxy retained as fallback', () => {
  const app = fs.readFileSync(path.join(publicDir, 'assets', 'app.js'), 'utf8');
  const redirect = fs.readFileSync(path.join(__dirname, '..', 'api', 'video', 'redirect.js'), 'utf8');
  const proxy = fs.readFileSync(path.join(__dirname, '..', 'api', 'video', 'stream.js'), 'utf8');

  assert.match(app, /return drive\?"\/api\/video\/redirect\?"\+drive\.query:value/);
  assert.match(app, /function creatorProxyFallbackUrl/);
  assert.match(app, /video\.dataset\.driveFallbackUrl=creatorProxyFallbackUrl\(selectedVideoUrl\)/);
  assert.match(app, /video\.dataset\.driveFallbackAttempted!=="true"/);
  assert.match(app, /video\.src=fallbackUrl/);
  assert.match(redirect, /res\.statusCode\s*=\s*307/);
  assert.match(redirect, /getAllowedIds\(\)\.has\(id\)/);
  assert.match(proxy, /sourceStream\.pipe\(limiter\)\.pipe\(res\)/);
});


test('local Node server routes the Google Drive redirect endpoint', async () => {
  const { routeRequest } = require('../server');
  const { EventEmitter } = require('node:events');
  const req = new EventEmitter();
  req.url = '/api/video/redirect?id=1kHj7Na9WSCfoUVsGTsY5dTx7eCEHsCDc';
  req.method = 'GET';
  req.headers = {};
  const res = new EventEmitter();
  res.headers = {};
  res.statusCode = 200;
  res.writableEnded = false;
  res.setHeader = (name, value) => { res.headers[name.toLowerCase()] = value; };
  res.end = () => { res.writableEnded = true; };

  await routeRequest(req, res);

  assert.equal(res.statusCode, 307);
  assert.equal(new URL(res.headers.location).hostname, 'drive.usercontent.google.com');
  assert.equal(res.writableEnded, true);
});
