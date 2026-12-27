# Extensions communautaires (Thèmes & Plugins)

Tout se gère depuis **`/admin`** (onglets **Thèmes** et **Plugins**) : création, modification des paramètres, activation, import et export JSON.

## Thème (`extensions/themes/<id>.json`)

```json
{
  "id": "mon-theme",
  "name": "Mon Thème",
  "author": "Pseudo",
  "version": "1.0.0",
  "colors": {
    "bg": "#09090b",
    "surface": "#111113",
    "card": "#0d0d0f",
    "accent": "#ea580c"
  },
  "radius": "8px"
}
```

Rayons : `0px`, `4px`, `6px`, `8px`, `10px`, `12px`.

## Plugin (`extensions/plugins/<id>/plugin.json`)

```json
{
  "id": "mon-plugin",
  "name": "Mon Plugin",
  "author": "Pseudo",
  "version": "1.0.0",
  "enabled": false,
  "slot": "dashboard_top",
  "ui": {
    "badge": "INFO",
    "message": "Bienvenue.",
    "color": "#ea580c"
  },
  "settings": [
    { "key": "badge", "label": "Badge", "type": "text", "default": "INFO" },
    { "key": "message", "label": "Message", "type": "text", "default": "Bienvenue." },
    { "key": "color", "label": "Couleur", "type": "color", "default": "#ea580c" },
    { "key": "slot", "label": "Position", "type": "select", "options": ["dashboard_top", "dashboard_bottom"], "default": "dashboard_top" }
  ]
}
```

Types de paramètres supportés : `text`, `number`, `boolean`, `color`, `select`.
Slots : `dashboard_top`, `dashboard_bottom`.

*(Format 100 % déclaratif en JSON — aucun code JavaScript arbitraire exécuté côté serveur.)*
