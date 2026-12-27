# Extensions & Thèmes (style Blueprint / Pelican / Pterodactyl v2)

Architecture complète pour créer des **thèmes CSS** et des **plugins full-stack** (routes backend, pages, navigation, CSS, JS, paramètres).

## 1. Thèmes (`extensions/themes/<id>/`)

Deux formats acceptés :
- Simple : `extensions/themes/<id>.json`
- Complet : `extensions/themes/<id>/theme.json` + **`theme.css`** (injecté automatiquement sur tout le panel via `/api/extensions/theme.css`).

```json
{
  "id": "mon-theme",
  "name": "Mon Thème",
  "author": "Pseudo",
  "version": "1.0.0",
  "colors": { "bg": "#09090b", "surface": "#111113", "card": "#0d0d0f", "accent": "#ea580c" },
  "radius": "8px"
}
```

## 2. Plugins (`extensions/plugins/<id>/`)

Un plugin peut contenir :
- **`plugin.json`** (obligatoire) : manifeste, `navItem`, `slot`, `settings`.
- **`style.css`** (optionnel) : CSS chargé sur tout le panel (`/api/extensions/plugins.css`).
- **`client.js`** (optionnel) : script front chargé quand le plugin est `ON` (`/api/extensions/plugins.js`, config dans `window.__EXT_CONFIG__["<id>"]`).
- **`routes.js`** (optionnel) : routes Express montées sous **`/api/ext/<id>/*`** (reçoit `{ db, pluginId, getConfig, setConfig }`).
- **`page.ejs`** (optionnel) : page accessible sur **`/ext/<id>`**.

Voir l'exemple complet dans **`extensions/plugins/status-widget/`**.

> Les plugins contenant `routes.js` ou `client.js` exécutent du code de confiance : n'installez que des plugins dont vous avez vérifié la source.
