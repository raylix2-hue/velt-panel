const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const Database = require('../db.js');

const STORAGE_DIR = path.join(__dirname, '..', 'storage');
const DB_PATH = path.join(STORAGE_DIR, 'heliactyl.db');

async function seed() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }

  const db = new Database(`sqlite://${DB_PATH}`);
  await db.initializeDatabase();

  const adminId = 'demo-admin-0001';
  const adminEmail = 'demo@heliactyl.local';
  const adminPasswordHash = await bcrypt.hash('DemoHeliactyl!2026', 12);

  await db.set(`user-${adminEmail}`, {
    id: adminId,
    username: 'DemoAdmin',
    email: adminEmail,
    password: adminPasswordHash,
    createdAt: '2026-10-01T10:00:00.000Z'
  });
  await db.set(`userid-${adminId}`, adminEmail);
  await db.set('username-DemoAdmin', adminId);
  await db.set(`users-${adminId}`, 1);
  await db.set(`package-${adminId}`, '2');
  await db.set(`coins-${adminId}`, 5000);
  await db.set(`extra-${adminId}`, { ram: 8192, disk: 30720, cpu: 350, servers: 2 });
  await db.set(`notifications-${adminId}`, [
    {
      action: 'user:sign-in',
      name: '[DÉMO] Environnement local initialisé avec 3 serveurs Minecraft simulés.',
      timestamp: new Date().toISOString(),
      ip: '127.0.0.1'
    },
    {
      action: 'server:created',
      name: '[DÉMO] MC-Survie-Demo provisionné sur eu-paris-demo-01.',
      timestamp: '2026-12-20T14:00:00.000Z',
      ip: '127.0.0.1'
    }
  ]);

  // Seed regular demo user (AliceDemo)
  const aliceId = 'demo-user-0002';
  const aliceEmail = 'alice@heliactyl.local';
  const alicePasswordHash = await bcrypt.hash('AliceDemo!2026', 12);

  await db.set(`user-${aliceEmail}`, {
    id: aliceId,
    username: 'AliceDemo',
    email: aliceEmail,
    password: alicePasswordHash,
    createdAt: '2026-11-12T14:30:00.000Z'
  });
  await db.set(`userid-${aliceId}`, aliceEmail);
  await db.set('username-AliceDemo', aliceId);
  await db.set(`users-${aliceId}`, 2);
  await db.set(`package-${aliceId}`, 'default');
  await db.set(`coins-${aliceId}`, 850);
  await db.set(`extra-${aliceId}`, { ram: 0, disk: 0, cpu: 0, servers: 0 });

  await db.set('users', [1, 2]);

  // Seed simulated activity logs for the demo servers
  await db.set('activity_log_demo1srv', [
    { timestamp: new Date(Date.now() - 1000 * 60 * 12).toISOString(), action: 'server:start', user: 'DemoAdmin', details: '[SIMULÉ] Serveur démarré' },
    { timestamp: new Date(Date.now() - 1000 * 60 * 180).toISOString(), action: 'backup:created', user: 'DemoAdmin', details: '[SIMULÉ] Backup Survie Auto (Démo)' },
    { timestamp: new Date(Date.now() - 1000 * 60 * 1440).toISOString(), action: 'resources:updated', user: 'DemoAdmin', details: '[SIMULÉ] RAM allouée : 4096 MiB' }
  ]);
  await db.set('activity_log_demo2srv', [
    { timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(), action: 'server:start', user: 'DemoAdmin', details: '[SIMULÉ] Serveur créatif démarré' }
  ]);
  await db.set('activity_log_demo3srv', [
    { timestamp: new Date(Date.now() - 1000 * 60 * 600).toISOString(), action: 'server:stop', user: 'DemoAdmin', details: '[SIMULÉ] Proxy arrêté' }
  ]);
  await db.set('setup_completed', true);
  await db.set('panel_branding', {
    name: 'Heliactyl Next (Démo)',
    tagline: 'Panel de démonstration local',
    logoUrl: '',
    accentColor: '#ea580c',
    currency: 'HCoins',
    timezone: 'Europe/Paris',
    defaultLocale: 'fr',
    mode: 'demo'
  });

  await db.close();
  console.log('[SEED DEMO] SQLite database initialized at', DB_PATH);
  console.log('[SEED DEMO] Admin account: demo@heliactyl.local / DemoHeliactyl!2026');
  console.log('[SEED DEMO] User account:  alice@heliactyl.local / AliceDemo!2026');
}

seed().catch((err) => {
  console.error('[SEED DEMO] Error:', err);
  process.exit(1);
});
