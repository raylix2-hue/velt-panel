/**
 * Velt GitHub Auto-Updater Module (Admin Only)
 * Checks latest commits on raylix2-hue/velt-panel and applies fast-forward updates safely.
 */

const heliactylModule = {
  name: "Velt Auto-Updater Module",
  target_platform: "3.2.1-beta.1"
};
module.exports.heliactylModule = heliactylModule;

const { execFileSync } = require("child_process");
const { getClientAPI } = require("../../handlers/pterodactylSingleton.js");

const REPO_SLUG = "raylix2-hue/velt-panel";
const BRANCH = "main";

function runGit(args, timeout = 15000) {
  return execFileSync("git", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    timeout,
    stdio: ["ignore", "pipe", "pipe"]
  }).trim();
}

function getLocalCommit() {
  try {
    const hash = runGit(["rev-parse", "HEAD"]);
    const shortHash = hash.slice(0, 7);
    const subject = runGit(["log", "-1", "--pretty=%s"]);
    const date = runGit(["log", "-1", "--pretty=%cI"]);
    return { hash, shortHash, subject, date };
  } catch {
    return null;
  }
}

module.exports.load = async function (router, db) {
  async function requireAdmin(req, res, next) {
    try {
      if (!req.session?.userinfo?.id) {
        return res.status(401).json({ ok: false, error: "Unauthorized" });
      }
      if (req.session.pterodactyl?.root_admin === true) return next();
      const api = getClientAPI();
      if (api) {
        const u = await api.get(`/users/${req.session.userinfo.id}`).catch(() => null);
        if (u?.data?.attributes?.root_admin === true) return next();
      }
      return res.status(403).json({ ok: false, error: "Admin requis" });
    } catch {
      return res.status(403).json({ ok: false, error: "Admin requis" });
    }
  }

  // GET /api/admin/update/check
  router.get("/admin/update/check", requireAdmin, async (req, res) => {
    const local = getLocalCommit();
    try {
      const url = `https://api.github.com/repos/${REPO_SLUG}/commits?sha=${BRANCH}&per_page=8`;
      const resp = await fetch(url, {
        headers: {
          "Accept": "application/vnd.github+json",
          "User-Agent": "Velt-Panel-Updater/2.0"
        },
        signal: AbortSignal.timeout(8000)
      });
      if (!resp.ok) {
        // Fallback to git ls-remote when GitHub API rate-limits (HTTP 403)
        try {
          const lsOut = runGit(["ls-remote", "origin", `refs/heads/${BRANCH}`], 10000);
          const remoteHash = (lsOut.split(/\s+/)[0] || "").trim();
          if (remoteHash) {
            return res.json({
              ok: true,
              source: "git",
              repo: REPO_SLUG,
              branch: BRANCH,
              local,
              latest: { hash: remoteHash, shortHash: remoteHash.slice(0, 7), message: "Dernier commit sur GitHub (via git)" },
              upToDate: Boolean(local && local.hash === remoteHash),
              commits: local ? [{ hash: local.hash, shortHash: local.shortHash, message: local.subject, author: "local", date: local.date }] : []
            });
          }
        } catch {}
        return res.status(502).json({
          ok: false,
          local,
          repo: REPO_SLUG,
          error: `GitHub API HTTP ${resp.status}`
        });
      }
      const commits = await resp.json();
      const list = Array.isArray(commits)
        ? commits.map((c) => ({
            hash: c.sha,
            shortHash: String(c.sha || "").slice(0, 7),
            message: String(c.commit?.message || "").split("\n")[0].slice(0, 120),
            author: c.commit?.author?.name || "dev",
            date: c.commit?.author?.date || ""
          }))
        : [];
      const latest = list[0] || null;
      const upToDate = Boolean(local && latest && local.hash === latest.hash);
      res.json({
        ok: true,
        repo: REPO_SLUG,
        branch: BRANCH,
        local,
        latest,
        upToDate,
        commits: list
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        repo: REPO_SLUG,
        local,
        error: err.message || "Erreur vérification GitHub"
      });
    }
  });

  // POST /api/admin/update/apply
  router.post("/admin/update/apply", requireAdmin, async (req, res) => {
    try {
      const before = getLocalCommit();
      const fetchOut = runGit(["fetch", "origin", BRANCH], 30000);
      const mergeOut = runGit(["merge", "--ff-only", `origin/${BRANCH}`], 30000);
      const after = getLocalCommit();

      let tailwindOut = "";
      try {
        tailwindOut = execFileSync(
          "npx",
          ["@tailwindcss/cli", "-i", "./app/public/tw.conf", "-o", "./app/public/tailwind.css"],
          { cwd: process.cwd(), encoding: "utf8", timeout: 25000, stdio: ["ignore", "pipe", "pipe"] }
        ).trim();
      } catch {}

      await db.set("last_auto_update", {
        at: new Date().toISOString(),
        from: before?.shortHash || null,
        to: after?.shortHash || null
      });

      const updated = before?.hash !== after?.hash;
      res.json({
        ok: true,
        updated,
        from: before?.shortHash || null,
        to: after?.shortHash || null,
        message: updated
          ? `Mis à jour ${before?.shortHash} → ${after?.shortHash}. Redémarrez le panel pour charger le backend.`
          : "Déjà à jour.",
        output: [fetchOut, mergeOut, tailwindOut].filter(Boolean).join("\n").slice(0, 1000)
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err.stderr?.toString()?.slice(0, 400) || err.message || "Échec de la mise à jour"
      });
    }
  });
};
