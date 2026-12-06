import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateAutoMatches } from './server/autoMatchEngine.ts';
import { getMatchLineups, getMatchLiveEventsSummary } from './server/matchLineupEngine.ts';
import { getClubProfile, getPlayerBioProfile, checkRestrictedSportsName } from './server/playerClubEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/matches/auto-sync', async (req, res) => {
    try {
      const rawTz = typeof req.query.tzOffset === 'string' ? Number(req.query.tzOffset) : 0;
      const tzOffset = Number.isFinite(rawTz) ? rawTz : 0;
      const result = await generateAutoMatches(tzOffset);
      res.json({
        ok: true,
        ...result,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur de synchronisation automatique';
      res.status(500).json({ ok: false, error: message, matches: [] });
    }
  });

  app.get('/api/matches/live-events', async (req, res) => {
    try {
      const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
      const ids = rawIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (ids.length === 0) {
        res.json({ ok: true, summaries: {} });
        return;
      }
      const summaries = await getMatchLiveEventsSummary(ids);
      res.json({ ok: true, summaries });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur événements en direct';
      res.status(500).json({ ok: false, error: message, summaries: {} });
    }
  });

  app.get('/api/matches/lineups', async (req, res) => {
    try {
      const team1 = typeof req.query.team1 === 'string' ? req.query.team1.trim().slice(0, 100) : '';
      const team2 = typeof req.query.team2 === 'string' ? req.query.team2.trim().slice(0, 100) : '';
      if (!team1 || !team2) {
        res.status(400).json({ ok: false, error: 'Les noms des deux équipes sont requis.' });
        return;
      }

      const eventId = typeof req.query.eventId === 'string' ? req.query.eventId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
      const league = typeof req.query.league === 'string' ? req.query.league.trim().slice(0, 120) : '';
      const sport = typeof req.query.sport === 'string' ? req.query.sport.trim().slice(0, 40) : 'Football';

      const result = await getMatchLineups({
        eventId: eventId || undefined,
        team1,
        team2,
        league: league || undefined,
        sport: sport || 'Football',
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Impossible de récupérer les compositions';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/club/profile', async (req, res) => {
    try {
      const teamName = typeof req.query.team === 'string' ? req.query.team.trim().slice(0, 100) : '';
      if (!teamName) {
        res.status(400).json({ ok: false, error: 'Nom du club requis.' });
        return;
      }
      const league = typeof req.query.league === 'string' ? req.query.league.trim().slice(0, 120) : '';
      const sport = typeof req.query.sport === 'string' ? req.query.sport.trim().slice(0, 40) : 'Football';
      const data = await getClubProfile({ teamName, league, sport });
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur profil club';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/player/profile', async (req, res) => {
    try {
      const playerName = typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 100) : '';
      if (!playerName) {
        res.status(400).json({ ok: false, error: 'Nom du joueur requis.' });
        return;
      }
      const clubName = typeof req.query.club === 'string' ? req.query.club.trim().slice(0, 100) : '';
      const sport = typeof req.query.sport === 'string' ? req.query.sport.trim().slice(0, 40) : 'Football';
      const data = await getPlayerBioProfile({ playerName, clubName, sport });
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur profil joueur';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/auth/check-name', async (req, res) => {
    try {
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
      if (!rawName) {
        res.status(400).json({ ok: false, blocked: false, error: 'Nom requis.' });
        return;
      }
      const result = await checkRestrictedSportsName(rawName);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur vérification nom';
      res.status(500).json({ ok: false, blocked: false, error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WeScore server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WeScore server:', err);
  process.exit(1);
});
