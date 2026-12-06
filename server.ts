import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateAutoMatches } from './server/autoMatchEngine.ts';
import { getMatchLineups, getMatchLiveEventsSummary } from './server/matchLineupEngine.ts';
import { getClubProfile, getPlayerBioProfile, checkRestrictedSportsName } from './server/playerClubEngine.ts';
import {
  getVestiaireDirectory,
  searchWorldClubs,
  searchWorldPlayers,
  warmVestiaireDirectory,
} from './server/vestiaireEngine.ts';
import {
  dispatchPushNotification,
  getRecentGoalEvents,
  getVapidPublicKey,
  removePushSubscriber,
  savePushSubscriber,
  ServerNotificationCategory,
  startLiveGoalWatcher,
  updatePushSubscriberPreferences,
} from './server/pushEngine.ts';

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

  app.get('/api/vestiaire/directory', async (_req, res) => {
    try {
      const dir = await getVestiaireDirectory();
      res.json(dir);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur chargement Vestiaire';
      res.status(500).json({ ok: false, players: [], clubs: [], error: message });
    }
  });

  app.get('/api/vestiaire/search-players', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
      if (q.length < 2) {
        res.json({ ok: true, players: [] });
        return;
      }
      const players = await searchWorldPlayers(q);
      res.json({ ok: true, players });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur recherche joueurs';
      res.status(500).json({ ok: false, players: [], error: message });
    }
  });

  app.get('/api/vestiaire/search-clubs', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
      if (q.length < 2) {
        res.json({ ok: true, clubs: [] });
        return;
      }
      const clubs = await searchWorldClubs(q);
      res.json({ ok: true, clubs });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur recherche clubs';
      res.status(500).json({ ok: false, clubs: [], error: message });
    }
  });

  app.get('/api/push/vapid-public-key', async (_req, res) => {
    try {
      const publicKey = await getVapidPublicKey();
      res.json({ ok: true, publicKey });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur clé push';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/push/subscribe', async (req, res) => {
    try {
      const sub = req.body?.subscription;
      if (
        !sub ||
        typeof sub.endpoint !== 'string' ||
        !sub.endpoint.startsWith('https://') ||
        !sub.keys ||
        typeof sub.keys.p256dh !== 'string' ||
        typeof sub.keys.auth !== 'string'
      ) {
        res.status(400).json({ ok: false, error: 'Abonnement Push invalide.' });
        return;
      }

      const userId = typeof req.body?.userId === 'string' ? req.body.userId.slice(0, 120) : 'anon';
      const userName =
        typeof req.body?.userName === 'string' ? req.body.userName.slice(0, 80) : 'Supporter';
      const favoriteClub =
        typeof req.body?.favoriteClub === 'string'
          ? req.body.favoriteClub.slice(0, 100)
          : undefined;
      const favoritePlayers = Array.isArray(req.body?.favoritePlayers)
        ? req.body.favoritePlayers
            .filter((p: unknown): p is string => typeof p === 'string')
            .slice(0, 20)
        : undefined;

      const result = await savePushSubscriber({
        subscription: {
          endpoint: sub.endpoint.slice(0, 1000),
          expirationTime: typeof sub.expirationTime === 'number' ? sub.expirationTime : null,
          keys: {
            p256dh: sub.keys.p256dh.slice(0, 400),
            auth: sub.keys.auth.slice(0, 200),
          },
        },
        userId,
        userName,
        favoriteClub,
        favoritePlayers,
        prefs: req.body?.prefs && typeof req.body.prefs === 'object' ? req.body.prefs : undefined,
      });

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inscription push';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/push/preferences', async (req, res) => {
    try {
      const endpoint =
        typeof req.body?.endpoint === 'string' && req.body.endpoint.startsWith('https://')
          ? req.body.endpoint.slice(0, 1000)
          : undefined;
      const userId =
        typeof req.body?.userId === 'string' ? req.body.userId.slice(0, 120) : undefined;
      const favoriteClub =
        typeof req.body?.favoriteClub === 'string'
          ? req.body.favoriteClub.slice(0, 100)
          : undefined;
      const favoritePlayers = Array.isArray(req.body?.favoritePlayers)
        ? req.body.favoritePlayers
            .filter((p: unknown): p is string => typeof p === 'string')
            .slice(0, 20)
        : undefined;

      const result = await updatePushSubscriberPreferences({
        endpoint,
        userId,
        favoriteClub,
        favoritePlayers,
        prefs: req.body?.prefs && typeof req.body.prefs === 'object' ? req.body.prefs : undefined,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur préférences push';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
      if (!endpoint) {
        res.status(400).json({ ok: false, error: 'Endpoint requis.' });
        return;
      }
      const result = await removePushSubscriber(endpoint);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur désinscription push';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/push/dispatch', async (req, res) => {
    try {
      const allowedCats: ServerNotificationCategory[] = [
        'goals',
        'ratings',
        'chat',
        'prematch',
        'general',
      ];
      const category: ServerNotificationCategory = allowedCats.includes(req.body?.category)
        ? req.body.category
        : 'general';
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
      const body =
        typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 320) : '';
      if (!title || !body) {
        res.status(400).json({ ok: false, error: 'Titre et message requis.' });
        return;
      }

      const rawIcon = typeof req.body?.icon === 'string' ? req.body.icon.trim() : '';
      const safeIcon =
        rawIcon &&
        (rawIcon.startsWith('/') ||
          rawIcon.startsWith('https://') ||
          /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawIcon))
          ? rawIcon.slice(0, 2000)
          : '/pwa-192x192.png';

      const excludeUserId =
        typeof req.body?.excludeUserId === 'string'
          ? req.body.excludeUserId.slice(0, 120)
          : undefined;
      const targetUserIds = Array.isArray(req.body?.targetUserIds)
        ? req.body.targetUserIds
            .filter((u: unknown): u is string => typeof u === 'string')
            .slice(0, 50)
        : undefined;

      const rawData =
        req.body?.data && typeof req.body.data === 'object'
          ? (req.body.data as Record<string, unknown>)
          : null;
      const safeTargetTab: 'accueil' | 'scores' | 'chat' | 'profil' | undefined =
        rawData?.targetTab === 'accueil' ||
        rawData?.targetTab === 'scores' ||
        rawData?.targetTab === 'chat' ||
        rawData?.targetTab === 'profil'
          ? rawData.targetTab
          : undefined;
      const safeData = rawData
        ? {
            category,
            matchId:
              typeof rawData.matchId === 'string' ? rawData.matchId.slice(0, 80) : undefined,
            targetTab: safeTargetTab,
            playerName:
              typeof rawData.playerName === 'string'
                ? rawData.playerName.slice(0, 100)
                : undefined,
            clubName:
              typeof rawData.clubName === 'string' ? rawData.clubName.slice(0, 100) : undefined,
            senderId:
              typeof rawData.senderId === 'string' ? rawData.senderId.slice(0, 120) : undefined,
          }
        : undefined;

      const result = await dispatchPushNotification({
        category,
        title,
        body,
        icon: safeIcon,
        tag: typeof req.body?.tag === 'string' ? req.body.tag.slice(0, 80) : undefined,
        excludeUserId,
        targetUserIds,
        data: safeData,
      });

      res.json({ ok: true, ...result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur envoi push';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/live/goal-events', (req, res) => {
    const rawSince = typeof req.query.since === 'string' ? Number(req.query.since) : 0;
    const since = Number.isFinite(rawSince) ? rawSince : 0;
    res.json({ ok: true, goals: getRecentGoalEvents(since) });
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
    startLiveGoalWatcher();
    warmVestiaireDirectory();
  });
}

startServer().catch((err) => {
  console.error('Failed to start WeScore server:', err);
  process.exit(1);
});
