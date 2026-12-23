#!/usr/bin/env node
/**
 * Zë Fashion — Automated Launch QA & Smoke Verification Suite
 * Runs offline checks (syntax, module exports, privacy/security invariants,
 * storefront HTML/asset integrity, HTTP 200 static server) and optional --live
 * backend API assertions against a deployed or local Express + PostgreSQL server.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn, execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const BACKEND_DIR = __dirname;
const FRONTEND_DIR = path.join(ROOT_DIR, 'ze-fashion-brand');

const args = process.argv.slice(2);
const runLive = args.includes('--live') || Boolean(process.env.QA_API_BASE);
const urlArg = args.find((a) => a.startsWith('--url='));
const LIVE_BASE = (urlArg ? urlArg.slice(6) : (process.env.QA_API_BASE || 'http://127.0.0.1:4000')).replace(/\/+$/, '');

let failures = 0;
function fail(msg) {
  console.error(`  [FAIL] ${msg}`);
  failures++;
}
function pass(msg) {
  console.log(`  [PASS] ${msg}`);
}

// ---------------------------------------------------------------------
// Check 1: JS Syntax Check across all 22 active backend & frontend JS files
// ---------------------------------------------------------------------
console.log('\n=== CHECK 1: JS SYNTAX VALIDATION ===');
const jsFiles = [
  'backend/server.js',
  'backend/migrate.js',
  'backend/utils/rbac.js',
  'backend/utils/zePlatformSchema.js',
  'backend/utils/email.js',
  'backend/routes/admin.js',
  'backend/routes/analytics.js',
  'backend/routes/auth.js',
  'backend/routes/campaigns.js',
  'backend/routes/cart.js',
  'backend/routes/cms.js',
  'backend/routes/consultations.js',
  'backend/routes/curations.js',
  'backend/routes/media.js',
  'backend/routes/orders.js',
  'backend/routes/palettes.js',
  'backend/routes/payment.js',
  'backend/routes/products.js',
  'backend/routes/profile.js',
  'backend/routes/styleAssistant.js',
  'backend/routes/waitlist.js',
  'ze-fashion-brand/script.js',
  'ze-fashion-brand/admin.js',
  'ze-fashion-brand/admin-phase1.js',
  'ze-fashion-brand/admin-phase2.js',
  'ze-fashion-brand/admin-phase3.js',
  'ze-fashion-brand/admin-phase4.js'
];

for (const rel of jsFiles) {
  const full = path.join(ROOT_DIR, rel);
  if (!fs.existsSync(full)) {
    fail(`Missing file: ${rel}`);
    continue;
  }
  try {
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  } catch (err) {
    fail(`Syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
  }
}
if (failures === 0) pass(`Verified syntax across ${jsFiles.length} JS files.`);

// ---------------------------------------------------------------------
// Check 2: Backend Module Dry-Load & Required Exports
// ---------------------------------------------------------------------
console.log('\n=== CHECK 2: BACKEND MODULE DRY-LOAD & EXPORTS ===');
const modulesToLoad = [
  './utils/rbac.js',
  './utils/zePlatformSchema.js',
  './utils/email.js',
  './utils/siteMedia.js',
  './routes/palettes.js',
  './routes/curations.js',
  './routes/cms.js',
  './routes/products.js',
  './routes/consultations.js',
  './routes/profile.js',
  './routes/orders.js',
  './routes/payment.js',
  './routes/campaigns.js',
  './routes/analytics.js',
  './routes/styleAssistant.js',
  './routes/admin.js'
];
for (const mod of modulesToLoad) {
  try {
    require(path.join(BACKEND_DIR, mod));
  } catch (err) {
    fail(`Module load error in ${mod}: ${err.message}`);
  }
}

try {
  const emailMod = require(path.join(BACKEND_DIR, './utils/email.js'));
  for (const fn of ['sendOrderConfirmationEmail', 'sendOrderStatusEmail', 'sendComplaintResolutionEmail', 'sendGiftNotification', 'sendSpaEntitlementEmail']) {
    if (typeof emailMod[fn] !== 'function') fail(`email.js missing export: ${fn}`);
  }
  const rbacMod = require(path.join(BACKEND_DIR, './utils/rbac.js'));
  for (const fn of ['requireStaff', 'requireRole', 'logAudit']) {
    if (typeof rbacMod[fn] !== 'function') fail(`rbac.js missing export: ${fn}`);
  }
  if (failures === 0) pass(`Loaded all ${modulesToLoad.length} backend modules & verified exports.`);
} catch (err) {
  fail(`Export verification failed: ${err.message}`);
}

// ---------------------------------------------------------------------
// Check 3: Security, Privacy & Launch Invariants
// ---------------------------------------------------------------------
console.log('\n=== CHECK 3: SECURITY, PRIVACY & LAUNCH INVARIANTS ===');
const serverSrc = fs.readFileSync(path.join(BACKEND_DIR, 'server.js'), 'utf8');
if (serverSrc.includes("require('./routes/wishlist')")) {
  fail("backend/server.js still mounts './routes/wishlist'");
}
if (!serverSrc.includes("410") || !serverSrc.includes("Wishlist is disabled for launch")) {
  fail('backend/server.js does not return 410 for /api/wishlist');
}

const ordersSrc = fs.readFileSync(path.join(BACKEND_DIR, 'routes/orders.js'), 'utf8');
const ordersCodeOnly = ordersSrc
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|\s)\/\/.*$/gm, '');
if (/picker_name|checker_name|packer_name|packing_media|checklist/.test(ordersCodeOnly)) {
  fail('backend/routes/orders.js references admin-only packing fields');
}

const paymentSrc = fs.readFileSync(path.join(BACKEND_DIR, 'routes/payment.js'), 'utf8');
if (!paymentSrc.includes('timingSafeEqual') || !paymentSrc.includes('x-paystack-signature')) {
  fail('backend/routes/payment.js missing timingSafeEqual / x-paystack-signature webhook validation');
}

const excludedHtml = new Set(['waitlist.html', 'admin_broken.html', 'collections_backup.html']);
const htmlFiles = fs.readdirSync(FRONTEND_DIR).filter((f) => f.endsWith('.html') && !excludedHtml.has(f));

const legacyPatterns = [
  { name: 'Style Guide', re: /Style\s+Guide/i },
  { name: 'Made to order', re: /Made\s+to\s+order/i },
  { name: 'Maison', re: /\bMaison\b/i },
  { name: 'Zë Luxury Fashion', re: /Zë Luxury Fashion/i },
  { name: 'connoisseur', re: /\bconnoisseur\b/i },
  { name: 'Founded 2020', re: /\b2020\b/ }
];

for (const file of htmlFiles) {
  const content = fs.readFileSync(path.join(FRONTEND_DIR, file), 'utf8');

  if (file !== 'admin.html' && /wishlist/i.test(content)) {
    fail(`${file}: contains 'wishlist' reference (forbidden at launch)`);
  }
  if (file === 'index.html' && !content.includes('homeCampaignBanner')) {
    fail('index.html: missing homeCampaignBanner');
  }
  if (file === 'product.html' && (!content.includes('Piece Notes') || !content.includes('Use my measurements'))) {
    fail("product.html: missing 'Piece Notes' or 'Use my measurements'");
  }
  if (file === 'account.html') {
    for (const m of ['Body Measurements', 'Curated Selections', 'Report an Issue', 'track-order.html']) {
      if (!content.includes(m)) fail(`account.html: missing '${m}'`);
    }
  }
  if (file === 'checkout.html' && (!content.includes('Guest Checkout') || !content.includes('Surprise Gift'))) {
    fail("checkout.html: missing 'Guest Checkout' or 'Surprise Gift'");
  }
  if (file === 'track-order.html') {
    if (!content.includes('Report an Issue') || !content.includes('Zë Credit')) {
      fail("track-order.html: missing 'Report an Issue' or 'Zë Credit'");
    }
    if (/picker_name|checker_name|packer_name|packing_media/.test(content)) {
      fail('track-order.html: leaks admin-only packing identifiers');
    }
  }
  if (file === 'campaign.html') {
    for (const m of ['campTitle', 'campPalettesGrid', 'campProductsGrid', 'campDiscountCallout']) {
      if (!content.includes(m)) fail(`campaign.html: missing '${m}'`);
    }
  }
  if (file === 'style-assistant.html') {
    for (const m of ['assistantMessages', 'assistantForm']) {
      if (!content.includes(m)) fail(`style-assistant.html: missing '${m}'`);
    }
  }
  if (file === 'preorder.html') {
    for (const m of ['preorderGrid', 'preorderCountLabel']) {
      if (!content.includes(m)) fail(`preorder.html: missing '${m}'`);
    }
  }
  if (file === 'admin.html') {
    for (const m of [
      'fulfilmentModal', 'riderModal', 'complaintReviewModal', 'admin-phase3.js',
      'campaignsSection', 'analyticsSection', 'financeSection', 'campaignModal', 'expenditureModal', 'admin-phase4.js'
    ]) {
      if (!content.includes(m)) fail(`admin.html: missing '${m}'`);
    }
  }

  if (file !== 'admin.html') {
    for (const pat of legacyPatterns) {
      if (pat.re.test(content)) fail(`${file}: contains legacy copy '${pat.name}'`);
    }
  }

  const refRe = /(?:src|href)="([^"?#]+)(?:\?[^"#]*)?(?:#[^"]*)?"/g;
  let match;
  while ((match = refRe.exec(content)) !== null) {
    const target = match[1].trim();
    if (!target || target.includes('${') || target.startsWith('http') || target.startsWith('mailto:') || target.startsWith('tel:') || target.startsWith('#')) continue;
    const cleanTarget = target.replace(/^\/+/, '');
    if (!fs.existsSync(path.join(FRONTEND_DIR, cleanTarget))) {
      fail(`${file}: broken local asset/page link '${target}'`);
    }
  }
}
if (failures === 0) pass(`Passed security, privacy, terminology & asset invariants across ${htmlFiles.length} HTML pages.`);

// ---------------------------------------------------------------------
// Helper: HTTP/HTTPS request promise
// ---------------------------------------------------------------------
function requestUrl(fullUrl, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(fullUrl);
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(
      u,
      {
        method: options.method || 'GET',
        headers: options.headers || {}
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ statusCode: res.statusCode, body }));
      }
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function runHttpAndLiveChecks() {
  // -------------------------------------------------------------------
  // Check 4: Storefront Static Server HTTP 200 Check
  // -------------------------------------------------------------------
  console.log('\n=== CHECK 4: STOREFRONT STATIC SERVER HTTP 200 CHECK ===');
  const testPort = 4105;
  const srv = spawn(process.execPath, ['server.js'], {
    cwd: FRONTEND_DIR,
    env: { ...process.env, PORT: String(testPort) },
    stdio: 'ignore'
  });

  try {
    let bound = false;
    for (let i = 0; i < 25; i++) {
      try {
        const r = await requestUrl(`http://127.0.0.1:${testPort}/`);
        if (r.statusCode === 200) { bound = true; break; }
      } catch (_) {
        await new Promise((res) => setTimeout(res, 200));
      }
    }
    if (!bound) {
      fail('Storefront static server did not bind within timeout');
    } else {
      const staticRoutes = [
        '/', '/palettes.html', '/curations.html', '/campaign.html', '/creative-studio.html',
        '/consultations.html', '/collections.html', '/preorder.html', '/product.html', '/about.html',
        '/account.html', '/signin.html', '/style-assistant.html', '/contact.html', '/cart.html', '/checkout.html',
        '/track-order.html', '/admin.html', '/style.css', '/script.js',
        '/admin.js', '/admin-phase1.js', '/admin-phase2.js', '/admin-phase3.js', '/admin-phase4.js'
      ];
      let okCount = 0;
      for (const route of staticRoutes) {
        const r = await requestUrl(`http://127.0.0.1:${testPort}${route}`);
        if (r.statusCode !== 200) fail(`Static GET ${route} returned ${r.statusCode}`);
        else okCount++;
      }
      if (okCount === staticRoutes.length) {
        pass(`All ${staticRoutes.length} storefront routes & scripts returned HTTP 200.`);
      }
    }
  } finally {
    srv.kill();
  }

  // -------------------------------------------------------------------
  // Check 5: Optional Live API Verification (--live or QA_API_BASE)
  // -------------------------------------------------------------------
  console.log('\n=== CHECK 5: LIVE BACKEND API CHECKS ===');
  if (!runLive) {
    console.log('  [SKIPPED] Live API checks (run with: node backend/qa-smoke.js --live --url=https://your-backend-url)');
  } else {
    console.log(`  Targeting live backend: ${LIVE_BASE}`);
    const publicGets = [
      ['/api/health', 200],
      ['/api/palettes', 200],
      ['/api/curations', 200],
      ['/api/campaigns/active', 200],
      ['/api/orders/shipping-rates', 200],
      ['/api/style-assistant/context', 200],
      ['/api/wishlist', 410],
      ['/api/admin/orders', 401],
      ['/api/admin/finance/summary', 401],
      ['/api/admin/riders', 401]
    ];
    for (const [ep, expectedCode] of publicGets) {
      try {
        const res = await requestUrl(`${LIVE_BASE}${ep}`);
        if (res.statusCode !== expectedCode) {
          fail(`GET ${ep} -> HTTP ${res.statusCode} (expected ${expectedCode})`);
        } else {
          pass(`GET ${ep} -> HTTP ${res.statusCode}`);
        }
      } catch (err) {
        fail(`GET ${ep} error: ${err.message}`);
      }
    }

    try {
      const hookRes = await requestUrl(`${LIVE_BASE}/api/payment/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-paystack-signature': 'invalid_test_signature'
        },
        body: JSON.stringify({ event: 'charge.success', data: { reference: 'FAKE_REF' } })
      });
      if (hookRes.statusCode !== 401) {
        fail(`POST /api/payment/webhook (bad sig) -> HTTP ${hookRes.statusCode} (expected 401)`);
      } else {
        pass('POST /api/payment/webhook rejects invalid signature with HTTP 401.');
      }
    } catch (err) {
      fail(`POST /api/payment/webhook error: ${err.message}`);
    }
  }

  console.log(`\nQA SUMMARY: ${failures === 0 ? 'ALL EXECUTED CHECKS PASSED' : `${failures} FAILURE(S)`}\n`);
  process.exit(failures > 0 ? 1 : 0);
}

runHttpAndLiveChecks().catch((err) => {
  console.error('QA runner crashed:', err);
  process.exit(1);
});
