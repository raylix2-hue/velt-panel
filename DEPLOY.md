# Heliactyl Next — Édition Altare (Mobile-First)

Refonte mobile-first de **Heliactyl Next (`3.2.1-beta.1`)** inspirée de l'esthétique sombre minimaliste de `console.altare.gg`, avec backend de démonstration local réactif optionnel.

## Assistant de première installation (`/setup`)

Lors du tout premier lancement sur un VPS (base SQLite vierge sans `setup_completed`), **toutes les pages redirigent automatiquement vers `/setup`**.

L'assistant en 4 étapes permet de configurer :
1. **Identité & Thème** : nom du panel, URL du logo, couleur d'accent (Orange, Indigo, Émeraude, Bleu, Rose ou personnalisée), monnaie, langue, fuseau horaire, domaine public.
2. **Compte Administrateur** : création du premier compte propriétaire.
3. **Connexion Pterodactyl** : mode démo local ou vrai panel (`domain`, `ptla_`, `ptlc_`).
4. **Lancement** : écriture automatique dans `config.toml` (avec secret de session fort généré), sauvegarde dans SQLite, connexion automatique de l'admin et **verrouillage définitif** de `/setup`.

## Installation rapide (local / démo)

```bash
npm install
cp config_example.toml config.toml
# Ajuster domain/port/secret et [pterodactyl] dans config.toml
node demo/seed-demo.js
node demo/mock-pterodactyl.js &
npm start
```

- URL par défaut : `http://localhost:3000`
- Connexion rapide démo (uniquement si `pterodactyl.domain` pointe sur `localhost`/`127.0.0.1`) : `/api/auth/demo-login`
- Compte Admin démo : `demo@heliactyl.local` / `DemoHeliactyl!2026`
- Compte Utilisateur démo : `alice@heliactyl.local` / `AliceDemo!2026`

## Déploiement en production

1. Copiez `config_example.toml` vers `config.toml`.
2. Remplacez `[pterodactyl]` (`domain`, `key`, `client_key`) par vos vraies clés Pterodactyl.
   - Dès que `domain` ne pointe plus vers `127.0.0.1` / `localhost`, la route `/api/auth/demo-login` et les bandeaux `MODE DÉMO` se désactivent automatiquement.
3. Générez un secret de session fort dans `[website] secret` et configurez `domain` en `https://...`.
4. Lancez via Node.js (`npm start`) ou Docker :

```bash
docker build -t heliactyl-next-altare .
docker run -d -p 3000:3000 -v $(pwd)/config.toml:/app/config.toml -v $(pwd)/storage:/app/storage heliactyl-next-altare
```

## Ce qui a été ajouté / modifié

- Interface mobile-first Altare : `top.ejs`, `bottom.ejs`, `dashboard.ejs`, `servers.ejs`, `server/manage.ejs`, `wallet.ejs`, `store.ejs`, `auth/auth.ejs`, `auth/register.ejs`.
- Proxy WebSocket local & endpoint `/api/server/:id/resources` dans `app/modules/servers/websocket.js`.
- Mock Pterodactyl HTTP/WebSocket réactif dans `demo/mock-pterodactyl.js` (commandes `help`, `list`, `tps`, `plugins`, `version`, `save-all`, `say`, `stop`, `restart` clairement marquées `[SIMULÉ]`).
