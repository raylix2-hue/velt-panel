# Velt Panel

Panel cloud & Pterodactyl minimaliste (mobile + desktop), avec un design noir pur (`#000000`), cartes double-cadre et console temps réel :

- **Assistant `/setup`** au premier lancement (nom, logo, couleur, compte admin, mode démo ou Pterodactyl réel).
- **Console Admin `/admin`** complète sans Pterodactyl (comptes, serveurs, AFK, thèmes, plugins, branding, auto-updater GitHub).
- **Système communautaire** de thèmes & plugins JSON (voir [EXTENSIONS.md](EXTENSIONS.md)).
- **Velt v2** : palette `Ctrl+K`, personnalisation live `Shift+T`, snippets, historique console, filtres, export `.log`, épinglage et notes privées.
- **Mode démo local** réactif (`demo/mock-pterodactyl.js`).

## Aperçu de l'interface

### Tableau de bord (Desktop & Mobile)

| Desktop | Mobile |
| :---: | :---: |
| ![Dashboard Desktop](docs/screenshots/dashboard-desktop.png) | ![Dashboard Mobile](docs/screenshots/dashboard-mobile.png) |

### Console serveur (Desktop & Mobile)

| Desktop | Mobile |
| :---: | :---: |
| ![Console Desktop](docs/screenshots/console-desktop.png) | ![Console Mobile](docs/screenshots/console-mobile.png) |

### Liste des apps

![Apps Desktop](docs/screenshots/apps-desktop.png)

## Démarrage rapide

```bash
npm install
cp config_example.toml config.toml
npm start
```

Ouvrez `http://localhost:3000` → redirection automatique vers `/setup`.

### Mode démo (sans Pterodactyl)

```bash
node demo/seed-demo.js
node demo/mock-pterodactyl.js &
npm start
```

- Compte Admin démo : `demo@heliactyl.local` / `DemoHeliactyl!2026`
- Déploiement VPS / Docker : voir [DEPLOY.md](DEPLOY.md)
- Thèmes & Plugins : voir [EXTENSIONS.md](EXTENSIONS.md)
