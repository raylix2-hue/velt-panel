/**
 * Extension & Theme Loader (Blueprint / Pelican / Pterodactyl v2 style)
 *
 * Themes:  extensions/themes/<id>/theme.json (+ optional theme.css)
 *          (backward compatible with extensions/themes/<id>.json)
 * Plugins: extensions/plugins/<id>/plugin.json
 *          + optional style.css, client.js, routes.js, page.ejs
 */

const fs = require('fs');
const path = require('path');
const express = require('express');

const THEMES_DIR = path.resolve('./extensions/themes');
const PLUGINS_DIR = path.resolve('./extensions/plugins');

function safeId(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 48);
}

function ensureDirs() {
  if (!fs.existsSync(THEMES_DIR)) fs.mkdirSync(THEMES_DIR, { recursive: true });
  if (!fs.existsSync(PLUGINS_DIR)) fs.mkdirSync(PLUGINS_DIR, { recursive: true });
}

function getThemes() {
  ensureDirs();
  const list = [];
  for (const entry of fs.readdirSync(THEMES_DIR)) {
    const full = path.join(THEMES_DIR, entry);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile() && entry.endsWith('.json')) {
        const data = JSON.parse(fs.readFileSync(full, 'utf8'));
        if (data && data.id && data.colors) {
          list.push({ ...data, _hasCss: false });
        }
      } else if (stat.isDirectory()) {
        const manifestPath = path.join(full, 'theme.json');
        if (!fs.existsSync(manifestPath)) continue;
        const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const cssPath = path.join(full, 'theme.css');
        if (data && data.id && data.colors) {
          list.push({ ...data, _dir: full, _hasCss: fs.existsSync(cssPath) });
        }
      }
    } catch {}
  }
  return list;
}

function getPlugins() {
  ensureDirs();
  const list = [];
  for (const entry of fs.readdirSync(PLUGINS_DIR)) {
    const dir = path.join(PLUGINS_DIR, entry);
    const manifestPath = path.join(dir, 'plugin.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (!data || !data.id) continue;
      list.push({
        ...data,
        _dir: dir,
        _hasCss: fs.existsSync(path.join(dir, 'style.css')),
        _hasJs: fs.existsSync(path.join(dir, 'client.js')),
        _hasRoutes: fs.existsSync(path.join(dir, 'routes.js')),
        _hasPage: fs.existsSync(path.join(dir, 'page.ejs'))
      });
    } catch {}
  }
  return list;
}

async function getActiveThemeCss(db) {
  const activeId = (await db.get('active_theme_id')) || 'velt-obsidian';
  const theme = getThemes().find(t => t.id === activeId);
  if (!theme) return '';
  let css = '';
  if (theme._hasCss && theme._dir) {
    try {
      css = fs.readFileSync(path.join(theme._dir, 'theme.css'), 'utf8');
    } catch {}
  }
  // Inject theme-specific CSS variables (Nebula / Liquid Glass config options)
  try {
    const cfg = (await db.get(`theme_config-${activeId}`)) || {};
    const vars = [];
    const safeCssVal = (v) => String(v || '').replace(/[;{}<>]/g, '').trim().slice(0, 220);
    if (cfg.blur) vars.push(`--nebula-blur: ${safeCssVal(cfg.blur)}; --glass-blur: ${safeCssVal(cfg.blur)};`);
    if (cfg.opacity) vars.push(`--nebula-opacity: ${safeCssVal(cfg.opacity)}; --glass-opacity: ${safeCssVal(cfg.opacity)};`);
    if (cfg.glow) vars.push(`--nebula-glow: ${safeCssVal(cfg.glow)};`);
    if (cfg.saturate) vars.push(`--glass-saturate: ${safeCssVal(cfg.saturate)};`);
    if (cfg.wallpaper && /^https?:\/\//i.test(String(cfg.wallpaper))) {
      const url = safeCssVal(cfg.wallpaper).replace(/["'()]/g, '');
      vars.push(`--nebula-wallpaper: url("${url}"); --glass-wallpaper: url("${url}");`);
    }
    if (vars.length) {
      css += `\n/* Theme Config Overrides */\n:root {\n  ${vars.join('\n  ')}\n}\n`;
    }
  } catch {}
  return css;
}

async function getEnabledPlugins(db) {
  const states = (await db.get('plugins_state')) || {};
  const enabled = [];
  for (const p of getPlugins()) {
    if (states[p.id] ?? Boolean(p.enabled)) {
      const cfg = (await db.get(`plugin_config-${p.id}`)) || {};
      enabled.push({
        ...p,
        slot: cfg.slot ?? p.slot ?? 'dashboard_top',
        ui: {
          badge: cfg.badge ?? p.ui?.badge ?? 'PLUGIN',
          message: cfg.message ?? p.ui?.message ?? '',
          color: cfg.color ?? p.ui?.color ?? '#ea580c'
        },
        config: cfg
      });
    }
  }
  return enabled;
}

async function getEnabledPluginsCss(db) {
  const enabled = await getEnabledPlugins(db);
  const chunks = [];
  for (const p of enabled) {
    if (!p._hasCss) continue;
    try {
      chunks.push(`/* plugin: ${safeId(p.id)} */\n` + fs.readFileSync(path.join(p._dir, 'style.css'), 'utf8'));
    } catch {}
  }
  return chunks.join('\n\n');
}

async function getEnabledPluginsJs(db) {
  const enabled = await getEnabledPlugins(db);
  const chunks = [];
  const cfgMap = {};
  for (const p of enabled) {
    cfgMap[p.id] = p.config || {};
    if (!p._hasJs) continue;
    try {
      chunks.push(`/* plugin: ${safeId(p.id)} */\n(function(){\n` + fs.readFileSync(path.join(p._dir, 'client.js'), 'utf8') + `\n})();`);
    } catch {}
  }
  return `window.__EXT_CONFIG__ = ${JSON.stringify(cfgMap)};\n\n` + chunks.join('\n\n');
}

function mountPluginRoutes(app, db) {
  // Serve dynamic theme & plugin assets
  app.get('/api/extensions/theme.css', async (_req, res) => {
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(await getActiveThemeCss(db));
  });

  app.get('/api/extensions/plugins.css', async (_req, res) => {
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(await getEnabledPluginsCss(db));
  });

  app.get('/api/extensions/plugins.js', async (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(await getEnabledPluginsJs(db));
  });

  // Mount trusted server-side plugin routes at /api/ext/<id>/*
  for (const p of getPlugins()) {
    if (!p._hasRoutes) continue;
    const id = safeId(p.id);
    try {
      const mod = require(path.join(p._dir, 'routes.js'));
      if (typeof mod === 'function') {
        const router = express.Router();
        mod(router, {
          db,
          pluginId: id,
          getConfig: async () => (await db.get(`plugin_config-${id}`)) || {},
          setConfig: async (cfg) => db.set(`plugin_config-${id}`, cfg)
        });
        app.use(`/api/ext/${id}`, async (req, res, next) => {
          const states = (await db.get('plugins_state')) || {};
          const active = states[id] ?? Boolean(p.enabled);
          if (!active) return res.status(404).json({ error: 'Plugin disabled' });
          return next();
        }, router);
        console.log(`[Extensions] Mounted routes for plugin: /api/ext/${id}`);
      }
    } catch (err) {
      console.error(`[Extensions] Failed loading routes for ${id}:`, err.message);
    }
  }
}

module.exports = {
  THEMES_DIR,
  PLUGINS_DIR,
  safeId,
  getThemes,
  getPlugins,
  getEnabledPlugins,
  getActiveThemeCss,
  getEnabledPluginsCss,
  getEnabledPluginsJs,
  mountPluginRoutes
};
