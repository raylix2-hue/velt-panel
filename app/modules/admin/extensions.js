/**
 * Admin Super-Console & Community Extensions API
 * Full CRUD, live configuration, and JSON import/export for Themes & Plugins
 * (purely declarative JSON — zero arbitrary server-side JS execution).
 */

const heliactylModule = {
  name: "Admin Extensions Module",
  target_platform: "3.2.1-beta.1"
};
module.exports.heliactylModule = heliactylModule;

const fs = require("fs");
const path = require("path");
const { requireAuth } = require("../../handlers/checkMiddleware.js");
const { getAppAPI, getClientAPI } = require("../../handlers/pterodactylSingleton.js");
const loadConfig = require("../../handlers/config.js");

const THEMES_DIR = path.resolve("./extensions/themes");
const PLUGINS_DIR = path.resolve("./extensions/plugins");
const ALLOWED_RADII = ["0px", "4px", "6px", "8px", "10px", "12px"];
const ALLOWED_SLOTS = ["dashboard_top", "dashboard_bottom"];

function safeId(input) {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .slice(0, 48);
}

function isHex(val) {
  return /^#[0-9a-fA-F]{6}$/.test(String(val || ""));
}

function isSafeHttpUrl(url) {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function ensureDirs() {
  if (!fs.existsSync(THEMES_DIR)) fs.mkdirSync(THEMES_DIR, { recursive: true });
  if (!fs.existsSync(PLUGINS_DIR)) fs.mkdirSync(PLUGINS_DIR, { recursive: true });
}

function sanitizeTheme(raw, forcedId = null) {
  const id = safeId(forcedId || raw.id || raw.name);
  if (!id) return null;
  return {
    id,
    name: String(raw.name || id).trim().slice(0, 48),
    author: String(raw.author || "Community").trim().slice(0, 40),
    version: String(raw.version || "1.0.0").trim().slice(0, 16),
    description: String(raw.description || "").trim().slice(0, 140),
    colors: {
      bg: isHex(raw.colors?.bg) ? raw.colors.bg : "#09090b",
      surface: isHex(raw.colors?.surface) ? raw.colors.surface : "#111113",
      card: isHex(raw.colors?.card) ? raw.colors.card : "#0d0d0f",
      border: "rgba(255, 255, 255, 0.08)",
      accent: isHex(raw.colors?.accent) ? raw.colors.accent : "#ea580c"
    },
    radius: ALLOWED_RADII.includes(raw.radius) ? raw.radius : "8px"
  };
}

function sanitizeSettingsSchema(schema) {
  if (!Array.isArray(schema)) return [];
  const allowedTypes = ["text", "number", "boolean", "color", "select"];
  return schema
    .filter(s => s && typeof s.key === "string" && allowedTypes.includes(s.type))
    .slice(0, 20)
    .map(s => ({
      key: safeId(s.key),
      label: String(s.label || s.key).trim().slice(0, 40),
      type: s.type,
      default: s.default ?? "",
      options: Array.isArray(s.options) ? s.options.map(o => String(o).slice(0, 40)).slice(0, 12) : undefined
    }));
}

function sanitizePlugin(raw, forcedId = null) {
  const id = safeId(forcedId || raw.id || raw.name);
  if (!id) return null;
  const slot = ALLOWED_SLOTS.includes(raw.slot) ? raw.slot : "dashboard_top";
  const settings = sanitizeSettingsSchema(raw.settings);
  const badge = String(raw.ui?.badge || "PLUGIN").trim().slice(0, 20);
  const message = String(raw.ui?.message || "").trim().slice(0, 200);
  const color = isHex(raw.ui?.color) ? raw.ui.color : "#ea580c";
  return {
    id,
    name: String(raw.name || id).trim().slice(0, 48),
    author: String(raw.author || "Community").trim().slice(0, 40),
    version: String(raw.version || "1.0.0").trim().slice(0, 16),
    description: String(raw.description || "").trim().slice(0, 140),
    enabled: Boolean(raw.enabled),
    slot,
    ui: { badge, message, color },
    settings: settings.length > 0 ? settings : [
      { key: "badge", label: "Badge", type: "text", default: badge },
      { key: "message", label: "Message", type: "text", default: message },
      { key: "color", label: "Couleur", type: "color", default: color },
      { key: "slot", label: "Position", type: "select", options: ALLOWED_SLOTS, default: slot }
    ]
  };
}

function readThemes() {
  ensureDirs();
  const list = [];
  for (const entry of fs.readdirSync(THEMES_DIR)) {
    const full = path.join(THEMES_DIR, entry);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile() && entry.endsWith(".json")) {
        const data = JSON.parse(fs.readFileSync(full, "utf8"));
        if (data && data.id && data.colors) list.push({ ...data, _hasCss: false });
      } else if (stat.isDirectory()) {
        const manifest = path.join(full, "theme.json");
        if (!fs.existsSync(manifest)) continue;
        const data = JSON.parse(fs.readFileSync(manifest, "utf8"));
        if (data && data.id && data.colors) {
          list.push({ ...data, _hasCss: fs.existsSync(path.join(full, "theme.css")) });
        }
      }
    } catch {}
  }
  return list;
}

function readPlugins() {
  ensureDirs();
  const list = [];
  for (const dir of fs.readdirSync(PLUGINS_DIR)) {
    const manifestPath = path.join(PLUGINS_DIR, dir, "plugin.json");
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (data && data.id) list.push(data);
    } catch {}
  }
  return list;
}

module.exports.load = async function (router, db) {
  const adminOnly = (req, res, next) => requireAuth(req, res, next, true, db);
  const AppAPI = getAppAPI();
  const ClientAPI = getClientAPI();

  // ==================== OVERVIEW ====================
  router.get("/admin/overview", adminOnly, async (_req, res) => {
    try {
      const userKeys = await db.list("user-*");
      let totalCoins = 0;
      let bannedCount = 0;
      for (const k of userKeys) {
        const u = await db.get(k);
        if (!u?.id) continue;
        totalCoins += Number((await db.get(`coins-${u.id}`)) || 0);
        if (await db.get(`ban-${u.id}`)) bannedCount++;
      }

      let serversCount = 0;
      try {
        const srvRes = await AppAPI.listServers(1, 100);
        serversCount = srvRes?.data?.length || 0;
      } catch {}

      const afkSessionsObj = (await db.get("afkSessions")) || {};
      const themes = readThemes();
      const plugins = readPlugins();
      const pluginStates = (await db.get("plugins_state")) || {};
      const enabledPlugins = plugins.filter(p => pluginStates[p.id] ?? p.enabled).length;

      res.json({
        users: userKeys.length,
        banned: bannedCount,
        servers: serversCount,
        coins: Number(totalCoins.toFixed(2)),
        afkActive: Object.keys(afkSessionsObj).length,
        themes: themes.length,
        plugins: plugins.length,
        enabledPlugins
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==================== USERS ====================
  router.get("/admin/users-all", adminOnly, async (_req, res) => {
    try {
      const userKeys = await db.list("user-*");
      const users = [];
      for (const k of userKeys) {
        const u = await db.get(k);
        if (!u?.id) continue;
        const coins = Number((await db.get(`coins-${u.id}`)) || 0);
        const pkg = (await db.get(`package-${u.id}`)) || "default";
        const extra = (await db.get(`extra-${u.id}`)) || { ram: 0, disk: 0, cpu: 0, servers: 0 };
        const ban = (await db.get(`ban-${u.id}`)) || null;
        const pteroId = (await db.get(`users-${u.id}`)) || null;
        users.push({
          id: u.id,
          username: u.username,
          email: u.email,
          coins,
          package: pkg,
          extra,
          banned: Boolean(ban),
          banReason: ban?.reason || null,
          pteroId,
          createdAt: u.createdAt || null
        });
      }
      res.json({ users });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post("/admin/user-coins", adminOnly, async (req, res) => {
    const { userId, mode, amount } = req.body || {};
    const num = Number(amount);
    if (!userId || !Number.isFinite(num) || num < 0) {
      return res.status(400).json({ error: "Paramètres invalides." });
    }
    const current = Number((await db.get(`coins-${userId}`)) || 0);
    const next = mode === "add" ? current + num : num;
    await db.set(`coins-${userId}`, next);
    res.json({ ok: true, coins: next });
  });

  router.post("/admin/user-ban", adminOnly, async (req, res) => {
    const { userId, banned, reason } = req.body || {};
    if (!userId) return res.status(400).json({ error: "userId requis." });
    if (userId === req.session.userinfo.id) {
      return res.status(400).json({ error: "Impossible de vous bannir vous-même." });
    }
    if (banned) {
      await db.set(`ban-${userId}`, {
        reason: String(reason || "Suspendu par l'administrateur").slice(0, 200),
        bannedAt: new Date().toISOString()
      });
    } else {
      await db.delete(`ban-${userId}`);
    }
    res.json({ ok: true, banned: Boolean(banned) });
  });

  router.post("/admin/user-delete", adminOnly, async (req, res) => {
    const { userId } = req.body || {};
    if (!userId) return res.status(400).json({ error: "userId requis." });
    if (userId === req.session.userinfo.id) {
      return res.status(400).json({ error: "Impossible de supprimer votre propre compte." });
    }
    const email = await db.get(`userid-${userId}`);
    if (email) {
      const u = await db.get(`user-${email}`);
      if (u?.username) await db.delete(`username-${u.username}`);
      await db.delete(`user-${email}`);
    }
    await db.delete(`userid-${userId}`);
    await db.delete(`coins-${userId}`);
    await db.delete(`package-${userId}`);
    await db.delete(`extra-${userId}`);
    await db.delete(`ban-${userId}`);
    res.json({ ok: true });
  });

  // ==================== SERVERS ====================
  router.get("/admin/servers-all", adminOnly, async (_req, res) => {
    try {
      const list = await AppAPI.listServers(1, 100);
      const raw = list?.data || [];
      const servers = raw.map(s => {
        const a = s.attributes || {};
        return {
          id: a.id,
          identifier: a.identifier,
          name: a.name,
          ownerId: a.user,
          suspended: Boolean(a.suspended),
          memory: a.limits?.memory || 0,
          disk: a.limits?.disk || 0,
          cpu: a.limits?.cpu || 0
        };
      });
      res.json({ servers });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post("/admin/server/:id/action", adminOnly, async (req, res) => {
    const serverId = req.params.id;
    const { action, numericId } = req.body || {};
    try {
      if (action === "suspend") {
        await AppAPI.suspendServer(numericId || serverId);
      } else if (action === "unsuspend") {
        await AppAPI.unsuspendServer(numericId || serverId);
      } else if (action === "delete") {
        await AppAPI.deleteServer(numericId || serverId, true);
      } else if (["start", "stop", "restart", "kill"].includes(action)) {
        await ClientAPI.executePowerAction(serverId, action);
      } else {
        return res.status(400).json({ error: "Action inconnue." });
      }
      res.json({ ok: true, action });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==================== AFK & ECONOMY ====================
  router.get("/admin/afk-settings", adminOnly, async (_req, res) => {
    const settings = loadConfig("./config.toml");
    const saved = (await db.get("afk_settings")) || {
      enabled: Boolean(settings.api?.afk?.enabled),
      coins: Number(settings.api?.afk?.coins ?? 1),
      every: Number(settings.api?.afk?.every ?? 60),
      daily: Number(settings.api?.client?.coins?.daily?.amount ?? 150)
    };
    const sessions = (await db.get("afkSessions")) || {};
    res.json({ settings: saved, activeSessions: Object.keys(sessions).length });
  });

  router.post("/admin/afk-settings", adminOnly, async (req, res) => {
    const { enabled, coins, every, daily } = req.body || {};
    const saved = {
      enabled: Boolean(enabled),
      coins: Math.max(0, Math.min(10000, Number(coins) || 0)),
      every: Math.max(10, Math.min(3600, Number(every) || 60)),
      daily: Math.max(0, Math.min(100000, Number(daily) || 0))
    };
    await db.set("afk_settings", saved);
    res.json({ ok: true, settings: saved });
  });

  router.post("/admin/afk-clear", adminOnly, async (_req, res) => {
    await db.set("afkSessions", {});
    const keys = await db.list("afk_session-*");
    for (const k of keys) await db.delete(k);
    res.json({ ok: true, cleared: keys.length });
  });

  // ==================== BRANDING ====================
  router.post("/admin/branding", adminOnly, async (req, res) => {
    const { name, logoUrl, currency, accentColor } = req.body || {};
    const cleanLogo = String(logoUrl || "").trim();
    if (!isSafeHttpUrl(cleanLogo)) {
      return res.status(400).json({ error: "URL logo invalide (http:// ou https://)." });
    }
    const current = (await db.get("panel_branding")) || {};
    const next = {
      ...current,
      name: String(name || current.name || "Heliactyl Next").trim().slice(0, 48),
      logoUrl: cleanLogo,
      currency: String(currency || current.currency || "HCoins").trim().slice(0, 20),
      accentColor: isHex(accentColor) ? accentColor : (current.accentColor || "#ea580c")
    };
    await db.set("panel_branding", next);
    res.json({ ok: true, branding: next });
  });

  // ==================== EXTENSIONS OVERVIEW ====================
  router.get("/admin/extensions", adminOnly, async (_req, res) => {
    const themes = readThemes();
    const plugins = readPlugins();
    const activeThemeId = (await db.get("active_theme_id")) || "velt-obsidian";
    const pluginStates = (await db.get("plugins_state")) || {};
    const branding = (await db.get("panel_branding")) || null;
    const hydratedPlugins = [];
    for (const p of plugins) {
      const cfg = (await db.get(`plugin_config-${p.id}`)) || {};
      hydratedPlugins.push({
        ...p,
        enabled: pluginStates[p.id] ?? Boolean(p.enabled),
        config: cfg
      });
    }
    const hydratedThemes = [];
    for (const t of themes) {
      const cfg = (await db.get(`theme_config-${t.id}`)) || {};
      hydratedThemes.push({ ...t, config: cfg });
    }
    res.json({
      themes: hydratedThemes,
      activeThemeId,
      branding,
      plugins: hydratedPlugins
    });
  });

  // ==================== THEMES CRUD + IMPORT/EXPORT ====================
  router.post("/admin/themes/config", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    const theme = readThemes().find(t => t.id === id);
    if (!theme) return res.status(404).json({ error: "Thème introuvable." });
    const raw = req.body?.config && typeof req.body.config === "object" ? req.body.config : {};
    const safeVal = (v, max = 220) => String(v ?? "").replace(/[;{}<>]/g, "").trim().slice(0, max);
    const cfg = {};
    if (raw.blur !== undefined) cfg.blur = safeVal(raw.blur, 16);
    if (raw.opacity !== undefined) cfg.opacity = safeVal(raw.opacity, 10);
    if (raw.glow !== undefined) cfg.glow = safeVal(raw.glow, 10);
    if (raw.saturate !== undefined) cfg.saturate = safeVal(raw.saturate, 12);
    if (raw.wallpaper !== undefined) {
      const w = safeVal(raw.wallpaper, 260);
      cfg.wallpaper = (!w || isSafeHttpUrl(w)) ? w : "";
    }
    await db.set(`theme_config-${id}`, cfg);
    res.json({ ok: true, id, config: cfg });
  });

  router.post("/admin/themes/apply", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    const theme = readThemes().find(t => t.id === id);
    if (!theme) return res.status(404).json({ error: "Thème introuvable." });
    await db.set("active_theme_id", id);
    await db.set("active_theme", theme);
    const branding = (await db.get("panel_branding")) || {};
    await db.set("panel_branding", {
      ...branding,
      accentColor: isHex(theme.colors?.accent) ? theme.colors.accent : "#ea580c"
    });
    res.json({ ok: true, theme });
  });

  router.post("/admin/themes/create", adminOnly, async (req, res) => {
    const theme = sanitizeTheme(req.body || {});
    if (!theme) return res.status(400).json({ error: "ID de thème invalide." });
    ensureDirs();
    fs.writeFileSync(path.join(THEMES_DIR, `${theme.id}.json`), JSON.stringify(theme, null, 2), "utf8");
    res.status(201).json({ ok: true, theme });
  });

  router.post("/admin/themes/update", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    if (!id) return res.status(400).json({ error: "ID invalide." });
    const themePath = path.join(THEMES_DIR, `${id}.json`);
    if (!fs.existsSync(themePath)) return res.status(404).json({ error: "Thème introuvable." });
    const theme = sanitizeTheme(req.body, id);
    fs.writeFileSync(themePath, JSON.stringify(theme, null, 2), "utf8");
    const activeThemeId = await db.get("active_theme_id");
    if (activeThemeId === id) {
      await db.set("active_theme", theme);
      const branding = (await db.get("panel_branding")) || {};
      await db.set("panel_branding", { ...branding, accentColor: theme.colors.accent });
    }
    res.json({ ok: true, theme });
  });

  router.post("/admin/themes/delete", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    if (!id || id === "velt-obsidian") {
      return res.status(400).json({ error: "Le thème par défaut ne peut pas être supprimé." });
    }
    const themePath = path.join(THEMES_DIR, `${id}.json`);
    if (fs.existsSync(themePath)) fs.unlinkSync(themePath);
    const activeThemeId = await db.get("active_theme_id");
    if (activeThemeId === id) {
      await db.set("active_theme_id", "velt-obsidian");
      const fallback = readThemes().find(t => t.id === "velt-obsidian") || null;
      await db.set("active_theme", fallback);
    }
    res.json({ ok: true });
  });

  router.post("/admin/themes/import", adminOnly, async (req, res) => {
    try {
      const parsed = typeof req.body?.json === "string" ? JSON.parse(req.body.json) : req.body;
      const theme = sanitizeTheme(parsed || {});
      if (!theme) return res.status(400).json({ error: "JSON de thème invalide." });
      ensureDirs();
      fs.writeFileSync(path.join(THEMES_DIR, `${theme.id}.json`), JSON.stringify(theme, null, 2), "utf8");
      res.status(201).json({ ok: true, theme });
    } catch {
      res.status(400).json({ error: "JSON invalide." });
    }
  });

  router.get("/admin/themes/:id/export", adminOnly, (req, res) => {
    const id = safeId(req.params.id);
    const theme = readThemes().find(t => t.id === id);
    if (!theme) return res.status(404).json({ error: "Thème introuvable." });
    res.setHeader("Content-Disposition", `attachment; filename="${id}.json"`);
    res.json(theme);
  });

  // ==================== PLUGINS CRUD + SETTINGS + IMPORT/EXPORT ====================
  router.post("/admin/plugins/toggle", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    const enabled = Boolean(req.body?.enabled);
    const plugin = readPlugins().find(p => p.id === id);
    if (!plugin) return res.status(404).json({ error: "Plugin introuvable." });
    const states = (await db.get("plugins_state")) || {};
    states[id] = enabled;
    await db.set("plugins_state", states);
    res.json({ ok: true, id, enabled });
  });

  router.post("/admin/plugins/config", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    const plugin = readPlugins().find(p => p.id === id);
    if (!plugin) return res.status(404).json({ error: "Plugin introuvable." });
    const rawCfg = req.body?.config || {};
    const cleanCfg = {};
    const schema = Array.isArray(plugin.settings) ? plugin.settings : [];
    for (const field of schema) {
      const val = rawCfg[field.key];
      if (val === undefined) continue;
      if (field.type === "boolean") cleanCfg[field.key] = Boolean(val);
      else if (field.type === "number") cleanCfg[field.key] = Number(val) || 0;
      else if (field.type === "color") cleanCfg[field.key] = isHex(val) ? val : field.default;
      else if (field.type === "select") cleanCfg[field.key] = (field.options || []).includes(val) ? val : field.default;
      else cleanCfg[field.key] = String(val).slice(0, 200);
    }
    await db.set(`plugin_config-${id}`, cleanCfg);
    res.json({ ok: true, id, config: cleanCfg });
  });

  router.post("/admin/plugins/create", adminOnly, async (req, res) => {
    const plugin = sanitizePlugin(req.body || {});
    if (!plugin) return res.status(400).json({ error: "ID de plugin invalide." });
    const pluginDir = path.join(PLUGINS_DIR, plugin.id);
    fs.mkdirSync(pluginDir, { recursive: true });
    fs.writeFileSync(path.join(pluginDir, "plugin.json"), JSON.stringify(plugin, null, 2), "utf8");
    const states = (await db.get("plugins_state")) || {};
    states[plugin.id] = true;
    await db.set("plugins_state", states);
    res.status(201).json({ ok: true, plugin });
  });

  router.post("/admin/plugins/import", adminOnly, async (req, res) => {
    try {
      const parsed = typeof req.body?.json === "string" ? JSON.parse(req.body.json) : req.body;
      const plugin = sanitizePlugin(parsed || {});
      if (!plugin) return res.status(400).json({ error: "JSON de plugin invalide." });
      const pluginDir = path.join(PLUGINS_DIR, plugin.id);
      fs.mkdirSync(pluginDir, { recursive: true });
      fs.writeFileSync(path.join(pluginDir, "plugin.json"), JSON.stringify(plugin, null, 2), "utf8");
      const states = (await db.get("plugins_state")) || {};
      states[plugin.id] = Boolean(plugin.enabled);
      await db.set("plugins_state", states);
      res.status(201).json({ ok: true, plugin });
    } catch {
      res.status(400).json({ error: "JSON invalide." });
    }
  });

  router.post("/admin/plugins/delete", adminOnly, async (req, res) => {
    const id = safeId(req.body?.id);
    if (!id) return res.status(400).json({ error: "ID invalide." });
    const pluginDir = path.join(PLUGINS_DIR, id);
    if (fs.existsSync(pluginDir)) fs.rmSync(pluginDir, { recursive: true, force: true });
    const states = (await db.get("plugins_state")) || {};
    delete states[id];
    await db.set("plugins_state", states);
    await db.delete(`plugin_config-${id}`);
    res.json({ ok: true });
  });

  router.get("/admin/plugins/:id/export", adminOnly, (req, res) => {
    const id = safeId(req.params.id);
    const plugin = readPlugins().find(p => p.id === id);
    if (!plugin) return res.status(404).json({ error: "Plugin introuvable." });
    res.setHeader("Content-Disposition", `attachment; filename="${id}-plugin.json"`);
    res.json(plugin);
  });
};
