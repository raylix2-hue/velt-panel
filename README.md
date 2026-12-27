# Heliactyl Next — Altare Edition

Panel cloud & Pterodactyl minimaliste (mobile + desktop), avec :
- **Assistant `/setup`** au premier lancement (nom, logo, couleur, compte admin, mode démo ou Pterodactyl réel).
- **Console Admin `/admin`** complète sans Pterodactyl (comptes, serveurs, AFK, thèmes, plugins, branding).
- **Système communautaire** de thèmes & plugins JSON (voir [EXTENSIONS.md](EXTENSIONS.md)).
- **Mode démo local** réactif (`demo/mock-pterodactyl.js`).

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