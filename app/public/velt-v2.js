/* Velt v2 Client Runtime — Zero-dependency, lightweight, obsidian aesthetic */
(function () {
  if (window.__VELT_V2_LOADED__) return;
  window.__VELT_V2_LOADED__ = true;

  const PREFS_CACHE_KEY = 'velt_v2_prefs_cache';
  const ACCENT_PRESETS = [
    { name: 'Orange', hex: '#ea580c' },
    { name: 'Indigo', hex: '#6366f1' },
    { name: 'Émeraude', hex: '#10b981' },
    { name: 'Bleu', hex: '#3b82f6' },
    { name: 'Rose', hex: '#f43f5e' },
    { name: 'Ambre', hex: '#f59e0b' },
    { name: 'Cyan', hex: '#06b6d4' },
    { name: 'Violet', hex: '#a855f7' }
  ];

  const DEFAULT_STATE = {
    prefs: {
      accentColor: '',
      radius: '',
      density: 'normal',
      consoleFontSize: 12,
      reducedMotion: false,
      subtleGrid: false,
      viewMode: 'grid',
      autoScrollLogs: true,
      showClock: true
    },
    favorites: [],
    notes: {},
    tags: {},
    snippets: [],
    activity: []
  };

  let state = { ...DEFAULT_STATE };
  let lastError = null;
  let cmdOpen = false;
  let customOpen = false;
  let focusMode = false;
  let gPending = false;

  // Apply cached prefs immediately to prevent flash
  try {
    const cached = JSON.parse(localStorage.getItem(PREFS_CACHE_KEY) || 'null');
    if (cached && typeof cached === 'object') {
      state.prefs = { ...DEFAULT_STATE.prefs, ...cached };
      applyPrefs(state.prefs);
    }
  } catch {}

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function safeHex(v) {
    return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? v : '';
  }

  function applyPrefs(p) {
    if (!p) return;
    const root = document.documentElement;
    const accent = safeHex(p.accentColor);
    if (accent) root.style.setProperty('--velt-accent', accent);
    else root.style.removeProperty('--velt-accent');

    if (p.radius && ['0px', '4px', '6px', '8px', '10px', '12px'].includes(p.radius)) {
      root.style.setProperty('--velt-radius', p.radius);
    } else {
      root.style.removeProperty('--velt-radius');
    }

    root.dataset.veltDensity = p.density || 'normal';
    root.dataset.veltMotion = p.reducedMotion ? 'reduced' : 'normal';
    root.dataset.veltGrid = p.subtleGrid ? 'on' : 'off';
    const fs = Math.min(16, Math.max(10, Number(p.consoleFontSize) || 12));
    root.style.setProperty('--velt-console-fs', fs + 'px');

    const clockEl = document.getElementById('velt-footer-clock');
    if (clockEl) clockEl.style.display = p.showClock === false ? 'none' : 'inline';

    try { localStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(p)); } catch {}
  }

  // Safe fetch with timeout
  async function safeFetch(url, opts = {}, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...opts, signal: ctrl.signal });
      clearTimeout(timer);
      return res;
    } catch (e) {
      clearTimeout(timer);
      lastError = { url, message: e.message || 'Network error', at: new Date().toISOString() };
      throw e;
    }
  }
  window.VeltSafeFetch = safeFetch;

  // Toast system
  function ensureToastHost() {
    let host = document.getElementById('velt-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'velt-toast-host';
      host.className = 'fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-xs w-[calc(100vw-2rem)] pointer-events-none';
      document.body.appendChild(host);
    }
    return host;
  }

  function toast(msg, type = 'info', ms = 3200) {
    const host = ensureToastHost();
    const el = document.createElement('div');
    const color =
      type === 'success' ? 'border-emerald-500/35 text-emerald-300' :
      type === 'error' ? 'border-red-500/35 text-red-300' :
      type === 'warn' ? 'border-amber-500/35 text-amber-300' :
      'border-white/[0.12] text-zinc-100';
    const dot =
      type === 'success' ? 'bg-emerald-400' :
      type === 'error' ? 'bg-red-400' :
      type === 'warn' ? 'bg-amber-400' :
      'bg-zinc-300';
    el.className = `pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#141417]/95 backdrop-blur border ${color} text-xs shadow-2xl transition-all duration-200 translate-y-2 opacity-0 cursor-pointer`;
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full shrink-0 ${dot}"></span><span class="leading-snug">${esc(msg)}</span>`;
    host.appendChild(el);
    requestAnimationFrame(() => {
      el.classList.remove('translate-y-2', 'opacity-0');
    });
    const close = () => {
      el.classList.add('opacity-0', 'translate-y-1');
      setTimeout(() => el.remove(), 200);
    };
    el.addEventListener('click', close);
    if (ms > 0) setTimeout(close, ms);
  }
  window.VeltToast = toast;

  // Global non-blocking error capture
  window.addEventListener('error', (ev) => {
    lastError = { message: ev.message, file: ev.filename, line: ev.lineno, at: new Date().toISOString() };
  });

  // Offline / Online awareness
  window.addEventListener('offline', () => {
    toast('Connexion perdue — mode hors-ligne', 'warn', 5000);
    updatePingBadge(null, true);
  });
  window.addEventListener('online', () => {
    toast('Connexion rétablie', 'success', 2500);
    runPing();
  });

  async function savePrefs(partial, silent = false) {
    state.prefs = { ...state.prefs, ...partial };
    applyPrefs(state.prefs);
    try {
      const res = await safeFetch('/api/v2/prefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.prefs)
      });
      if (res.ok) {
        const d = await res.json();
        if (d.prefs) {
          state.prefs = d.prefs;
          applyPrefs(state.prefs);
        }
        if (!silent) toast('Préférences enregistrées', 'success', 1800);
      }
    } catch {
      if (!silent) toast('Enregistré localement (hors-ligne)', 'warn', 2400);
    }
    window.dispatchEvent(new CustomEvent('velt:prefs', { detail: state.prefs }));
  }

  async function loadState() {
    try {
      const res = await safeFetch('/api/v2/state', {}, 6000);
      if (!res.ok) return;
      const d = await res.json();
      if (!d.ok) return;
      state = {
        prefs: { ...DEFAULT_STATE.prefs, ...(d.prefs || {}) },
        favorites: Array.isArray(d.favorites) ? d.favorites : [],
        notes: d.notes || {},
        tags: d.tags || {},
        snippets: Array.isArray(d.snippets) ? d.snippets : [],
        activity: Array.isArray(d.activity) ? d.activity : []
      };
      applyPrefs(state.prefs);
      window.dispatchEvent(new CustomEvent('velt:state', { detail: state }));
    } catch {}
  }

  window.VeltV2 = {
    getState: () => state,
    savePrefs,
    reloadState: loadState,
    openCommandPalette: () => toggleCmd(true),
    openCustomizer: () => toggleCustomizer(true),
    toggleFocusMode,
    toast,
    async toggleFavorite(serverId) {
      const res = await safeFetch('/api/v2/favorites/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      });
      const d = await res.json();
      if (d.ok) {
        state.favorites = d.favorites;
        toast(d.added ? 'Serveur épinglé' : 'Serveur désépinglé', 'success', 1800);
        window.dispatchEvent(new CustomEvent('velt:state', { detail: state }));
      }
      return d;
    },
    async saveNote(serverId, note) {
      const res = await safeFetch('/api/v2/server-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, note })
      });
      const d = await res.json();
      if (d.ok) {
        if (d.note) state.notes[serverId] = d.note;
        else delete state.notes[serverId];
        toast('Note sauvegardée', 'success', 1800);
      }
      return d;
    },
    async saveTags(serverId, tags) {
      const res = await safeFetch('/api/v2/server-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, tags })
      });
      const d = await res.json();
      if (d.ok) {
        state.tags[serverId] = d.tags;
        window.dispatchEvent(new CustomEvent('velt:state', { detail: state }));
        toast('Tags mis à jour', 'success', 1600);
      }
      return d;
    },
    async addSnippet(label, cmd) {
      const res = await safeFetch('/api/v2/snippets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, cmd })
      });
      const d = await res.json();
      if (d.ok) {
        state.snippets = d.snippets;
        window.dispatchEvent(new CustomEvent('velt:state', { detail: state }));
        toast('Snippet ajouté', 'success', 1600);
      }
      return d;
    },
    async deleteSnippet(id) {
      const res = await safeFetch(`/api/v2/snippets/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const d = await res.json();
      if (d.ok) {
        state.snippets = d.snippets;
        window.dispatchEvent(new CustomEvent('velt:state', { detail: state }));
        toast('Snippet supprimé', 'info', 1500);
      }
      return d;
    },
    async logActivity(type, message) {
      try {
        const res = await safeFetch('/api/v2/activity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, message })
        });
        const d = await res.json();
        if (d.ok) state.activity = d.activity;
      } catch {}
    },
    async copyDiagnostic() {
      const info = {
        url: location.href,
        ua: navigator.userAgent,
        viewport: `${innerWidth}x${innerHeight}`,
        prefs: state.prefs,
        lastError,
        at: new Date().toISOString()
      };
      try {
        await navigator.clipboard.writeText(JSON.stringify(info, null, 2));
        toast('Diagnostic copié', 'success', 2000);
      } catch {
        toast('Impossible de copier', 'error', 2000);
      }
    }
  };

  // Focus Mode
  function toggleFocusMode() {
    focusMode = !focusMode;
    document.documentElement.dataset.veltFocus = focusMode ? 'on' : 'off';
    toast(focusMode ? 'Mode focus activé (F pour quitter)' : 'Mode focus désactivé', 'info', 1800);
  }

  // Ping & Latency badge
  function updatePingBadge(ms, offline = false) {
    const el = document.getElementById('velt-ping-badge');
    if (!el) return;
    if (offline) {
      el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-red-500"></span><span>Hors-ligne</span>`;
      return;
    }
    if (ms === null) return;
    const dot = ms < 120 ? 'bg-emerald-500' : ms < 350 ? 'bg-amber-500' : 'bg-red-500';
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dot}"></span><span class="tabular-nums">${ms}ms</span>`;
  }

  async function runPing() {
    if (!navigator.onLine) return updatePingBadge(null, true);
    const t0 = performance.now();
    try {
      const res = await safeFetch('/api/v2/ping', {}, 4000);
      if (res.ok) updatePingBadge(Math.max(1, Math.round(performance.now() - t0)));
    } catch {
      updatePingBadge(null, true);
    }
  }

  // Live Clock
  function tickClock() {
    const el = document.getElementById('velt-footer-clock');
    if (!el || state.prefs.showClock === false) return;
    try {
      el.textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {}
  }

  // Dynamic Notifications
  async function loadNotifications() {
    const list = document.getElementById('velt-notif-list');
    const badge = document.getElementById('velt-notif-badge');
    if (!list) return;
    try {
      const res = await safeFetch('/api/v2/notifications', {}, 5000);
      if (!res.ok) return;
      const d = await res.json();
      if (!d.ok) return;
      if (badge) {
        badge.textContent = String(d.unread || 0);
        badge.style.display = d.unread > 0 ? 'flex' : 'none';
      }
      list.innerHTML = (d.items || []).map((n) => `
        <div class="p-2 rounded-lg bg-white/[0.04] border ${n.read ? 'border-white/[0.04] opacity-70' : 'border-white/[0.1]'}">
          <div class="text-zinc-200 font-medium">${esc(n.title)}</div>
          <div class="text-zinc-400 mt-0.5">${esc(n.body)}</div>
        </div>
      `).join('');
    } catch {}
  }

  window.veltMarkAllNotifRead = async function () {
    try {
      await safeFetch('/api/v2/notifications/read-all', { method: 'POST' });
      await loadNotifications();
      toast('Notifications marquées lues', 'success', 1600);
    } catch {}
  };

  // Build Command Palette (Ctrl+K)
  function buildCmdPalette() {
    if (document.getElementById('velt-cmd-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'velt-cmd-modal';
    modal.className = 'fixed inset-0 z-[9990] hidden items-start justify-center pt-[12vh] px-4 bg-black/70 backdrop-blur-sm';
    modal.innerHTML = `
      <div class="w-full max-w-lg rounded-xl bg-[#111114] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div class="flex items-center gap-2.5 px-3.5 py-3 border-b border-white/[0.08]">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-4 h-4 text-zinc-400 shrink-0">
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/>
          </svg>
          <input id="velt-cmd-input" type="text" placeholder="Rechercher une page, action ou raccourci..." class="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none">
          <kbd class="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400 font-mono">ESC</kbd>
        </div>
        <div id="velt-cmd-results" class="max-h-80 overflow-y-auto p-1.5 space-y-0.5"></div>
        <div class="px-3 py-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500">
          <span>Navigation : ↑↓ • Entrée</span>
          <span>G D Accueil · G S Serveurs · Shift+T Thème</span>
        </div>
      </div>
    `;
    modal.addEventListener('click', (e) => { if (e.target === modal) toggleCmd(false); });
    document.body.appendChild(modal);

    const input = document.getElementById('velt-cmd-input');
    input.addEventListener('input', () => renderCmdResults(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = modal.querySelector('#velt-cmd-results button');
        if (first) first.click();
      }
    });
  }

  function getCmdItems() {
    const items = [
      { label: 'Accueil / Aperçu', hint: 'G D', run: () => location.href = '/dashboard' },
      { label: 'Mes serveurs', hint: 'G S', run: () => location.href = '/servers' },
      { label: 'Créer un serveur', hint: '+', run: () => location.href = '/server/new' },
      { label: 'Portefeuille & Coins', hint: 'G W', run: () => location.href = '/wallet' },
      { label: 'Boutique ressources', hint: 'Store', run: () => location.href = '/store' },
      { label: 'AFK Rewards', hint: 'AFK', run: () => location.href = '/afk' },
      { label: 'Profil & Compte', hint: 'Compte', run: () => location.href = '/account' },
      { label: 'Console Admin', hint: 'G A', run: () => location.href = '/admin' },
      { label: 'Personnaliser le thème', hint: 'Shift+T', run: () => { toggleCmd(false); toggleCustomizer(true); } },
      { label: 'Mode Focus / Plein écran', hint: 'F', run: () => { toggleCmd(false); toggleFocusMode(); } },
      { label: 'Exporter ma config Velt (JSON)', hint: 'Export', run: () => { toggleCmd(false); location.href = '/api/v2/export'; } },
      { label: 'Copier le diagnostic technique', hint: 'Debug', run: () => { toggleCmd(false); window.VeltV2.copyDiagnostic(); } }
    ];
    for (const s of (state.snippets || [])) {
      items.push({
        label: `Snippet: ${s.label}`,
        hint: s.cmd,
        run: () => {
          toggleCmd(false);
          navigator.clipboard?.writeText(s.cmd).catch(() => {});
          window.dispatchEvent(new CustomEvent('velt:run-snippet', { detail: s.cmd }));
          toast(`Commande copiée : ${s.cmd}`, 'info', 2000);
        }
      });
    }
    return items;
  }

  function renderCmdResults(q = '') {
    const box = document.getElementById('velt-cmd-results');
    if (!box) return;
    const term = q.trim().toLowerCase();
    const list = getCmdItems().filter((i) => !term || i.label.toLowerCase().includes(term) || i.hint.toLowerCase().includes(term));
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div class="px-3 py-6 text-center text-xs text-zinc-500">Aucun résultat.</div>';
      return;
    }
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs text-zinc-200 hover:bg-white/[0.08] transition';
      btn.innerHTML = `<span>${esc(item.label)}</span><span class="font-mono text-[10px] text-zinc-500">${esc(item.hint)}</span>`;
      btn.addEventListener('click', item.run);
      box.appendChild(btn);
    });
  }

  function toggleCmd(open) {
    buildCmdPalette();
    cmdOpen = typeof open === 'boolean' ? open : !cmdOpen;
    const modal = document.getElementById('velt-cmd-modal');
    if (!modal) return;
    modal.classList.toggle('hidden', !cmdOpen);
    modal.classList.toggle('flex', cmdOpen);
    if (cmdOpen) {
      const inp = document.getElementById('velt-cmd-input');
      if (inp) { inp.value = ''; renderCmdResults(''); setTimeout(() => inp.focus(), 20); }
    }
  }

  // Build Customization Drawer
  function buildCustomizer() {
    if (document.getElementById('velt-custom-drawer')) return;
    const wrap = document.createElement('div');
    wrap.id = 'velt-custom-drawer';
    wrap.className = 'fixed inset-0 z-[9985] hidden justify-end bg-black/55 backdrop-blur-[2px]';
    wrap.innerHTML = `
      <aside class="w-full max-w-xs h-full bg-[#0e0e11] border-l border-white/[0.1] p-4 flex flex-col gap-4 overflow-y-auto shadow-2xl">
        <div class="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div>
            <div class="text-sm font-semibold text-white">Personnalisation</div>
            <div class="text-[11px] text-zinc-500">Velt v2 • Enregistré sur votre compte</div>
          </div>
          <button type="button" id="velt-custom-close" class="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06]">✕</button>
        </div>

        <div class="space-y-2">
          <div class="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">Couleur d'accent</div>
          <div class="grid grid-cols-4 gap-2" id="velt-accent-grid"></div>
          <div class="flex items-center gap-2 pt-1">
            <input type="color" id="velt-accent-picker" class="w-8 h-8 rounded bg-transparent border border-white/[0.1] cursor-pointer">
            <input type="text" id="velt-accent-hex" placeholder="#ea580c" maxlength="7" class="flex-1 px-2.5 py-1.5 rounded-md bg-black/40 border border-white/[0.1] text-xs font-mono text-zinc-200 outline-none">
          </div>
        </div>

        <div class="space-y-2">
          <div class="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">Rayon des bords</div>
          <div class="grid grid-cols-6 gap-1.5" id="velt-radius-grid"></div>
        </div>

        <div class="space-y-2">
          <div class="text-[11px] font-medium text-zinc-400 uppercase tracking-wider">Densité</div>
          <div class="grid grid-cols-3 gap-1.5" id="velt-density-grid"></div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
            <span>Police console</span>
            <span id="velt-fs-val" class="font-mono text-zinc-200">12px</span>
          </div>
          <input type="range" id="velt-fs-range" min="10" max="16" step="1" class="w-full accent-orange-500">
        </div>

        <div class="space-y-2 pt-1 border-t border-white/[0.06]">
          <label class="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
            <span>Grille d'arrière-plan subtile</span>
            <input type="checkbox" id="velt-opt-grid" class="rounded border-white/20 bg-black/40">
          </label>
          <label class="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
            <span>Réduire les animations</span>
            <input type="checkbox" id="velt-opt-motion" class="rounded border-white/20 bg-black/40">
          </label>
          <label class="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
            <span>Afficher l'horloge footer</span>
            <input type="checkbox" id="velt-opt-clock" class="rounded border-white/20 bg-black/40">
          </label>
        </div>

        <div class="mt-auto pt-3 border-t border-white/[0.08] space-y-2">
          <div class="grid grid-cols-2 gap-2">
            <a href="/api/v2/export" class="text-center px-2.5 py-2 rounded-md bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.09] text-xs text-zinc-200">Exporter JSON</a>
            <label class="text-center px-2.5 py-2 rounded-md bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.09] text-xs text-zinc-200 cursor-pointer">
              Importer JSON
              <input type="file" id="velt-import-file" accept=".json,application/json" class="hidden">
            </label>
          </div>
          <button type="button" id="velt-reset-btn" class="w-full px-3 py-2 rounded-md bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 text-xs text-red-400">Réinitialiser l'apparence</button>
        </div>
      </aside>
    `;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) toggleCustomizer(false); });
    document.body.appendChild(wrap);

    document.getElementById('velt-custom-close').addEventListener('click', () => toggleCustomizer(false));

    // Populate accent swatches
    const grid = document.getElementById('velt-accent-grid');
    ACCENT_PRESETS.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = p.name;
      b.className = 'h-8 rounded-md border border-white/[0.1] hover:scale-[1.03] transition';
      b.style.background = p.hex;
      b.addEventListener('click', () => {
        document.getElementById('velt-accent-picker').value = p.hex;
        document.getElementById('velt-accent-hex').value = p.hex;
        savePrefs({ accentColor: p.hex });
      });
      grid.appendChild(b);
    });

    const picker = document.getElementById('velt-accent-picker');
    const hexInp = document.getElementById('velt-accent-hex');
    picker.addEventListener('input', () => { hexInp.value = picker.value; applyPrefs({ ...state.prefs, accentColor: picker.value }); });
    picker.addEventListener('change', () => savePrefs({ accentColor: picker.value }));
    hexInp.addEventListener('change', () => {
      const h = safeHex(hexInp.value.trim());
      if (h) { picker.value = h; savePrefs({ accentColor: h }); }
    });

    // Radius buttons
    const rGrid = document.getElementById('velt-radius-grid');
    ['0px', '4px', '6px', '8px', '10px', '12px'].forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.r = r;
      b.className = 'py-1.5 rounded-md bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.2] text-[10px] font-mono text-zinc-300';
      b.textContent = r.replace('px', '');
      b.addEventListener('click', () => { savePrefs({ radius: r }); syncCustomizerInputs(); });
      rGrid.appendChild(b);
    });

    // Density buttons
    const dGrid = document.getElementById('velt-density-grid');
    [{ k: 'compact', l: 'Compact' }, { k: 'normal', l: 'Normal' }, { k: 'spacious', l: 'Aéré' }].forEach((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.d = d.k;
      b.className = 'py-1.5 rounded-md bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.2] text-[11px] text-zinc-300';
      b.textContent = d.l;
      b.addEventListener('click', () => { savePrefs({ density: d.k }); syncCustomizerInputs(); });
      dGrid.appendChild(b);
    });

    const fsRange = document.getElementById('velt-fs-range');
    fsRange.addEventListener('input', () => {
      document.getElementById('velt-fs-val').textContent = fsRange.value + 'px';
      applyPrefs({ ...state.prefs, consoleFontSize: Number(fsRange.value) });
    });
    fsRange.addEventListener('change', () => savePrefs({ consoleFontSize: Number(fsRange.value) }));

    document.getElementById('velt-opt-grid').addEventListener('change', (e) => savePrefs({ subtleGrid: e.target.checked }));
    document.getElementById('velt-opt-motion').addEventListener('change', (e) => savePrefs({ reducedMotion: e.target.checked }));
    document.getElementById('velt-opt-clock').addEventListener('change', (e) => savePrefs({ showClock: e.target.checked }));

    document.getElementById('velt-reset-btn').addEventListener('click', async () => {
      const res = await safeFetch('/api/v2/reset', { method: 'POST' });
      if (res.ok) {
        const d = await res.json();
        state.prefs = d.prefs;
        applyPrefs(state.prefs);
        syncCustomizerInputs();
        toast('Apparence réinitialisée', 'info', 2000);
      }
    });

    document.getElementById('velt-import-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const json = JSON.parse(await file.text());
        const res = await safeFetch('/api/v2/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(json)
        });
        if (res.ok) {
          const d = await res.json();
          state = { ...state, ...d };
          applyPrefs(state.prefs);
          syncCustomizerInputs();
          window.dispatchEvent(new CustomEvent('velt:state', { detail: state }));
          toast('Configuration importée !', 'success', 2400);
        }
      } catch {
        toast('Fichier JSON invalide', 'error', 2400);
      }
      e.target.value = '';
    });
  }

  function syncCustomizerInputs() {
    const p = state.prefs;
    const hex = safeHex(p.accentColor) || '#ea580c';
    const picker = document.getElementById('velt-accent-picker');
    const hexInp = document.getElementById('velt-accent-hex');
    if (picker) picker.value = hex;
    if (hexInp) hexInp.value = p.accentColor || '';
    const fsRange = document.getElementById('velt-fs-range');
    const fsVal = document.getElementById('velt-fs-val');
    if (fsRange) fsRange.value = p.consoleFontSize || 12;
    if (fsVal) fsVal.textContent = (p.consoleFontSize || 12) + 'px';
    const og = document.getElementById('velt-opt-grid');
    if (og) og.checked = Boolean(p.subtleGrid);
    const om = document.getElementById('velt-opt-motion');
    if (om) om.checked = Boolean(p.reducedMotion);
    const oc = document.getElementById('velt-opt-clock');
    if (oc) oc.checked = p.showClock !== false;
    document.querySelectorAll('#velt-radius-grid button').forEach((b) => {
      b.style.borderColor = b.dataset.r === p.radius ? 'var(--velt-accent)' : '';
      b.style.color = b.dataset.r === p.radius ? '#fff' : '';
    });
    document.querySelectorAll('#velt-density-grid button').forEach((b) => {
      b.style.borderColor = b.dataset.d === (p.density || 'normal') ? 'var(--velt-accent)' : '';
      b.style.color = b.dataset.d === (p.density || 'normal') ? '#fff' : '';
    });
  }

  function toggleCustomizer(open) {
    buildCustomizer();
    customOpen = typeof open === 'boolean' ? open : !customOpen;
    const wrap = document.getElementById('velt-custom-drawer');
    if (!wrap) return;
    wrap.classList.toggle('hidden', !customOpen);
    wrap.classList.toggle('flex', customOpen);
    if (customOpen) syncCustomizerInputs();
  }

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      toggleCmd();
      return;
    }
    if (e.key === 'Escape') {
      if (cmdOpen) toggleCmd(false);
      if (customOpen) toggleCustomizer(false);
      return;
    }
    if (typing) return;

    if (e.shiftKey && e.key.toLowerCase() === 't') {
      e.preventDefault();
      toggleCustomizer();
      return;
    }
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) {
      toggleFocusMode();
      return;
    }
    if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) {
      gPending = true;
      setTimeout(() => { gPending = false; }, 1100);
      return;
    }
    if (gPending) {
      gPending = false;
      const k = e.key.toLowerCase();
      if (k === 'd') location.href = '/dashboard';
      else if (k === 's') location.href = '/servers';
      else if (k === 'w') location.href = '/wallet';
      else if (k === 'a') location.href = '/admin';
    }
  });

  // Boot
  document.addEventListener('DOMContentLoaded', () => {
    loadState();
    loadNotifications();
    runPing();
    tickClock();
    setInterval(() => { if (!document.hidden) tickClock(); }, 1000);
    setInterval(() => { if (!document.hidden) runPing(); }, 20000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { tickClock(); runPing(); }
    });
  });
})();
