/**
 *      __         ___            __        __
 *     / /_  ___  / (_)___ ______/ /___  __/ /
 *    / __ \/ _ \/ / / __ `/ ___/ __/ / / / /
 *   / / / /  __/ / / /_/ / /__/ /_/ /_/ / /
 *  /_/ /_/\___/_/_/\__,_/\___/\__/\__, /_/
 *                               /____/
 *
 *   First-Run Setup Wizard Module (Altare Edition)
 */

const heliactylModule = {
  name: "Setup Wizard Module",
  target_platform: "3.2.1-beta.1"
};
module.exports.heliactylModule = heliactylModule;

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { v4: uuidv4 } = require("uuid");
const { getAppAPI, resetInstances } = require("../handlers/pterodactylSingleton.js");

const CONFIG_PATH = path.resolve("./config.toml");

function updateTomlKey(content, key, value, sectionHeader = null) {
  const escaped = typeof value === "string"
    ? `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
    : String(value);

  if (!sectionHeader) {
    const rootRegex = new RegExp(`^(${key}\\s*=\\s*).*$`, "m");
    if (rootRegex.test(content)) {
      return content.replace(rootRegex, `$1${escaped}`);
    }
    return `${key} = ${escaped}\n${content}`;
  }

  const lines = content.split("\n");
  let inSection = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("[")) {
      inSection = trimmed === `[${sectionHeader}]`;
      continue;
    }
    if (inSection && new RegExp(`^${key}\\s*=`).test(trimmed)) {
      lines[i] = lines[i].replace(new RegExp(`^(\\s*${key}\\s*=\\s*).*$`), `$1${escaped}`);
      return lines.join("\n");
    }
  }
  return content;
}

let setupInProgress = false;

function isSafeHttpUrl(url) {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports.load = async function (router, db) {
  // Check setup status
  router.get("/setup/status", async (_req, res) => {
    try {
      const completed = Boolean(await db.get("setup_completed"));
      const branding = (await db.get("panel_branding")) || null;
      res.json({ completed, branding });
    } catch (err) {
      res.status(500).json({ error: "Impossible de vérifier l'état de configuration." });
    }
  });

  // Complete first-run setup
  router.post("/setup/complete", async (req, res) => {
    if (setupInProgress) {
      return res.status(409).json({ error: "Configuration déjà en cours, veuillez patienter." });
    }
    setupInProgress = true;
    try {
      const alreadyDone = Boolean(await db.get("setup_completed"));
      if (alreadyDone) {
        return res.status(403).json({ error: "La configuration initiale a déjà été effectuée." });
      }

      const {
        panelName,
        panelTagline,
        logoUrl,
        accentColor,
        currency,
        timezone,
        defaultLocale,
        websiteDomain,
        adminUsername,
        adminEmail,
        adminPassword,
        pteroMode,
        pteroDomain,
        pteroKey,
        pteroClientKey
      } = req.body || {};

      // Validate required admin fields
      if (!panelName || !adminUsername || !adminEmail || !adminPassword) {
        return res.status(400).json({ error: "Veuillez remplir le nom du panel et tous les champs du compte administrateur." });
      }

      if (typeof panelName !== "string" || typeof adminUsername !== "string" || typeof adminEmail !== "string" || typeof adminPassword !== "string") {
        return res.status(400).json({ error: "Format de données invalide." });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(adminEmail.trim())) {
        return res.status(400).json({ error: "Adresse email administrateur invalide." });
      }

      if (
        adminPassword.length < 12 ||
        !/[A-Z]/.test(adminPassword) ||
        !/[a-z]/.test(adminPassword) ||
        !/[0-9]/.test(adminPassword) ||
        !/[^A-Za-z0-9]/.test(adminPassword)
      ) {
        return res.status(400).json({
          error: "Le mot de passe admin doit faire au moins 12 caractères avec majuscule, minuscule, chiffre et caractère spécial."
        });
      }

      const cleanColor = /^#[0-9a-fA-F]{6}$/.test(accentColor || "") ? accentColor : "#ea580c";
      const cleanCurrency = String(currency || "HCoins").trim().slice(0, 20);
      const cleanDomain = String(websiteDomain || `${req.protocol}://${req.get("host")}`).trim().replace(/\/+$/, "");
      const cleanLogo = String(logoUrl || "").trim();

      if (!isSafeHttpUrl(cleanLogo) || !isSafeHttpUrl(cleanDomain)) {
        return res.status(400).json({ error: "Les URLs (logo / domaine) doivent commencer par http:// ou https://." });
      }

      const useDemo = pteroMode !== "real";
      const cleanPteroDomain = useDemo
        ? "http://127.0.0.1:8081"
        : String(pteroDomain || "").trim().replace(/\/+$/, "");

      if (!useDemo && (!cleanPteroDomain || !isSafeHttpUrl(cleanPteroDomain) || !pteroKey || !pteroClientKey)) {
        return res.status(400).json({
          error: "En mode Pterodactyl réel, renseignez une URL http(s) valide, la clé Application (ptla_) et la clé Client (ptlc_)."
        });
      }

      // 1. Update config.toml safely
      if (fs.existsSync(CONFIG_PATH)) {
        let toml = fs.readFileSync(CONFIG_PATH, "utf8");
        toml = updateTomlKey(toml, "name", panelName.trim());
        toml = updateTomlKey(toml, "timezone", timezone || "Europe/Paris");
        toml = updateTomlKey(toml, "domain", cleanDomain, "website");
        toml = updateTomlKey(toml, "currency", cleanCurrency, "website");
        toml = updateTomlKey(toml, "secret", crypto.randomBytes(32).toString("hex"), "website");
        toml = updateTomlKey(toml, "link", cleanDomain, "api.client.oauth2");
        toml = updateTomlKey(toml, "domain", cleanPteroDomain, "pterodactyl");
        if (!useDemo) {
          toml = updateTomlKey(toml, "key", pteroKey.trim(), "pterodactyl");
          toml = updateTomlKey(toml, "client_key", pteroClientKey.trim(), "pterodactyl");
        } else {
          toml = updateTomlKey(toml, "key", "DEMO_LOCAL_MOCK_APP_KEY", "pterodactyl");
          toml = updateTomlKey(toml, "client_key", "DEMO_LOCAL_MOCK_CLIENT_KEY", "pterodactyl");
        }
        fs.writeFileSync(CONFIG_PATH, toml, "utf8");
        // Clear require cache for config.js reload on next call
        try {
          resetInstances();
        } catch {}
      }

      // 2. Save branding in SQLite
      const branding = {
        name: panelName.trim(),
        tagline: (panelTagline || "").trim(),
        logoUrl: cleanLogo,
        accentColor: cleanColor,
        currency: cleanCurrency,
        timezone: timezone || "Europe/Paris",
        defaultLocale: defaultLocale || "fr",
        mode: useDemo ? "demo" : "real",
        configuredAt: new Date().toISOString()
      };
      await db.set("panel_branding", branding);

      // 3. Create administrator account
      const userId = uuidv4();
      const hashedPassword = await bcrypt.hash(adminPassword, 12);
      const email = String(adminEmail).trim().toLowerCase();
      const username = String(adminUsername).trim();

      await db.set(`user-${email}`, {
        id: userId,
        username,
        email,
        password: hashedPassword,
        isAdmin: true,
        createdAt: new Date().toISOString()
      });
      await db.set(`userid-${userId}`, email);
      await db.set(`username-${username}`, userId);
      await db.set(`coins-${userId}`, 5000);
      await db.set(`package-${userId}`, "2");
      await db.set(`extra-${userId}`, { ram: 8192, disk: 30720, cpu: 350, servers: 4 });

      // Attempt to link/create Pterodactyl admin user (non-blocking fallback if demo mock isn't running)
      let pteroAttrs = {
        id: 1,
        username,
        email,
        root_admin: true,
        relationships: { servers: { object: "list", data: [] } }
      };

      try {
        const AppAPI = getAppAPI();
        const created = await AppAPI.createUser({
          username: username.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32) || "admin",
          email,
          first_name: username,
          last_name: "Admin",
          password: adminPassword,
          root_admin: true
        });
        if (created?.attributes?.id) {
          pteroAttrs = created.attributes;
        }
      } catch (_err) {
        // Fallback ID 1 when running without live Pterodactyl / mock yet
      }

      const pteroId = pteroAttrs.id || 1;
      const userList = (await db.get("users")) || [];
      if (!userList.includes(pteroId)) {
        userList.push(pteroId);
        await db.set("users", userList);
      }
      await db.set(`users-${userId}`, pteroId);

      // 4. Mark setup as completed
      await db.set("setup_completed", true);

      // 5. Log in the newly created admin immediately
      req.session.userinfo = {
        id: userId,
        username,
        email,
        global_name: username
      };
      req.session.pterodactyl = pteroAttrs;

      req.session.save(() => {
        res.status(200).json({
          message: "Configuration terminée avec succès !",
          redirect: "/dashboard",
          branding
        });
      });
    } catch (err) {
      console.error("[SETUP] Error completing setup:", err);
      res.status(500).json({ error: err.message || "Erreur lors de la configuration initiale." });
    } finally {
      setupInProgress = false;
    }
  });
};
