/* Kin — app shell: router, header, tab bar, theme, install */
(function (global) {
  'use strict';

  const UI = Kin.UI;
  let currentTab = 'home';
  let installEvent = null;

  Kin.canInstall = false;

  const ROUTES = [
    { re: /^\/?$/, view: 'home', tab: 'home' },
    { re: /^\/home\/?$/, view: 'home', tab: 'home' },
    { re: /^\/people\/?$/, view: 'people', tab: 'people' },
    { re: /^\/person\/(.+?)\/?$/, view: 'person', tab: 'people' },
    { re: /^\/tree\/?$/, view: 'tree', tab: 'tree' },
    { re: /^\/dates\/?$/, view: 'dates', tab: 'dates' },
    { re: /^\/moments\/?$/, view: 'moments', tab: 'moments' },
    { re: /^\/moment\/(.+?)\/?$/, view: 'moment', tab: 'moments' },
    { re: /^\/plan\/?$/, view: 'plan', tab: 'moments' },
    { re: /^\/plan\/(.+?)\/?$/, view: 'plan', tab: 'moments' },
    { re: /^\/catchup\/?$/, view: 'catchup', tab: 'home' },
    { re: /^\/settings\/?$/, view: 'settings', tab: 'home' },
    { re: /^\/activities\/?$/, view: 'activities', tab: 'activities' },
    { re: /^\/activity\/(.+?)\/?$/, view: 'activity', tab: 'activities' },
    { re: /^\/add\/?(\?.*)?$/, view: 'addContact', tab: 'people' },
    { re: /^\/join\/?(\?.*)?$/, view: 'join', tab: 'tree' },
    { re: /^\/restore\/?(\?.*)?$/, view: 'restore', tab: 'home' },
    { re: /^\/insights\/?$/, view: 'insights', tab: 'insights' },
    { re: /^\/households\/?$/, view: 'households', tab: 'households' },
    { re: /^\/household\/(.+?)\/?$/, view: 'household', tab: 'households' },
    { re: /^\/thanks\/?$/, view: 'thanks', tab: 'thanks' },
    { re: /^\/donations\/?$/, view: 'donations', tab: 'donations' },
    { re: /^\/record\/?$/, view: 'record', tab: 'record' }
  ];

  /* ---------------------------------------------------------------- header */

  Kin.setHeader = function (opts) {
    opts = opts || {};
    const bar = document.getElementById('topbar');
    const actions = opts.actions || [];
    bar.innerHTML = `
      <div class="topbar-inner">
        ${opts.back ? `<button class="icon-btn" type="button" data-nav-back aria-label="Back">${UI.icon('arrowLeft', 22)}</button>` : ''}
        <div class="topbar-titles">
          <h1>${UI.esc(opts.title || '')}</h1>
          ${opts.subtitle ? `<p>${UI.esc(opts.subtitle)}</p>` : ''}
        </div>
        <div class="topbar-actions">
          ${actions.map((a, i) => `<button class="icon-btn" type="button" data-header-act="${i}" aria-label="${UI.esc(a.label || 'Action')}">${UI.icon(a.icon, 22)}</button>`).join('')}
        </div>
      </div>`;
    bar.classList.toggle('has-back', !!opts.back);

    const back = bar.querySelector('[data-nav-back]');
    if (back) back.addEventListener('click', goBack);
    actions.forEach((a, i) => {
      const btn = bar.querySelector(`[data-header-act="${i}"]`);
      if (btn) btn.addEventListener('click', a.onClick);
    });
    document.title = opts.title ? `${opts.title} · Kin` : 'Kin';
  };

  function goBack() {
    if (global.history.length > 1) global.history.back();
    else location.hash = '#/home';
  }

  /* ------------------------------------------------------------------- nav */

  function tabbar() {
    const tabs = [
      { id: 'home', label: 'Home', icon: 'home' },
      { id: 'people', label: 'People', icon: 'people' },
      { id: 'tree', label: 'Tree', icon: 'tree' },
      { id: 'dates', label: 'Dates', icon: 'cake' },
      { id: 'moments', label: 'Moments', icon: 'star' },
      { id: 'activities', label: 'Activities', icon: 'users' },
      { id: 'insights', label: 'Insights', icon: 'chart' },
      { id: 'households', label: 'Households', icon: 'home' },
      { id: 'thanks', label: 'Special Thanks', icon: 'heart' },
      { id: 'donations', label: 'Donations', icon: 'gift' },
      { id: 'record', label: 'Money Record', icon: 'receipt' }
    ];
    const el = document.getElementById('tabbar');
    el.innerHTML = `<div class="tab-scroll">${tabs.map((t) => `
      <a class="tab" href="#/${t.id}" data-tab="${t.id}">
        ${UI.icon(t.icon, 22)}
        <span>${t.label}</span>
      </a>`).join('')}</div>`;
  }

  function markTab(tab) {
    currentTab = tab || currentTab;
    document.querySelectorAll('#tabbar .tab').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-tab') === currentTab);
    });
    const active = document.querySelector('#tabbar .tab.active');
    const bar = document.getElementById('tabbar');
    if (active && bar && typeof bar.scrollTo === 'function') {
      const left = active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
      try { bar.scrollTo({ left: Math.max(0, left), behavior: 'smooth' }); } catch (e) { /* older browsers */ }
    } else if (active && typeof active.scrollIntoView === 'function') {
      try { active.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* older browsers */ }
    }
  }

  /* ---------------------------------------------------------------- render */

  function parseHash() {
    const raw = (location.hash || '').replace(/^#/, '');
    return raw || '/home';
  }

  function render(toTop) {
    const path = parseHash();
    let route = null;
    for (const r of ROUTES) { if (r.re.test(path)) { route = r; break; } }
    if (!route) { location.hash = '#/home'; return; }

    const match = path.match(route.re);
    const params = match ? match.slice(1) : [];
    const view = Kin.views[route.view];
    const root = document.getElementById('view');

    root.className = 'view';
    root.setAttribute('data-tab', route.tab || 'home');
    root.innerHTML = '';
    markTab(route.tab);
    try {
      view(root, params);
    } catch (err) {
      console.error('[kin] view failed', err);
      root.innerHTML = `<div class="empty">${UI.icon('info', 32)}<h3>Something went wrong</h3><p>${UI.esc(err.message || 'Unknown error')}</p></div>`;
    }
    if (toTop) global.scrollTo(0, 0);
  }

  Kin.rerender = () => render(false);
  Kin.nav = (hash) => { location.hash = hash; };

  /* ----------------------------------------------------------------- theme */

  function applyTheme() {
    const s = Kin.state();
    const pref = (s && s.settings.theme) || 'system';
    let theme = pref;
    if (pref === 'system') {
      theme = (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    if (!['light', 'dark', 'golden'].includes(theme)) theme = 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'golden' ? '#14110c' : theme === 'dark' ? '#121413' : '#f7f4ee');
  }

  /* --------------------------------------------------------------- install */

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    Kin.canInstall = true;
    Kin.rerender();
  });

  Kin.promptInstall = async function () {
    if (!installEvent) return;
    installEvent.prompt();
    try {
      const choice = await installEvent.userChoice;
      if (choice && choice.outcome === 'accepted') UI.toast('Installing Kin…');
    } catch (e) { /* ignore */ }
    installEvent = null;
    Kin.canInstall = false;
  };

  /* ------------------------------------------------------------------ boot */

  async function boot() {
    tabbar();
    global.addEventListener('hashchange', () => render(true));

    try {
      await Kin.load();
    } catch (err) {
      console.error('[kin] load failed', err);
      document.getElementById('view').innerHTML = `<div class="empty">${UI.icon('info', 32)}<h3>Could not open storage</h3><p>${UI.esc(err.message || '')}</p></div>`;
      return;
    }

    // Ask the browser not to evict Kin's on-device storage under pressure.
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    applyTheme();
    render(true);

    const mq = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)');
    if (mq && mq.addEventListener) mq.addEventListener('change', applyTheme);

    Kin.subscribe(() => {
      applyTheme();
      render(false);
    });

    // service worker (only meaningful when served over http/https)
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    // keyboard: "/" focuses search
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) {
        const search = document.getElementById('people-search');
        if (search) { e.preventDefault(); search.focus(); }
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
