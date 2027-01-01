(function () {
  var API_ROOT = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:4000'
    : 'https://ze-fashion-backend.onrender.com';
  var DEFAULT_ENABLED = true;
  var STAFF_ROLES = ['super_admin', 'admin', 'operations', 'stylist', 'content', 'finance'];
  var PREVIEW_KEY = 'ze_launch_preview';
  var OPEN_CACHE_KEY = 'ze_launch_gate_open';
  var OPEN_CACHE_TTL_MS = 60000;
  var EXEMPT_PAGES = {
    'coming-soon.html': true,
    'admin.html': true,
    'signin.html': true,
    'privacy.html': true
  };

  function currentFilename() {
    var parts = (window.location.pathname || '/').split('/');
    var last = parts[parts.length - 1] || 'index.html';
    return last.toLowerCase();
  }

  function safeJsonParse(raw) {
    try { return JSON.parse(raw); } catch (_) { return null; }
  }

  function hasStaffSession() {
    try {
      var token = sessionStorage.getItem('ze_token');
      var user = safeJsonParse(sessionStorage.getItem('ze_user') || '');
      if (!token || !user || !user.role) return false;
      return STAFF_ROLES.indexOf(String(user.role).toLowerCase()) !== -1;
    } catch (_) {
      return false;
    }
  }

  function getStoredPreview() {
    try {
      var parsed = safeJsonParse(localStorage.getItem(PREVIEW_KEY) || '');
      if (parsed && typeof parsed === 'object' && parsed.mode) return parsed;
    } catch (_) {}
    return null;
  }

  function getOpenCache() {
    try {
      var parsed = safeJsonParse(sessionStorage.getItem(OPEN_CACHE_KEY) || '');
      if (parsed && parsed.open === true && (Date.now() - Number(parsed.ts || 0)) < OPEN_CACHE_TTL_MS) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function isLaunchOpen(data) {
    if (!data || typeof data !== 'object') return false;
    if (data.enabled === false) return true;
    if (data.auto_open_on_zero && data.launch_at) {
      var ts = Date.parse(data.launch_at);
      if (!isNaN(ts) && Date.now() >= ts) return true;
    }
    return false;
  }

  function redirectToComingSoon(extraQuery) {
    try { document.documentElement.style.visibility = 'hidden'; } catch (_) {}
    var from = (window.location.pathname.split('/').pop() || 'index.html') + (window.location.search || '');
    var qs = extraQuery ? extraQuery : ('from=' + encodeURIComponent(from));
    window.location.replace('coming-soon.html?' + qs);
  }

  window.zeLockPreview = function () {
    try { localStorage.removeItem(PREVIEW_KEY); } catch (_) {}
    try { sessionStorage.removeItem(OPEN_CACHE_KEY); } catch (_) {}
    window.location.href = 'coming-soon.html';
  };

  function mountPreviewBar() {
    if (document.getElementById('zePreviewModeBar')) return;
    var bar = document.createElement('div');
    bar.id = 'zePreviewModeBar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-label', 'Preview mode active');

    var isMobile = window.innerWidth < 768;
    bar.style.cssText = [
      'position:fixed',
      'left:16px',
      'bottom:' + (isMobile ? '84px' : '18px'),
      'z-index:9990',
      'display:inline-flex',
      'align-items:center',
      'gap:10px',
      'padding:8px 14px',
      'background:rgba(14,7,8,0.92)',
      'border:1px solid rgba(168,94,99,0.55)',
      'backdrop-filter:blur(10px)',
      '-webkit-backdrop-filter:blur(10px)',
      'color:#F7EDE2',
      'font-family:Jost,system-ui,sans-serif',
      'font-size:11px',
      'letter-spacing:0.12em',
      'text-transform:uppercase',
      'box-shadow:0 12px 30px rgba(0,0,0,0.45)',
      'max-width:calc(100vw - 32px)'
    ].join(';');

    bar.innerHTML =
      '<span style="width:7px;height:7px;border-radius:999px;background:#A85E63;display:inline-block;flex-shrink:0;"></span>' +
      '<span style="white-space:nowrap;">Preview Mode' + (isMobile ? '' : ' <span style="opacity:0.55;margin-left:4px;letter-spacing:0.06em;text-transform:none;">· Hidden from public</span>') + '</span>' +
      '<span style="opacity:0.25;">|</span>' +
      '<a href="admin.html" style="color:#F7EDE2;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;">Admin</a>' +
      '<span style="opacity:0.25;">|</span>' +
      '<button type="button" id="zePreviewLockBtn" style="background:none;border:0;color:#D8A3A7;cursor:pointer;font:inherit;letter-spacing:0.12em;text-transform:uppercase;padding:0;white-space:nowrap;">Lock</button>';

    document.body.appendChild(bar);
    var lockBtn = document.getElementById('zePreviewLockBtn');
    if (lockBtn) lockBtn.addEventListener('click', window.zeLockPreview);

    window.addEventListener('resize', function () {
      var el = document.getElementById('zePreviewModeBar');
      if (el) el.style.bottom = window.innerWidth < 768 ? '84px' : '18px';
    });
  }

  function removePreviewBar() {
    var el = document.getElementById('zePreviewModeBar');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function syncLaunchStatus(enteredVia, storedPreview) {
    if (typeof fetch !== 'function') return;
    fetch(API_ROOT + '/api/cms/launch-status', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return;
        if (isLaunchOpen(data)) {
          try {
            sessionStorage.setItem(OPEN_CACHE_KEY, JSON.stringify({ open: true, ts: Date.now() }));
          } catch (_) {}
          removePreviewBar();
          return;
        }
        try { sessionStorage.removeItem(OPEN_CACHE_KEY); } catch (_) {}

        if (enteredVia === 'open_cache') {
          redirectToComingSoon();
          return;
        }
        if (
          enteredVia === 'preview' &&
          storedPreview &&
          storedPreview.mode === 'passcode' &&
          storedPreview.version &&
          data.passcode_version &&
          storedPreview.version !== data.passcode_version &&
          !hasStaffSession()
        ) {
          try { localStorage.removeItem(PREVIEW_KEY); } catch (_) {}
          redirectToComingSoon();
        }
      })
      .catch(function () {});
  }

  // 1. Exempt pages skip the gate completely
  if (EXEMPT_PAGES[currentFilename()]) return;

  var params;
  try {
    params = new URLSearchParams(window.location.search || '');
  } catch (_) {
    params = null;
  }

  // 2. Handle Google OAuth callback query params BEFORE checking lock
  if (params) {
    var oauthToken = params.get('token');
    var oauthUserRaw = params.get('user');
    if (oauthToken && oauthUserRaw) {
      var parsedOauthUser = safeJsonParse(oauthUserRaw);
      if (!parsedOauthUser) {
        try { parsedOauthUser = safeJsonParse(decodeURIComponent(oauthUserRaw)); } catch (_) {}
      }
      if (parsedOauthUser && parsedOauthUser.role && STAFF_ROLES.indexOf(String(parsedOauthUser.role).toLowerCase()) !== -1) {
        try {
          sessionStorage.setItem('ze_token', oauthToken);
          sessionStorage.setItem('ze_user', JSON.stringify(parsedOauthUser));
          localStorage.setItem(PREVIEW_KEY, JSON.stringify({ mode: 'staff', ts: Date.now() }));
        } catch (_) {}
      }
    }
  }

  // 3. Handle ?preview=<CODE> query param
  var previewCode = params ? params.get('preview') : null;
  if (previewCode) {
    try { document.documentElement.style.visibility = 'hidden'; } catch (_) {}
    fetch(API_ROOT + '/api/cms/verify-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: previewCode })
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { ok: res.ok && data && data.ok, data: data || {} };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          window.location.replace('coming-soon.html?preview_error=1');
          return;
        }
        try {
          localStorage.setItem(PREVIEW_KEY, JSON.stringify({
            mode: 'passcode',
            version: result.data.passcode_version || '',
            ts: Date.now()
          }));
        } catch (_) {}
        try {
          params.delete('preview');
          var nextQuery = params.toString();
          var nextUrl = window.location.pathname + (nextQuery ? '?' + nextQuery : '') + (window.location.hash || '');
          window.history.replaceState({}, document.title, nextUrl);
        } catch (_) {}
        try { document.documentElement.style.visibility = ''; } catch (_) {}
        if (document.body) {
          mountPreviewBar();
        } else {
          document.addEventListener('DOMContentLoaded', mountPreviewBar);
        }
        syncLaunchStatus('preview', getStoredPreview());
      })
      .catch(function () {
        window.location.replace('coming-soon.html?preview_error=1');
      });
    return;
  }

  // 4. Immediate bypass checks
  var staffActive = hasStaffSession();
  if (staffActive) {
    try { localStorage.setItem(PREVIEW_KEY, JSON.stringify({ mode: 'staff', ts: Date.now() })); } catch (_) {}
  }

  var storedPreview = getStoredPreview();
  var enteredVia = null;
  if (staffActive || storedPreview) {
    enteredVia = 'preview';
  } else if (getOpenCache()) {
    enteredVia = 'open_cache';
  }

  // 5. Synchronous redirect when locked
  if (!enteredVia && DEFAULT_ENABLED) {
    redirectToComingSoon();
    return;
  }

  // 6. Mount Preview Mode pill (only for staff/passcode bypass) and silently verify live status
  if (enteredVia === 'preview') {
    if (document.body) {
      mountPreviewBar();
    } else {
      document.addEventListener('DOMContentLoaded', mountPreviewBar);
    }
  }
  syncLaunchStatus(enteredVia, storedPreview);
})();
