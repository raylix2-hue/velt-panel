const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.MOCK_PTERO_PORT || 8081);
const HOST = process.env.MOCK_PTERO_HOST || '127.0.0.1';

// In-memory demo state (clearly labeled as simulated)
const state = {
  users: [
    {
      id: 1,
      external_id: 'demo-admin-0001',
      uuid: '11111111-1111-4111-8111-111111111111',
      username: 'DemoAdmin',
      email: 'demo@heliactyl.local',
      first_name: 'Demo',
      last_name: 'Admin',
      language: 'fr',
      root_admin: true,
      '2fa': false,
      created_at: '2026-10-01T10:00:00+00:00',
      updated_at: '2026-12-27T07:00:00+00:00'
    },
    {
      id: 2,
      external_id: 'demo-user-0002',
      uuid: '22222222-2222-4222-8222-222222222222',
      username: 'AliceDemo',
      email: 'alice@heliactyl.local',
      first_name: 'Alice',
      last_name: 'Demo',
      language: 'fr',
      root_admin: false,
      '2fa': false,
      created_at: '2026-11-12T14:30:00+00:00',
      updated_at: '2026-12-27T06:45:00+00:00'
    }
  ],
  locations: [
    {
      id: 1,
      short: 'fr-par-1',
      long: 'France, Paris [DÉMO]',
      updated_at: '2026-10-01T00:00:00+00:00',
      created_at: '2026-10-01T00:00:00+00:00'
    }
  ],
  nodes: [
    {
      id: 1,
      uuid: 'aaaa1111-1111-4111-8111-000000000001',
      public: true,
      name: 'eu-paris-demo-01',
      description: 'Node de démonstration local (données simulées)',
      location_id: 1,
      fqdn: 'demo-node-1.local',
      scheme: 'http',
      behind_proxy: false,
      maintenance_mode: false,
      memory: 32768,
      memory_overallocate: 0,
      disk: 204800,
      disk_overallocate: 0,
      upload_size: 100,
      daemon_listen: 8080,
      daemon_sftp: 2022,
      daemon_base: '/var/lib/pterodactyl/volumes',
      created_at: '2026-10-01T00:00:00+00:00',
      updated_at: '2026-12-27T00:00:00+00:00'
    }
  ],
  allocations: [
    { id: 1, ip: '127.0.0.1', alias: 'mc-survie.demo.local', port: 25565, notes: 'Allocation démo Survie', assigned: true },
    { id: 2, ip: '127.0.0.1', alias: 'mc-creatif.demo.local', port: 25566, notes: 'Allocation démo Créatif', assigned: true },
    { id: 3, ip: '127.0.0.1', alias: 'mc-proxy.demo.local', port: 25577, notes: 'Allocation démo Proxy', assigned: true },
    { id: 4, ip: '127.0.0.1', alias: 'alice-sky.demo.local', port: 25568, notes: 'Allocation démo Alice', assigned: true },
    { id: 5, ip: '127.0.0.1', alias: 'free-slot-1.demo.local', port: 25569, notes: 'Libre (démo)', assigned: false },
    { id: 6, ip: '127.0.0.1', alias: 'free-slot-2.demo.local', port: 25570, notes: 'Libre (démo)', assigned: false }
  ],
  eggs: {
    3: {
      id: 3,
      uuid: 'egg-paper-0003',
      name: 'Paper (Minecraft)',
      nest: 1,
      author: 'demo@heliactyl.local',
      description: 'Serveur Minecraft Paper haute performance (DÉMO)',
      docker_image: 'ghcr.io/pterodactyl/yolks:java_21',
      startup: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -Dterminal.jline=false -Dterminal.ansi=true -jar {{SERVER_JARFILE}}'
    },
    34: {
      id: 34,
      uuid: 'egg-velocity-0034',
      name: 'Velocity (Proxy)',
      nest: 1,
      author: 'demo@heliactyl.local',
      description: 'Proxy Minecraft Velocity (DÉMO)',
      docker_image: 'ghcr.io/pterodactyl/yolks:java_21',
      startup: 'java -Xms128M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}}'
    }
  },
  servers: [
    {
      id: 1,
      external_id: 'demo-srv-1',
      uuid: '10000000-0000-4000-8000-000000000001',
      identifier: 'demo1srv',
      name: 'MC-Survie-Demo',
      description: '[SIMULÉ / DÉMO] Serveur Minecraft Survie Paper 1.21.4 — aucune instance Minecraft réelle',
      status: null,
      suspended: false,
      limits: { memory: 4096, swap: 0, disk: 20480, io: 500, cpu: 200, threads: null, oom_disabled: true },
      feature_limits: { databases: 2, allocations: 3, backups: 3 },
      user: 1,
      node: 1,
      allocation: 1,
      nest: 1,
      egg: 3,
      container: {
        startup_command: 'java -Xms128M -Xmx4096M -jar server.jar',
        image: 'ghcr.io/pterodactyl/yolks:java_21',
        installed: 1,
        environment: { SERVER_JARFILE: 'server.jar', BUILD_NUMBER: 'latest', MINECRAFT_VERSION: '1.21.4' }
      },
      runtime: {
        current_state: 'running',
        baseCpu: 38,
        baseMemMb: 2280,
        baseDiskMb: 4320,
        uptimeMs: 1000 * 60 * 60 * 14 + 1000 * 60 * 23,
        rxBytes: 184_230_120,
        txBytes: 412_980_450,
        logs: [
          '[07:10:02] [SIMULÉ] [DEMO MODE] Données de démonstration locales actives — ce serveur n\'est pas une vraie instance Minecraft.',
          '[07:10:03] [Server thread/INFO]: Starting minecraft server version 1.21.4 (Paper build #182 - DEMO)',
          '[07:10:05] [Server thread/INFO]: Preparing level "world"',
          '[07:10:07] [Server thread/INFO]: Done (4.12s)! For help, type "help"',
          '[07:14:22] [Server thread/INFO]: [DÉMO] SteveDemo joined the game',
          '[07:18:45] [Server thread/INFO]: [DÉMO] Saving chunks for level "world"... Done.'
        ]
      },
      backups: [
        {
          uuid: 'bkp-demo-001',
          is_successful: true,
          is_locked: false,
          name: 'Backup Survie Auto (Démo)',
          ignored_files: [],
          checksum: 'sha1:demo0001abc',
          bytes: 824_180_224,
          created_at: '2026-12-26T04:00:00+00:00',
          completed_at: '2026-12-26T04:01:42+00:00'
        },
        {
          uuid: 'bkp-demo-002',
          is_successful: true,
          is_locked: true,
          name: 'Avant MAJ 1.21.4 (Démo)',
          ignored_files: [],
          checksum: 'sha1:demo0002def',
          bytes: 798_512_110,
          created_at: '2026-12-22T18:15:00+00:00',
          completed_at: '2026-12-22T18:16:28+00:00'
        }
      ],
      files: [
        { name: 'plugins', mode: 'drwxr-xr-x', size: 4096, is_file: false, is_symlink: false, mimetype: 'inode/directory', created_at: '2026-12-01T10:00:00+00:00', modified_at: '2026-12-26T20:10:00+00:00' },
        { name: 'world', mode: 'drwxr-xr-x', size: 4096, is_file: false, is_symlink: false, mimetype: 'inode/directory', created_at: '2026-12-01T10:00:00+00:00', modified_at: '2026-12-27T07:18:00+00:00' },
        { name: 'server.properties', mode: '-rw-r--r--', size: 1248, is_file: true, is_symlink: false, mimetype: 'text/plain', created_at: '2026-12-01T10:00:00+00:00', modified_at: '2026-12-25T12:30:00+00:00' },
        { name: 'eula.txt', mode: '-rw-r--r--', size: 158, is_file: true, is_symlink: false, mimetype: 'text/plain', created_at: '2026-12-01T10:00:00+00:00', modified_at: '2026-12-01T10:01:00+00:00' },
        { name: 'server.jar', mode: '-rw-r--r--', size: 48_120_340, is_file: true, is_symlink: false, mimetype: 'application/java-archive', created_at: '2026-12-01T10:00:00+00:00', modified_at: '2026-12-22T18:20:00+00:00' }
      ],
      created_at: '2026-12-01T10:00:00+00:00',
      updated_at: '2026-12-27T07:00:00+00:00'
    },
    {
      id: 2,
      external_id: 'demo-srv-2',
      uuid: '10000000-0000-4000-8000-000000000002',
      identifier: 'demo2srv',
      name: 'MC-Creatif-Demo',
      description: '[SIMULÉ / DÉMO] Serveur Minecraft Créatif / Build — aucune instance Minecraft réelle',
      status: null,
      suspended: false,
      limits: { memory: 2048, swap: 0, disk: 10240, io: 500, cpu: 150, threads: null, oom_disabled: true },
      feature_limits: { databases: 1, allocations: 2, backups: 2 },
      user: 1,
      node: 1,
      allocation: 2,
      nest: 1,
      egg: 3,
      container: {
        startup_command: 'java -Xms128M -Xmx2048M -jar server.jar',
        image: 'ghcr.io/pterodactyl/yolks:java_21',
        installed: 1,
        environment: { SERVER_JARFILE: 'server.jar', BUILD_NUMBER: 'latest', MINECRAFT_VERSION: '1.21.4' }
      },
      runtime: {
        current_state: 'running',
        baseCpu: 19,
        baseMemMb: 1140,
        baseDiskMb: 2150,
        uptimeMs: 1000 * 60 * 60 * 5 + 1000 * 60 * 48,
        rxBytes: 62_450_000,
        txBytes: 128_900_000,
        logs: [
          '[01:40:00] [SIMULÉ] [DEMO MODE] Serveur créatif simulé en ligne.',
          '[01:40:04] [Server thread/INFO]: Preparing level "creative_plots"',
          '[01:40:06] [Server thread/INFO]: [WorldEdit] Enabled v7.3.9 (DEMO)',
          '[01:40:06] [Server thread/INFO]: Done (2.87s)! For help, type "help"'
        ]
      },
      backups: [
        {
          uuid: 'bkp-demo-003',
          is_successful: true,
          is_locked: false,
          name: 'Plots Snapshot (Démo)',
          ignored_files: [],
          checksum: 'sha1:demo0003ghi',
          bytes: 312_400_512,
          created_at: '2026-12-26T22:00:00+00:00',
          completed_at: '2026-12-26T22:00:52+00:00'
        }
      ],
      files: [
        { name: 'plugins', mode: 'drwxr-xr-x', size: 4096, is_file: false, is_symlink: false, mimetype: 'inode/directory', created_at: '2026-12-10T09:00:00+00:00', modified_at: '2026-12-26T14:00:00+00:00' },
        { name: 'creative_plots', mode: 'drwxr-xr-x', size: 4096, is_file: false, is_symlink: false, mimetype: 'inode/directory', created_at: '2026-12-10T09:00:00+00:00', modified_at: '2026-12-27T07:05:00+00:00' },
        { name: 'server.properties', mode: '-rw-r--r--', size: 1180, is_file: true, is_symlink: false, mimetype: 'text/plain', created_at: '2026-12-10T09:00:00+00:00', modified_at: '2026-12-15T16:10:00+00:00' }
      ],
      created_at: '2026-12-10T09:00:00+00:00',
      updated_at: '2026-12-27T06:00:00+00:00'
    },
    {
      id: 3,
      external_id: 'demo-srv-3',
      uuid: '10000000-0000-4000-8000-000000000003',
      identifier: 'demo3srv',
      name: 'Velocity-Proxy-Demo',
      description: '[SIMULÉ / DÉMO] Proxy Velocity (hors ligne pour test démarrage/arrêt)',
      status: null,
      suspended: false,
      limits: { memory: 1024, swap: 0, disk: 5120, io: 500, cpu: 100, threads: null, oom_disabled: true },
      feature_limits: { databases: 0, allocations: 2, backups: 1 },
      user: 1,
      node: 1,
      allocation: 3,
      nest: 1,
      egg: 34,
      container: {
        startup_command: 'java -Xms128M -Xmx1024M -jar server.jar',
        image: 'ghcr.io/pterodactyl/yolks:java_21',
        installed: 1,
        environment: { SERVER_JARFILE: 'server.jar', VELOCITY_VERSION: '3.4.0' }
      },
      runtime: {
        current_state: 'offline',
        baseCpu: 8,
        baseMemMb: 380,
        baseDiskMb: 420,
        uptimeMs: 0,
        rxBytes: 0,
        txBytes: 0,
        logs: [
          '[00:00:00] [SIMULÉ] [DEMO MODE] Serveur proxy actuellement arrêté (cliquez sur Start pour simuler un démarrage).'
        ]
      },
      backups: [],
      files: [
        { name: 'velocity.toml', mode: '-rw-r--r--', size: 3250, is_file: true, is_symlink: false, mimetype: 'text/plain', created_at: '2026-12-15T11:00:00+00:00', modified_at: '2026-12-20T18:00:00+00:00' },
        { name: 'server.jar', mode: '-rw-r--r--', size: 12_540_120, is_file: true, is_symlink: false, mimetype: 'application/java-archive', created_at: '2026-12-15T11:00:00+00:00', modified_at: '2026-12-15T11:05:00+00:00' }
      ],
      created_at: '2026-12-15T11:00:00+00:00',
      updated_at: '2026-12-27T05:00:00+00:00'
    },
    {
      id: 4,
      external_id: 'demo-srv-4',
      uuid: '10000000-0000-4000-8000-000000000004',
      identifier: 'demo4srv',
      name: 'Alice-Skyblock-Demo',
      description: '[SIMULÉ / DÉMO] Serveur Skyblock appartenant à AliceDemo',
      status: null,
      suspended: false,
      limits: { memory: 2048, swap: 0, disk: 3072, io: 500, cpu: 100, threads: null, oom_disabled: true },
      feature_limits: { databases: 0, allocations: 1, backups: 1 },
      user: 2,
      node: 1,
      allocation: 4,
      nest: 1,
      egg: 3,
      container: {
        startup_command: 'java -Xms128M -Xmx2048M -jar server.jar',
        image: 'ghcr.io/pterodactyl/yolks:java_21',
        installed: 1,
        environment: { SERVER_JARFILE: 'server.jar', BUILD_NUMBER: 'latest', MINECRAFT_VERSION: '1.21.4' }
      },
      runtime: {
        current_state: 'running',
        baseCpu: 25,
        baseMemMb: 1290,
        baseDiskMb: 1410,
        uptimeMs: 1000 * 60 * 60 * 3,
        rxBytes: 18_200_000,
        txBytes: 42_100_000,
        logs: [
          '[04:15:00] [SIMULÉ] [DEMO MODE] Serveur Skyblock d\'AliceDemo simulé.',
          '[04:15:05] [Server thread/INFO]: Done (3.41s)! For help, type "help"'
        ]
      },
      backups: [],
      files: [
        { name: 'server.properties', mode: '-rw-r--r--', size: 1120, is_file: true, is_symlink: false, mimetype: 'text/plain', created_at: '2026-12-18T12:00:00+00:00', modified_at: '2026-12-18T12:00:00+00:00' }
      ],
      created_at: '2026-12-18T12:00:00+00:00',
      updated_at: '2026-12-27T04:00:00+00:00'
    }
  ]
};

const wsClients = new Map(); // identifier -> Set<WebSocket>

function formatAppServer(srv, include = []) {
  const { runtime, backups, files, ...attrs } = srv;
  const result = {
    object: 'server',
    attributes: {
      ...attrs,
      relationships: {}
    }
  };
  if (include.includes('allocations')) {
    const alloc = state.allocations.find(a => a.id === srv.allocation);
    result.attributes.relationships.allocations = {
      object: 'list',
      data: alloc ? [{ object: 'allocation', attributes: alloc }] : []
    };
  }
  if (include.includes('user')) {
    const owner = state.users.find(u => u.id === srv.user);
    if (owner) {
      result.attributes.relationships.user = { object: 'user', attributes: owner };
    }
  }
  return result;
}

function formatAppUser(user, include = []) {
  const result = {
    object: 'user',
    attributes: {
      ...user,
      relationships: {}
    }
  };
  if (include.includes('servers')) {
    const userServers = state.servers.filter(s => s.user === user.id);
    result.attributes.relationships.servers = {
      object: 'list',
      data: userServers.map(s => formatAppServer(s, ['allocations']))
    };
  }
  return result;
}

function formatClientServer(srv, include = []) {
  const alloc = state.allocations.find(a => a.id === srv.allocation) || state.allocations[0];
  const node = state.nodes.find(n => n.id === srv.node) || state.nodes[0];
  const egg = state.eggs[srv.egg] || state.eggs[3];
  const res = {
    object: 'server',
    attributes: {
      server_owner: true,
      identifier: srv.identifier,
      internal_id: srv.id,
      uuid: srv.uuid,
      name: srv.name,
      node: node.name,
      is_node_under_maintenance: false,
      sftp_details: {
        ip: '127.0.0.1',
        port: 2022
      },
      description: srv.description,
      limits: srv.limits,
      invocation: srv.container.startup_command,
      docker_image: srv.container.image,
      egg_features: ['eula', 'java_version'],
      feature_limits: srv.feature_limits,
      status: srv.status,
      is_suspended: srv.suspended,
      is_installing: false,
      is_transferring: false,
      egg: srv.egg,
      relationships: {
        allocations: {
          object: 'list',
          data: [
            {
              object: 'allocation',
              attributes: {
                id: alloc.id,
                ip: alloc.ip,
                ip_alias: alloc.alias,
                port: alloc.port,
                notes: alloc.notes,
                is_default: true
              }
            }
          ]
        },
        variables: {
          object: 'list',
          data: Object.entries(srv.container.environment || {}).map(([envVar, val]) => ({
            object: 'egg_variable',
            attributes: {
              name: envVar,
              description: `Variable ${envVar} (DÉMO)`,
              env_variable: envVar,
              default_value: String(val),
              server_value: String(val),
              is_editable: true,
              rules: 'required|string'
            }
          }))
        }
      }
    }
  };
  if (include.includes('egg')) {
    res.attributes.relationships.egg = { object: 'egg', attributes: egg };
  }
  if (include.includes('subusers')) {
    res.attributes.relationships.subusers = { object: 'list', data: [] };
  }
  return res;
}

function buildSimulatedStats(srv) {
  const isRunning = srv.runtime.current_state === 'running';
  const jitter = () => (Math.random() - 0.5) * 6;
  const cpuAbs = isRunning ? Math.max(1.2, Math.min(srv.limits.cpu, srv.runtime.baseCpu + jitter())) : 0;
  const memMb = isRunning ? Math.max(128, Math.min(srv.limits.memory, srv.runtime.baseMemMb + jitter() * 8)) : 0;
  if (isRunning) {
    srv.runtime.uptimeMs += 1500;
    srv.runtime.rxBytes += Math.floor(Math.random() * 14000);
    srv.runtime.txBytes += Math.floor(Math.random() * 28000);
  }
  return {
    memory_bytes: Math.round(memMb * 1024 * 1024),
    memory_limit_bytes: srv.limits.memory * 1024 * 1024,
    cpu_absolute: Number(cpuAbs.toFixed(2)),
    disk_bytes: Math.round(srv.runtime.baseDiskMb * 1024 * 1024),
    network: {
      rx_bytes: srv.runtime.rxBytes,
      tx_bytes: srv.runtime.txBytes
    },
    state: srv.runtime.current_state,
    uptime: isRunning ? srv.runtime.uptimeMs : 0
  };
}

function broadcastServerEvent(identifier, event, args) {
  const clients = wsClients.get(identifier);
  if (!clients || clients.size === 0) return;
  const payload = JSON.stringify({ event, args });
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

function handlePowerSignal(srv, signal) {
  const now = new Date().toISOString().slice(11, 19);
  if (signal === 'start') {
    srv.runtime.current_state = 'starting';
    const msg = `[${now}] [SIMULÉ] Démarrage du serveur ${srv.name}...`;
    srv.runtime.logs.push(msg);
    broadcastServerEvent(srv.identifier, 'status', ['starting']);
    broadcastServerEvent(srv.identifier, 'console output', [msg]);
    setTimeout(() => {
      srv.runtime.current_state = 'running';
      srv.runtime.uptimeMs = 1000;
      const done = `[${new Date().toISOString().slice(11, 19)}] [SIMULÉ] Serveur ${srv.name} prêt (simulation locale).`;
      srv.runtime.logs.push(done);
      broadcastServerEvent(srv.identifier, 'status', ['running']);
      broadcastServerEvent(srv.identifier, 'console output', [done]);
    }, 1200);
  } else if (signal === 'stop' || signal === 'kill') {
    srv.runtime.current_state = 'stopping';
    const msg = `[${now}] [SIMULÉ] Arrêt (${signal}) de ${srv.name}...`;
    srv.runtime.logs.push(msg);
    broadcastServerEvent(srv.identifier, 'status', ['stopping']);
    broadcastServerEvent(srv.identifier, 'console output', [msg]);
    setTimeout(() => {
      srv.runtime.current_state = 'offline';
      srv.runtime.uptimeMs = 0;
      const done = `[${new Date().toISOString().slice(11, 19)}] [SIMULÉ] Serveur arrêté.`;
      srv.runtime.logs.push(done);
      broadcastServerEvent(srv.identifier, 'status', ['offline']);
      broadcastServerEvent(srv.identifier, 'console output', [done]);
    }, 800);
  } else if (signal === 'restart') {
    handlePowerSignal(srv, 'stop');
    setTimeout(() => handlePowerSignal(srv, 'start'), 1200);
  }
}

const app = express();
app.use(express.json());
app.use(express.text({ type: 'text/plain' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', mode: 'demo-mock-pterodactyl', simulated: true });
});

// ==================== APPLICATION API ====================

app.get('/api/application/users', (req, res) => {
  const include = req.query.include ? String(req.query.include).split(',') : [];
  let users = [...state.users];
  if (req.query.filter?.email) {
    users = users.filter(u => u.email.toLowerCase() === String(req.query.filter.email).toLowerCase());
  }
  res.json({
    object: 'list',
    data: users.map(u => formatAppUser(u, include)),
    meta: { pagination: { total: users.length, count: users.length, per_page: 100, current_page: 1, total_pages: 1, links: {} } }
  });
});

app.get('/api/application/users/:id', (req, res) => {
  const include = req.query.include ? String(req.query.include).split(',') : [];
  const user = state.users.find(u => String(u.id) === req.params.id);
  if (!user) return res.status(404).json({ errors: [{ code: 'NotFoundHttpException', detail: 'User not found' }] });
  res.json(formatAppUser(user, include));
});

app.post('/api/application/users', (req, res) => {
  const id = state.users.length ? Math.max(...state.users.map(u => u.id)) + 1 : 1;
  const user = {
    id,
    external_id: req.body.username || `ext-${id}`,
    uuid: crypto.randomUUID(),
    username: req.body.username || `user${id}`,
    email: req.body.email || `user${id}@heliactyl.local`,
    first_name: req.body.first_name || 'Demo',
    last_name: req.body.last_name || 'User',
    language: 'fr',
    root_admin: Boolean(req.body.root_admin),
    '2fa': false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  state.users.push(user);
  res.status(201).json(formatAppUser(user));
});

app.patch('/api/application/users/:id', (req, res) => {
  const user = state.users.find(u => String(u.id) === req.params.id);
  if (!user) return res.status(404).json({ errors: [{ detail: 'User not found' }] });
  Object.assign(user, req.body, { updated_at: new Date().toISOString() });
  res.json(formatAppUser(user));
});

app.delete('/api/application/users/:id', (req, res) => {
  const idx = state.users.findIndex(u => String(u.id) === req.params.id);
  if (idx === -1) return res.status(404).json({ errors: [{ detail: 'User not found' }] });
  state.users.splice(idx, 1);
  res.status(204).send();
});

app.get('/api/application/servers', (req, res) => {
  const include = req.query.include ? String(req.query.include).split(',') : [];
  res.json({
    object: 'list',
    data: state.servers.map(s => formatAppServer(s, include)),
    meta: { pagination: { total: state.servers.length, count: state.servers.length, per_page: 50, current_page: 1, total_pages: 1, links: {} } }
  });
});

app.get('/api/application/servers/:id', (req, res) => {
  const include = req.query.include ? String(req.query.include).split(',') : [];
  const srv = state.servers.find(s => String(s.id) === req.params.id || s.identifier === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  res.json(formatAppServer(srv, include));
});

app.post('/api/application/servers', (req, res) => {
  const id = state.servers.length ? Math.max(...state.servers.map(s => s.id)) + 1 : 1;
  const identifier = `demo${id}srv`;
  const freeAlloc = state.allocations.find(a => !a.assigned) || { id: 5, ip: '127.0.0.1', port: 25570 + id };
  freeAlloc.assigned = true;
  const newSrv = {
    id,
    external_id: `demo-srv-${id}`,
    uuid: crypto.randomUUID(),
    identifier,
    name: req.body.name || `Server-Demo-${id}`,
    description: '[SIMULÉ / DÉMO] Serveur créé localement',
    status: null,
    suspended: false,
    limits: req.body.limits || { memory: 1024, swap: 0, disk: 5120, io: 500, cpu: 100, threads: null, oom_disabled: true },
    feature_limits: req.body.feature_limits || { databases: 0, allocations: 1, backups: 1 },
    user: Number(req.body.user) || 1,
    node: 1,
    allocation: freeAlloc.id,
    nest: 1,
    egg: Number(req.body.egg) || 3,
    container: {
      startup_command: req.body.startup || 'java -Xms128M -Xmx1024M -jar server.jar',
      image: req.body.docker_image || 'ghcr.io/pterodactyl/yolks:java_21',
      installed: 1,
      environment: req.body.environment || {}
    },
    runtime: {
      current_state: 'offline',
      baseCpu: 15,
      baseMemMb: 512,
      baseDiskMb: 350,
      uptimeMs: 0,
      rxBytes: 0,
      txBytes: 0,
      logs: [`[${new Date().toISOString().slice(11, 19)}] [SIMULÉ] Nouveau serveur de démonstration créé.`]
    },
    backups: [],
    files: [
      { name: 'server.properties', mode: '-rw-r--r--', size: 1024, is_file: true, is_symlink: false, mimetype: 'text/plain', created_at: new Date().toISOString(), modified_at: new Date().toISOString() }
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  state.servers.push(newSrv);
  res.status(201).json(formatAppServer(newSrv, ['allocations']));
});

app.patch('/api/application/servers/:id/build', (req, res) => {
  const srv = state.servers.find(s => String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  if (req.body.limits) srv.limits = { ...srv.limits, ...req.body.limits };
  if (req.body.feature_limits) srv.feature_limits = { ...srv.feature_limits, ...req.body.feature_limits };
  srv.updated_at = new Date().toISOString();
  res.json(formatAppServer(srv));
});

app.patch('/api/application/servers/:id/details', (req, res) => {
  const srv = state.servers.find(s => String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  if (req.body.name) srv.name = req.body.name;
  if (req.body.description !== undefined) srv.description = req.body.description;
  srv.updated_at = new Date().toISOString();
  res.json(formatAppServer(srv));
});

app.post('/api/application/servers/:id/suspend', (req, res) => {
  const srv = state.servers.find(s => String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  srv.suspended = true;
  srv.runtime.current_state = 'offline';
  res.status(204).send();
});

app.post('/api/application/servers/:id/unsuspend', (req, res) => {
  const srv = state.servers.find(s => String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  srv.suspended = false;
  res.status(204).send();
});

app.delete('/api/application/servers/:id', (req, res) => {
  const idx = state.servers.findIndex(s => String(s.id) === req.params.id);
  if (idx === -1) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  state.servers.splice(idx, 1);
  res.status(204).send();
});

app.delete('/api/application/servers/:id/force', (req, res) => {
  const idx = state.servers.findIndex(s => String(s.id) === req.params.id);
  if (idx === -1) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  state.servers.splice(idx, 1);
  res.status(204).send();
});

app.get('/api/application/locations', (_req, res) => {
  res.json({
    object: 'list',
    data: state.locations.map(l => ({
      object: 'location',
      attributes: {
        ...l,
        relationships: {
          nodes: {
            object: 'list',
            data: state.nodes.filter(n => n.location_id === l.id).map(n => ({ object: 'node', attributes: n }))
          }
        }
      }
    })),
    meta: { pagination: { total: state.locations.length, count: state.locations.length, per_page: 50, current_page: 1, total_pages: 1, links: {} } }
  });
});

app.get('/api/application/nodes', (_req, res) => {
  res.json({
    object: 'list',
    data: state.nodes.map(n => ({ object: 'node', attributes: n })),
    meta: { pagination: { total: state.nodes.length, count: state.nodes.length, per_page: 50, current_page: 1, total_pages: 1, links: {} } }
  });
});

app.get('/api/application/nodes/:id/allocations', (_req, res) => {
  res.json({
    object: 'list',
    data: state.allocations.map(a => ({ object: 'allocation', attributes: a })),
    meta: { pagination: { total: state.allocations.length, count: state.allocations.length, per_page: 50, current_page: 1, total_pages: 1, links: {} } }
  });
});

app.get('/api/application/nests', (_req, res) => {
  res.json({
    object: 'list',
    data: [{ object: 'nest', attributes: { id: 1, name: 'Minecraft [DÉMO]', description: 'Eggs Minecraft de démonstration' } }],
    meta: { pagination: { total: 1, count: 1, per_page: 50, current_page: 1, total_pages: 1, links: {} } }
  });
});

app.get('/api/application/nests/:id/eggs', (_req, res) => {
  const eggs = Object.values(state.eggs).map(e => ({ object: 'egg', attributes: e }));
  res.json({ object: 'list', data: eggs });
});

// ==================== CLIENT API ====================

app.get('/api/client/servers/:id', (req, res) => {
  const include = req.query.include ? String(req.query.include).split(',') : [];
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ code: 'NotFoundHttpException', detail: 'Server not found' }] });
  res.json(formatClientServer(srv, include));
});

app.get('/api/client/servers/:id/resources', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  const stats = buildSimulatedStats(srv);
  res.json({
    object: 'stats',
    attributes: {
      current_state: stats.state,
      is_suspended: srv.suspended,
      resources: {
        memory_bytes: stats.memory_bytes,
        cpu_absolute: stats.cpu_absolute,
        disk_bytes: stats.disk_bytes,
        network_rx_bytes: stats.network.rx_bytes,
        network_tx_bytes: stats.network.tx_bytes,
        uptime: stats.uptime
      }
    }
  });
});

app.get('/api/client/servers/:id/websocket', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  res.json({
    data: {
      token: `demo-ws-token-${srv.identifier}-${Date.now()}`,
      socket: `ws://${HOST}:${PORT}/api/servers/${srv.identifier}/ws`
    }
  });
});

app.post('/api/client/servers/:id/power', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  handlePowerSignal(srv, req.body?.signal || 'start');
  res.status(204).send();
});

app.post('/api/client/servers/:id/command', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  const cmd = req.body?.command || '';
  const line = `[${new Date().toISOString().slice(11, 19)}] [SIMULÉ] > ${cmd} (commande simulée en mode démo)`;
  srv.runtime.logs.push(line);
  broadcastServerEvent(srv.identifier, 'console output', [line]);
  res.status(204).send();
});

app.get('/api/client/servers/:id/startup', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  res.json({
    object: 'list',
    data: Object.entries(srv.container.environment || {}).map(([envVar, val]) => ({
      object: 'egg_variable',
      attributes: {
        name: envVar,
        description: `Variable ${envVar} (DÉMO)`,
        env_variable: envVar,
        default_value: String(val),
        server_value: String(val),
        is_editable: true,
        rules: 'required|string'
      }
    })),
    meta: {
      startup_command: srv.container.startup_command,
      docker_images: { 'Java 21': 'ghcr.io/pterodactyl/yolks:java_21', 'Java 17': 'ghcr.io/pterodactyl/yolks:java_17' }
    }
  });
});

app.put('/api/client/servers/:id/startup/variable', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  const { key, value } = req.body || {};
  if (key) srv.container.environment[key] = value;
  res.json({ object: 'egg_variable', attributes: { env_variable: key, server_value: value } });
});

app.get('/api/client/servers/:id/network/allocations', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  const alloc = state.allocations.find(a => a.id === srv.allocation) || state.allocations[0];
  res.json({
    object: 'list',
    data: [{ object: 'allocation', attributes: { ...alloc, ip_alias: alloc.alias, is_default: true } }]
  });
});

app.get('/api/client/servers/:id/backups', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  res.json({
    object: 'list',
    data: (srv.backups || []).map(b => ({ object: 'backup', attributes: b })),
    meta: { backup_count: (srv.backups || []).length }
  });
});

app.post('/api/client/servers/:id/backups', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  const bkp = {
    uuid: `bkp-demo-${Date.now()}`,
    is_successful: true,
    is_locked: Boolean(req.body?.is_locked),
    name: req.body?.name || `Backup Démo ${new Date().toLocaleDateString('fr-FR')}`,
    ignored_files: [],
    checksum: 'sha1:demo-created',
    bytes: 512_000_000,
    created_at: new Date().toISOString(),
    completed_at: new Date().toISOString()
  };
  srv.backups.unshift(bkp);
  res.json({ object: 'backup', attributes: bkp });
});

app.get('/api/client/servers/:id/files/list', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  res.json({
    object: 'list',
    data: (srv.files || []).map(f => ({ object: 'file_object', attributes: f }))
  });
});

app.get('/api/client/servers/:id/files/contents', (req, res) => {
  res.type('text/plain').send(
    '# [SIMULÉ / DÉMO] Fichier server.properties de démonstration\nmotd=§aHeliactyl Next §7- Mode Démo Local\nmax-players=20\nserver-port=25565\ngamemode=survival\ndifficulty=normal\n'
  );
});

app.get('/api/client/servers/:id/users', (_req, res) => {
  res.json({ object: 'list', data: [] });
});

app.post('/api/client/servers/:id/settings/rename', (req, res) => {
  const srv = state.servers.find(s => s.identifier === req.params.id || String(s.id) === req.params.id);
  if (!srv) return res.status(404).json({ errors: [{ detail: 'Server not found' }] });
  if (req.body?.name) srv.name = req.body.name;
  res.status(204).send();
});

// ==================== WEBSOCKET SERVER ====================

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const match = request.url && request.url.match(/^\/api\/servers\/([^/]+)\/ws/);
  if (!match) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request, match[1]);
  });
});

wss.on('connection', (ws, _req, identifier) => {
  const srv = state.servers.find(s => s.identifier === identifier);
  if (!srv) {
    ws.close(4004, 'Server not found');
    return;
  }

  if (!wsClients.has(identifier)) wsClients.set(identifier, new Set());
  wsClients.get(identifier).add(ws);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    switch (msg.event) {
      case 'auth':
        ws.send(JSON.stringify({ event: 'auth success' }));
        ws.send(JSON.stringify({ event: 'status', args: [srv.runtime.current_state] }));
        for (const line of srv.runtime.logs) {
          ws.send(JSON.stringify({ event: 'console output', args: [line] }));
        }
        ws.send(JSON.stringify({ event: 'stats', args: [JSON.stringify(buildSimulatedStats(srv))] }));
        break;
      case 'send logs':
        for (const line of srv.runtime.logs) {
          ws.send(JSON.stringify({ event: 'console output', args: [line] }));
        }
        break;
      case 'send stats':
        ws.send(JSON.stringify({ event: 'stats', args: [JSON.stringify(buildSimulatedStats(srv))] }));
        break;
      case 'set state':
        if (msg.args && msg.args[0]) {
          handlePowerSignal(srv, msg.args[0]);
        }
        break;
      case 'send command':
        if (msg.args && msg.args[0]) {
          const cmd = String(msg.args[0]).trim();
          const lower = cmd.toLowerCase();
          const ts = () => new Date().toISOString().slice(11, 19);
          const emit = (text) => {
            const l = `[${ts()}] ${text}`;
            srv.runtime.logs.push(l);
            if (srv.runtime.logs.length > 200) srv.runtime.logs.shift();
            broadcastServerEvent(identifier, 'console output', [l]);
          };
          emit(`> ${cmd}`);
          if (lower === 'help' || lower === '?') {
            emit('[SIMULÉ] Commandes disponibles : help, list, tps, plugins, version, save-all, say <msg>, stop, restart');
          } else if (lower === 'list') {
            emit('[SIMULÉ] [INFO]: There are 2 of a max of 20 players online: SteveDemo, AlexDemo');
          } else if (lower === 'tps') {
            emit('[SIMULÉ] [INFO]: TPS from last 1m, 5m, 15m: 20.0, 20.0, 19.98');
          } else if (lower === 'plugins' || lower === 'pl') {
            emit('[SIMULÉ] [INFO]: Plugins (3): EssentialsX, LuckPerms, WorldEdit');
          } else if (lower === 'version' || lower === 'ver') {
            emit('[SIMULÉ] [INFO]: Paper version 1.21.4-182-DEMO (MC: 1.21.4)');
          } else if (lower === 'save-all') {
            emit('[SIMULÉ] [INFO]: Saving the game (this may take a moment!)... Saved the game');
          } else if (lower.startsWith('say ')) {
            emit(`[SIMULÉ] [Server] ${cmd.slice(4)}`);
          } else if (lower === 'stop') {
            handlePowerSignal(srv, 'stop');
          } else if (lower === 'restart') {
            handlePowerSignal(srv, 'restart');
          } else {
            emit(`[SIMULÉ] [INFO]: Commande exécutée localement : ${cmd}`);
          }
        }
        break;
      default:
        break;
    }
  });

  ws.on('close', () => {
    const set = wsClients.get(identifier);
    if (set) {
      set.delete(ws);
      if (set.size === 0) wsClients.delete(identifier);
    }
  });
});

// Periodically broadcast simulated stats to connected clients
setInterval(() => {
  for (const [identifier, clients] of wsClients.entries()) {
    if (clients.size === 0) continue;
    const srv = state.servers.find(s => s.identifier === identifier);
    if (!srv) continue;
    broadcastServerEvent(identifier, 'stats', [JSON.stringify(buildSimulatedStats(srv))]);
  }
}, 1500);

server.listen(PORT, HOST, () => {
  console.log(`[DEMO MOCK PTERODACTYL] Listening on http://${HOST}:${PORT}`);
  console.log(`[DEMO MOCK PTERODACTYL] Loaded ${state.users.length} demo users and ${state.servers.length} simulated Minecraft servers.`);
});
