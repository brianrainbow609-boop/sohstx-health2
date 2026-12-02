(() => {
  'use strict';
  const currentScript = document.currentScript;
  const config = { token: currentScript?.dataset.posthogToken || '', host: currentScript?.dataset.posthogHost || '' };
  const consentKey = 'sohstx-analytics-consent-v1';
  const pagePath = () => location.pathname || '/';
  const pendingEvents = [];
  let memoryConsent = null, initialized = false, sdkLoading = false, sdkLoaded = false;

  function readConsent() {
    try { return localStorage.getItem(consentKey) || memoryConsent; } catch { return memoryConsent; }
  }
  function writeConsent(value) {
    memoryConsent = value;
    try { localStorage.setItem(consentKey, value); } catch {}
  }
  function capture(event, properties = {}, options = {}) {
    if (readConsent() !== 'accepted') return;
    if (!initialized || !window.posthog || typeof window.posthog.capture !== 'function') {
      pendingEvents.push({ event, properties, options });
      return;
    }
    try { window.posthog.capture(event, properties, options); } catch {}
  }
  function capturePageView() {
    capture('$pageview', { $current_url: location.origin + pagePath(), $pathname: pagePath(), product_area: 'public_site' });
  }
  function flushPending() {
    const events = pendingEvents.splice(0);
    for (const item of events) capture(item.event, item.properties, item.options);
  }
  const gameSlugs = new Set(["tloves-city-builder","tempest-delver","tempest-chess","island","robert","pinball","tireshop","night-shift","tire-shots-rival","hectors-pool-hall"]);
  function gameSlug(path) {
    const parts = String(path || '').split('/').filter(Boolean);
    const first = (parts[0] || '').toLowerCase() === 'games' ? (parts[1] || '') : (parts[0] || '');
    return gameSlugs.has(first.toLowerCase()) ? first.toLowerCase() : null;
  }
  function captureNavigationEntry() {
    if (!document.referrer) return;
    try {
      const source = new URL(document.referrer);
      if (source.origin !== location.origin) return;
      const from = source.pathname.toLowerCase();
      const current = pagePath().toLowerCase().replace(/\/$/, '');
      const slug = gameSlug(current);
      if (!slug) return;
      if (/\/install(?:\.html)?$/.test(current)) {
        capture('sohstx_game_install_open', { game_slug: slug, entry_source: (from === '/games' || from === '/games/') ? 'game_hub' : 'internal' });
      } else if ((from === '/games/' || from === '/games') && current !== '/games/' && current !== '/games') {
        capture('sohstx_game_open', { game_slug: slug });
      }
    } catch {}
  }
  function installSdk() {
    if (!config.token || !config.host || sdkLoading) return;
    if (sdkLoaded && window.posthog) {
      try { window.posthog.opt_in_capturing(); initialized = true; capturePageView(); flushPending(); } catch {}
      return;
    }
    if (!window.posthog || !window.posthog.__SV) {
      (function (t, e) {
        var o, n, p, r;
        e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) {
          function g(t, e) { var o = e.split('.'); 2 == o.length && (t = t[o[0]], e = o[1]), t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))) }; }
          (p = t.createElement('script')).type = 'text/javascript';
          p.crossOrigin = 'anonymous'; p.async = true;
          p.src = s.api_host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js';
          p.onerror = () => { sdkLoading = false; sdkLoaded = false; window.posthog = undefined; };
          (r = t.getElementsByTagName('script')[0]).parentNode.insertBefore(p, r);
          var u = e;
          void 0 !== a ? u = e[a] = [] : a = 'posthog';
          u.people = u.people || [];
          u.toString = function (t) { var e = 'posthog'; return 'posthog' !== a && (e += '.' + a), t || (e += ' (stub)'), e; };
          u.people.toString = function () { return u.toString(1) + '.people (stub)'; };
          o = 'init capture identify alias people.set people.set_once people.unset people.increment people.append people.remove people.clear_charges people.track_charge groups reset group identifyAccount setPersonPropertiesForFlags resetPersonPropertiesForFlags setPersonProperties setGroupProperties get_distinct_id getGroups get_session_id get_session_replay_url'.split(' ');
          for (n = 0; n < o.length; n++) g(u, o[n]);
          e._i.push([i, s, a]);
        }, e.__SV = 1);
      })(document, window.posthog || []);
    }
    sdkLoading = true;
    window.posthog.init(config.token, {
      api_host: config.host,
      defaults: '2026-08-30',
      autocapture: false,
      disable_surveys: true,
      advanced_disable_feature_flags: true,
      advanced_disable_feature_flags_on_first_load: true,
      capture_pageleave: false,
      capture_pageview: false,
      disable_session_recording: true,
      person_profiles: 'identified_only',
      persistence: 'localStorage',
      cross_subdomain_cookie: false,
      mask_all_text: true,
      mask_all_element_attributes: true,
      disable_capture_url_hashes: true,
      save_referrer: false,
      save_campaign_params: false,
      loaded: (posthog) => {
        sdkLoading = false; sdkLoaded = true;
        if (readConsent() === 'accepted') { initialized = true; capturePageView(); flushPending(); }
        else { pendingEvents.length = 0; try { posthog.opt_out_capturing(); } catch {} }
      },      before_send: (event) => {
        if (readConsent() !== 'accepted' || !event || !event.properties) return null;
        const allowedEvents = new Set(['$pageview','sohstx_game_open','sohstx_game_install_open','sohstx_game_mode_selected','sohstx_game_started','sohstx_frontend_error','sohstx_unhandled_rejection']);
        if (!allowedEvents.has(event.event)) return null;
        const allowed = ['token','$lib','$lib_version','$insert_id','$time','distinct_id','$device_id','$session_id','$window_id','$current_url','$pathname','product_area','game_slug','entry_source','game_mode','start_type','action_id','page_path','error_type','source_path','line'];
        const clean = {};
        for (const key of allowed) {
          const value = event.properties[key];
          if (typeof value === 'string' || typeof value === 'number') clean[key] = value;
        }
        clean.$current_url = location.origin + pagePath();
        clean.$pathname = pagePath();
        clean.$geoip_disable = true;
        event.properties = clean; delete event.$set; delete event.$set_once; return event;
      },
      respect_dnt: true,
      opt_out_useragent_filter: location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    });
  }
  function showPrivacyButton() {
    if (document.getElementById('sohstx-analytics-privacy')) return;
    const controls = document.querySelector('[data-analytics-controls]');
    const button = document.createElement('button');
    button.id = 'sohstx-analytics-privacy'; button.type = 'button'; button.textContent = 'Privacy choices';
    Object.assign(button.style, { position: 'fixed', right: '12px', bottom: '12px', zIndex: '2147483000', padding: '8px 11px', border: '1px solid #47778a', borderRadius: '999px', background: '#081923', color: '#eaf6fa', font: '600 12px system-ui', cursor: 'pointer', opacity: '.88' });
    if (controls) Object.assign(button.style, { position: 'static', marginBottom: '8px' });
    button.addEventListener('click', showConsent);
    (controls || document.body).append(button);
  }
  function showConsent() {
    document.getElementById('sohstx-analytics-consent')?.remove();
    const controls = document.querySelector('[data-analytics-controls]');
    const panel = document.createElement('section');
    panel.id = 'sohstx-analytics-consent'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Optional analytics choices');
    Object.assign(panel.style, { position: 'fixed', left: '12px', right: '12px', bottom: '58px', zIndex: '2147483001', maxWidth: '620px', margin: '0 auto', padding: '16px', border: '1px solid #397b8e', borderRadius: '12px', background: '#07131d', color: '#edf7fa', boxShadow: '0 8px 32px #000b', font: '14px/1.5 system-ui' });
    if (controls) Object.assign(panel.style, { position: 'static', marginBottom: '12px' });
    const title = document.createElement('strong'); title.textContent = 'Help improve SohStx public pages and games?';
    const text = document.createElement('p');
    text.textContent = 'Optional analytics record page visits, game opens, install-page visits and basic technical error types. No health pages, health records, form contents, names, emails or account identifiers are collected. PostHog assigns a pseudonymous analytics ID after consent. Nothing is sent unless you accept.';
    const actions = document.createElement('div');
    Object.assign(actions.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' });
    const makeButton = (label, value) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      Object.assign(b.style, { minHeight: '40px', padding: '8px 14px', border: '1px solid #397b8e', borderRadius: '8px', background: value === 'accepted' ? '#12465a' : '#101f2a', color: '#fff', font: '700 13px system-ui', cursor: 'pointer' });
      b.addEventListener('click', () => {
        writeConsent(value); panel.remove();
        if (value === 'accepted') { installSdk(); captureNavigationEntry(); }
        else {
          pendingEvents.length = 0;
          if (window.posthog) { try { window.posthog.opt_out_capturing(); window.posthog.reset(); } catch {} }
          initialized = false;
        }
      });
      return b;
    };
    actions.append(makeButton('Accept analytics', 'accepted'), makeButton('Decline', 'declined'));
    panel.append(title, text, actions);
    (controls || document.body).append(panel);
  }
  function onInteraction(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('#sohstx-analytics-consent, #sohstx-analytics-privacy')) return;
    const slug = gameSlug(pagePath());
    if (!slug) return;
    const mode = target.closest('button[data-mode]');
    if (mode) {
      capture('sohstx_game_mode_selected', { game_slug: slug, game_mode: String(mode.dataset.mode || '').slice(0, 32) });
      capture('sohstx_game_started', { game_slug: slug, start_type: 'mode_selected' });
    }
    const start = target.closest('button#start, button#launch, button#start-game, button#pause[data-running="false"], button[data-analytics-event="game_start"]');
    if (start) capture('sohstx_game_started', { game_slug: slug, action_id: String(start.id || 'start').slice(0, 32) });
  }
  function safeErrorType(value) {
    const name = typeof value === 'string' ? value : value?.name;
    return typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,40}$/.test(name) ? name : 'UnknownError';
  }
  function installErrorTracking() {
    window.addEventListener('error', event => {
      const source = event.filename || ''; let sourcePath = '';
      try { const parsed = new URL(source, location.href); if (parsed.origin === location.origin) sourcePath = parsed.pathname; } catch {}
      capture('sohstx_frontend_error', { page_path: pagePath(), error_type: safeErrorType(event.error), source_path: sourcePath, line: Number.isInteger(event.lineno) ? event.lineno : undefined });
    });
    window.addEventListener('unhandledrejection', event => {
      capture('sohstx_unhandled_rejection', { page_path: pagePath(), error_type: safeErrorType(event.reason) });
    });
  }
  function boot() {
    showPrivacyButton(); document.addEventListener('click', onInteraction, true); installErrorTracking();
    const consent = readConsent();
    if (consent === 'accepted') { installSdk(); captureNavigationEntry(); }
    else if (consent !== 'declined') showConsent();
  }
  if (!config.token || !config.host) {
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      throw new Error(!config.token
        ? 'POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured'
        : 'POSTHOG_API_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_API_HOST is configured');
    }
    return;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
