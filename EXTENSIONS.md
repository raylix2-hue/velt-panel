# Extensions communautaires (Thèmes & Plugins)

Tout se place dans `extensions/` et se gère depuis `/admin`.

## Créer un thème

Ajoutez un fichier JSON dans `extensions/themes/<id>.json` :

```json
{
  "id": "mon-theme",
  "name": "Mon Thème",
  "author": "Pseudo",
  "version": "1.0.0",
  "description": "Description courte.",
  "colors": {
    "bg": "#09090b",
    "surface": "#111113",
    "card": "#0d0d0f",
    "accent": "#ea580c"
  },
  "radius": "8px"
}
```

Rayons acceptés : `0px`, `4px`, `6px`, `8px`, `10px`, `12px`.
Activez-le ensuite dans **`/admin` → Thèmes**.

## Créer un plugin

Ajoutez `extensions/plugins/<id>/plugin.json` :

```json
{
  "id": "mon-plugin",
  "name": "Mon Plugin",
  "author": "Pseudo",
  "version": "1.0.0",
  "description": "Description courte.",
  "enabled": false,
  "slot": "dashboard_top",
  "ui": {
    "badge": "INFO",
    "message": "Message affiché en haut du dashboard."
  }
}
```

Activez/désactivez-le dans **`/admin` → Plugins**.

*(Les thèmes et plugins sont purement déclaratifs en JSON — aucun code JavaScript arbitraire n'est exécuté côté serveur.)*
