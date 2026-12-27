/**
 * Example plugin backend route mounted at /api/ext/status-widget/*
 * Only active when the plugin is enabled in /admin -> Plugins.
 */
module.exports = function (router, { getConfig }) {
  router.get('/ping', async (_req, res) => {
    const cfg = await getConfig();
    res.json({
      ok: true,
      uptimeSec: Math.floor(process.uptime()),
      title: cfg.title || 'Statut du réseau',
      message: cfg.message || 'Tous les services répondent normalement.',
      timestamp: new Date().toISOString()
    });
  });
};
