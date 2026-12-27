/**
 * Velt v2 Client Features API
 * Per-user preferences, favorites, server notes, tags, command snippets,
 * activity log, dynamic notifications, JSON export/import, and live ping.
 */

const heliactylModule = {
  name: "Velt v2 Client Module",
  target_platform: "3.2.1-beta.1"
};
module.exports.heliactylModule = heliactylModule;

function ensureAuth(req, res, next) {
  if (!req.session || !req.session.userinfo || !req.session.userinfo.id) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  next();
}

const DEFAULT_PREFS = {
  accentColor: "",
  radius: "",
  density: "normal",
  consoleFontSize: 12,
  reducedMotion: false,
  subtleGrid: false,
  viewMode: "grid",
  autoScrollLogs: true,
  showClock: true
};

const ALLOWED_DENSITIES = ["compact", "normal", "spacious"];
const ALLOWED_RADII = ["", "0px", "4px", "6px", "8px", "10px", "12px"];
const ALLOWED_VIEWS = ["grid", "list"];

function isHex(v) {
  return !v || /^#[0-9a-fA-F]{6}$/.test(String(v));
}

function getUserId(req) {
  return req.session?.userinfo?.id ? String(req.session.userinfo.id) : null;
}

function sanitizePrefs(raw = {}) {
  const accent = isHex(raw.accentColor) ? String(raw.accentColor || "") : "";
  const radius = ALLOWED_RADII.includes(String(raw.radius || "")) ? String(raw.radius || "") : "";
  const density = ALLOWED_DENSITIES.includes(raw.density) ? raw.density : "normal";
  const viewMode = ALLOWED_VIEWS.includes(raw.viewMode) ? raw.viewMode : "grid";
  const fontSizeNum = Number(raw.consoleFontSize);
  const consoleFontSize = Number.isFinite(fontSizeNum)
    ? Math.min(16, Math.max(10, Math.round(fontSizeNum)))
    : 12;

  return {
    accentColor: accent,
    radius,
    density,
    consoleFontSize,
    reducedMotion: Boolean(raw.reducedMotion),
    subtleGrid: Boolean(raw.subtleGrid),
    viewMode,
    autoScrollLogs: raw.autoScrollLogs !== undefined ? Boolean(raw.autoScrollLogs) : true,
    showClock: raw.showClock !== undefined ? Boolean(raw.showClock) : true
  };
}

function cleanStr(val, max = 120) {
  return String(val ?? "").replace(/[<>]/g, "").trim().slice(0, max);
}

module.exports.load = async function (app, db) {
  const keyFor = (uid, suffix) => `velt_v2_${suffix}_${uid}`;

  async function readUserData(uid) {
    const [prefs, favorites, notes, tags, snippets, activity, notifReadAt] = await Promise.all([
      db.get(keyFor(uid, "prefs")),
      db.get(keyFor(uid, "favorites")),
      db.get(keyFor(uid, "notes")),
      db.get(keyFor(uid, "tags")),
      db.get(keyFor(uid, "snippets")),
      db.get(keyFor(uid, "activity")),
      db.get(keyFor(uid, "notif_read"))
    ]);
    return {
      prefs: { ...DEFAULT_PREFS, ...(prefs || {}) },
      favorites: Array.isArray(favorites) ? favorites : [],
      notes: notes && typeof notes === "object" ? notes : {},
      tags: tags && typeof tags === "object" ? tags : {},
      snippets: Array.isArray(snippets) ? snippets : [
        { id: "s-list", label: "Joueurs en ligne", cmd: "list" },
        { id: "s-tps", label: "Vérifier TPS", cmd: "tps" },
        { id: "s-save", label: "Sauvegarder", cmd: "save-all" }
      ],
      activity: Array.isArray(activity) ? activity : [],
      notifReadAt: Number(notifReadAt || 0)
    };
  }

  async function pushActivity(uid, type, message) {
    try {
      const current = (await db.get(keyFor(uid, "activity"))) || [];
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: cleanStr(type, 24) || "info",
        message: cleanStr(message, 140),
        at: Date.now()
      };
      const next = [entry, ...(Array.isArray(current) ? current : [])].slice(0, 40);
      await db.set(keyFor(uid, "activity"), next);
      return next;
    } catch {
      return [];
    }
  }

  // 1. Live ping & runtime health
  app.get("/v2/ping", (req, res) => {
    const mem = process.memoryUsage();
    res.json({
      ok: true,
      ts: Date.now(),
      uptimeSec: Math.floor(process.uptime()),
      rssMb: Math.round(mem.rss / 1024 / 1024),
      version: "2.0.0"
    });
  });

  // 2. Full client state bundle
  app.get("/v2/state", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized" });
    const data = await readUserData(uid);
    res.json({ ok: true, ...data });
  });

  // 3. Preferences GET / POST
  app.get("/v2/prefs", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const prefs = await db.get(keyFor(uid, "prefs"));
    res.json({ ok: true, prefs: { ...DEFAULT_PREFS, ...(prefs || {}) } });
  });

  app.post("/v2/prefs", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const existing = (await db.get(keyFor(uid, "prefs"))) || {};
    const merged = sanitizePrefs({ ...DEFAULT_PREFS, ...existing, ...(req.body || {}) });
    await db.set(keyFor(uid, "prefs"), merged);
    await pushActivity(uid, "theme", "Préférences d'interface mises à jour");
    res.json({ ok: true, prefs: merged });
  });

  // 4. Server Favorites toggle
  app.post("/v2/favorites/toggle", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const serverId = cleanStr(req.body?.serverId, 64);
    if (!serverId) return res.status(400).json({ error: "serverId requis" });
    let favs = (await db.get(keyFor(uid, "favorites"))) || [];
    if (!Array.isArray(favs)) favs = [];
    const idx = favs.indexOf(serverId);
    let added = false;
    if (idx >= 0) {
      favs.splice(idx, 1);
    } else {
      favs.unshift(serverId);
      favs = favs.slice(0, 50);
      added = true;
    }
    await db.set(keyFor(uid, "favorites"), favs);
    await pushActivity(uid, "favorite", added ? `Serveur épinglé (${serverId.slice(0, 8)})` : `Serveur désépinglé (${serverId.slice(0, 8)})`);
    res.json({ ok: true, favorites: favs, added });
  });

  // 5. Private server notes
  app.post("/v2/server-notes", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const serverId = cleanStr(req.body?.serverId, 64);
    const note = String(req.body?.note ?? "").slice(0, 4000);
    if (!serverId) return res.status(400).json({ error: "serverId requis" });
    const notes = ((await db.get(keyFor(uid, "notes"))) || {});
    if (note.trim()) {
      notes[serverId] = { text: note, updatedAt: Date.now() };
    } else {
      delete notes[serverId];
    }
    await db.set(keyFor(uid, "notes"), notes);
    await pushActivity(uid, "note", `Note serveur enregistrée (${serverId.slice(0, 8)})`);
    res.json({ ok: true, note: notes[serverId] || null });
  });

  // 6. Server custom tags
  app.post("/v2/server-tags", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const serverId = cleanStr(req.body?.serverId, 64);
    if (!serverId) return res.status(400).json({ error: "serverId requis" });
    const rawTags = Array.isArray(req.body?.tags) ? req.body.tags : [];
    const cleaned = [...new Set(rawTags.map((t) => cleanStr(t, 20)).filter(Boolean))].slice(0, 6);
    const tagsMap = (await db.get(keyFor(uid, "tags"))) || {};
    if (cleaned.length) tagsMap[serverId] = cleaned;
    else delete tagsMap[serverId];
    await db.set(keyFor(uid, "tags"), tagsMap);
    res.json({ ok: true, tags: cleaned });
  });

  // 7. Command Snippets CRUD
  app.get("/v2/snippets", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const data = await readUserData(uid);
    res.json({ ok: true, snippets: data.snippets });
  });

  app.post("/v2/snippets", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const label = cleanStr(req.body?.label, 36);
    const cmd = String(req.body?.cmd || "").trim().slice(0, 200);
    if (!label || !cmd) return res.status(400).json({ error: "Nom et commande requis" });
    const data = await readUserData(uid);
    const item = { id: `s-${Date.now()}`, label, cmd };
    const next = [item, ...data.snippets].slice(0, 30);
    await db.set(keyFor(uid, "snippets"), next);
    await pushActivity(uid, "snippet", `Snippet ajouté : ${label}`);
    res.json({ ok: true, snippet: item, snippets: next });
  });

  app.delete("/v2/snippets/:id", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const id = cleanStr(req.params.id, 48);
    const data = await readUserData(uid);
    const next = data.snippets.filter((s) => s.id !== id);
    await db.set(keyFor(uid, "snippets"), next);
    res.json({ ok: true, snippets: next });
  });

  // 8. Activity Log
  app.get("/v2/activity", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const activity = (await db.get(keyFor(uid, "activity"))) || [];
    res.json({ ok: true, activity: Array.isArray(activity) ? activity : [] });
  });

  app.post("/v2/activity", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const type = cleanStr(req.body?.type, 24);
    const message = cleanStr(req.body?.message, 140);
    if (!message) return res.status(400).json({ error: "message requis" });
    const activity = await pushActivity(uid, type, message);
    res.json({ ok: true, activity });
  });

  // 9. Notifications (dynamic + read-all)
  app.get("/v2/notifications", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const data = await readUserData(uid);
    const base = [
      { id: "n-v2", title: "Velt v2 actif", body: "Palette Ctrl+K, thèmes perso, favoris & snippets prêts.", at: Date.now() - 600000 },
      { id: "n-env", title: "Environnement synchronisé", body: "Préférences enregistrées sur votre compte.", at: Date.now() - 1800000 }
    ];
    const items = base.map((n) => ({ ...n, read: n.at <= data.notifReadAt }));
    const unread = items.filter((n) => !n.read).length;
    res.json({ ok: true, items, unread });
  });

  app.post("/v2/notifications/read-all", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    await db.set(keyFor(uid, "notif_read"), Date.now());
    res.json({ ok: true, unread: 0 });
  });

  // 10. Export / Import / Reset client customization
  app.get("/v2/export", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const data = await readUserData(uid);
    res.setHeader("Content-Disposition", 'attachment; filename="velt-v2-profile.json"');
    res.json({
      veltVersion: "2.0.0",
      exportedAt: new Date().toISOString(),
      prefs: data.prefs,
      favorites: data.favorites,
      notes: data.notes,
      tags: data.tags,
      snippets: data.snippets
    });
  });

  app.post("/v2/import", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    const body = req.body || {};
    if (body.prefs && typeof body.prefs === "object") {
      await db.set(keyFor(uid, "prefs"), sanitizePrefs(body.prefs));
    }
    if (Array.isArray(body.favorites)) {
      await db.set(keyFor(uid, "favorites"), body.favorites.map((x) => cleanStr(x, 64)).filter(Boolean).slice(0, 50));
    }
    if (Array.isArray(body.snippets)) {
      const cleaned = body.snippets
        .map((s) => ({
          id: cleanStr(s?.id || `s-${Date.now()}`, 48),
          label: cleanStr(s?.label, 36),
          cmd: String(s?.cmd || "").trim().slice(0, 200)
        }))
        .filter((s) => s.label && s.cmd)
        .slice(0, 30);
      await db.set(keyFor(uid, "snippets"), cleaned);
    }
    if (body.tags && typeof body.tags === "object" && !Array.isArray(body.tags)) {
      const cleanTags = {};
      for (const [k, v] of Object.entries(body.tags).slice(0, 50)) {
        const sk = cleanStr(k, 64);
        if (!sk || !Array.isArray(v)) continue;
        const arr = [...new Set(v.map((t) => cleanStr(t, 20)).filter(Boolean))].slice(0, 6);
        if (arr.length) cleanTags[sk] = arr;
      }
      await db.set(keyFor(uid, "tags"), cleanTags);
    }
    await pushActivity(uid, "import", "Configuration client Velt importée");
    const data = await readUserData(uid);
    res.json({ ok: true, ...data });
  });

  app.post("/v2/reset", ensureAuth, async (req, res) => {
    const uid = getUserId(req);
    await db.set(keyFor(uid, "prefs"), DEFAULT_PREFS);
    await pushActivity(uid, "reset", "Apparence réinitialisée par défaut");
    res.json({ ok: true, prefs: DEFAULT_PREFS });
  });
};
