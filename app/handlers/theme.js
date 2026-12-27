const fs = require('fs').promises;
const path = require('path');
const loadConfig = require('./config.js');
const settings = loadConfig("./config.toml");

const PAGES_PATH = path.join(__dirname, '..', 'views', 'pages.json');

/**
 * Renders data for the theme.
 * @param {Object} req - The request object.
 * @param {Object} theme - The theme object.
 * @returns {Promise<Object>} The rendered data.
 */
async function renderData(req, theme, db) {
  let userinfo = req.session.userinfo;
  let userId = userinfo ? userinfo.id : null;
  let packageId = userId ? await db.get("package-" + userId) || settings.api.client.packages.default : null;
  let extraresources = userId ? await db.get("extra-" + userId) || { ram: 0, disk: 0, cpu: 0, servers: 0 } : null;
  let coins = settings.api.client.coins.enabled && userId ? await db.get("coins-" + userId) || 0 : null;
  let plesk = userId ? await db.get("plesk-" + userId) || null : null;
  let branding = (await db.get("panel_branding")) || null;
  let activeTheme = (await db.get("active_theme")) || null;
  let activePlugins = [];
  try {
    const fsSync = require('fs');
    const pluginsDir = path.resolve('./extensions/plugins');
    const states = (await db.get("plugins_state")) || {};
    if (fsSync.existsSync(pluginsDir)) {
      for (const dir of fsSync.readdirSync(pluginsDir)) {
        const mPath = path.join(pluginsDir, dir, 'plugin.json');
        if (!fsSync.existsSync(mPath)) continue;
        const p = JSON.parse(fsSync.readFileSync(mPath, 'utf8'));
        if (p && p.id && (states[p.id] ?? p.enabled)) {
          const cfg = (await db.get(`plugin_config-${p.id}`)) || {};
          const mergedUi = {
            badge: cfg.badge ?? p.ui?.badge ?? 'PLUGIN',
            message: cfg.message ?? p.ui?.message ?? '',
            color: cfg.color ?? p.ui?.color ?? '#ea580c'
          };
          activePlugins.push({
            ...p,
            slot: cfg.slot ?? p.slot ?? 'dashboard_top',
            ui: mergedUi,
            config: cfg
          });
        }
      }
    }
  } catch {}

  let renderdata = {
    req,
    settings,
    branding,
    activeTheme,
    activePlugins,
    userinfo,
    packagename: packageId,
    extraresources,
    packages: userId ? settings.api.client.packages.list[packageId] : null,
    coins,
    plesk,
    pterodactyl: req.session.pterodactyl,
    extra: theme.settings.variables,
    proxmoxEnabled: settings.website?.vps_enabled || false,
    db
  };

  return renderdata;
}

async function getPages() {
    try {
        const data = await fs.readFile(PAGES_PATH, 'utf-8');
        return {
            settings: JSON.parse(data)
        };
    } catch (error) {
        if (error.code === 'ENOENT') {
            return { settings: [] };
        }
        throw error;
    }
};

module.exports = {
    renderData,
    getPages
};