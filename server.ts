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
import {
  assertSafePublicHttpUrl,
  connectXtreamCodes,
  fetchAndParseIcsUrl,
  fetchAndParseM3uUrl,
  fetchXtreamShortEpg,
  parseIcsTextContent,
  parseM3uTextContent,
  rewriteHlsManifestLines,
  safePublicFetch,
} from './server/liveStreamEngine.ts';
import {
  isValidKind,
  sqliteDeleteById,
  sqliteDeleteByKind,
  sqliteGetAllRows,
  sqliteGetStats,
  sqliteUpsertRows,
} from './server/sqliteDb.ts';
import {
  analyzeMatchWithWeScoreAi,
  chatWithWeScoreAi,
} from './server/aiEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '2mb' }));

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

  // Live Streaming (Easy Xtream Football engine): Parse M3U / M3U+ URL or pasted content
  app.post('/api/streams/parse-m3u', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 1500) : '';
      const rawContent =
        typeof req.body?.rawContent === 'string' ? req.body.rawContent.slice(0, 2_000_000) : '';
      const sportsOnly = req.body?.sportsOnly !== false;

      if (!rawUrl && !rawContent) {
        res.status(400).json({
          ok: false,
          channels: [],
          groups: [],
          totalRaw: 0,
          error: 'Lien M3U ou contenu de playlist requis.',
        });
        return;
      }

      const result = rawUrl
        ? await fetchAndParseM3uUrl(rawUrl, sportsOnly)
        : parseM3uTextContent(rawContent, sportsOnly);
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur lecture playlist M3U';
      const isSecurityOrInput =
        message.includes('URL') ||
        message.includes('HTTP') ||
        message.includes('IP') ||
        message.includes('Hôte') ||
        message.includes('réseau') ||
        message.includes('Domaine') ||
        message.includes('domaine');
      res.status(isSecurityOrInput ? 400 : 500).json({
        ok: false,
        channels: [],
        groups: [],
        totalRaw: 0,
        error: message,
      });
    }
  });

  // Live Streaming (Easy Xtream Football engine): Connect Xtream Codes server (stateless, never saved)
  app.post('/api/streams/xtream-connect', async (req, res) => {
    try {
      const serverUrl =
        typeof req.body?.serverUrl === 'string' ? req.body.serverUrl.trim().slice(0, 500) : '';
      const username =
        typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 160) : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password.trim().slice(0, 160) : '';
      const sportsOnly = req.body?.sportsOnly !== false;

      if (!serverUrl || !username || !password) {
        res.status(400).json({
          ok: false,
          serverOrigin: '',
          categories: [],
          channels: [],
          totalRaw: 0,
          error: 'Serveur, identifiant et mot de passe Xtream requis.',
        });
        return;
      }

      const result = await connectXtreamCodes({
        serverUrl,
        username,
        password,
        sportsOnly,
      });
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connexion Xtream impossible';
      res.status(400).json({
        ok: false,
        serverOrigin: '',
        categories: [],
        channels: [],
        totalRaw: 0,
        error: message,
      });
    }
  });

  // Live Streaming: Short EPG listing for an active Xtream channel
  app.post('/api/streams/xtream-epg', async (req, res) => {
    try {
      const serverUrl =
        typeof req.body?.serverUrl === 'string' ? req.body.serverUrl.trim().slice(0, 500) : '';
      const username =
        typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 160) : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password.trim().slice(0, 160) : '';
      const streamId =
        typeof req.body?.streamId === 'string' ? req.body.streamId.trim().slice(0, 80) : '';

      if (!serverUrl || !username || !password || !streamId) {
        res.status(400).json({ ok: false, listings: [] });
        return;
      }

      const result = await fetchXtreamShortEpg({
        serverUrl,
        username,
        password,
        streamId,
      });
      res.json(result);
    } catch {
      res.status(400).json({ ok: false, listings: [] });
    }
  });

  // Live Streaming: SSRF-safe HLS CORS proxy (.m3u8 manifest rewrite + media segment relay)
  app.get('/api/streams/hls-proxy', async (req, res) => {
    try {
      const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim().slice(0, 2000) : '';
      if (!rawTarget) {
        res.status(400).json({ ok: false, error: 'Paramètre url manquant.' });
        return;
      }

      await assertSafePublicHttpUrl(rawTarget);
      const { response: upstream, finalUrl } = await safePublicFetch(rawTarget, {
        timeoutMs: 10_000,
        userAgent: 'WeScoreStream/1.0',
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          error: `Flux source indisponible (${upstream.status}).`,
        });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const urlPathLower = new URL(finalUrl).pathname.toLowerCase();
      const isPlaylist =
        contentType.includes('mpegurl') ||
        contentType.includes('x-mpegurl') ||
        urlPathLower.endsWith('.m3u8') ||
        urlPathLower.endsWith('.m3u');

      const contentLengthHeader = Number(upstream.headers.get('content-length') || '0');
      if (contentLengthHeader > 15_000_000) {
        res.status(413).json({ ok: false, error: 'Segment ou flux trop volumineux.' });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (isPlaylist) {
        const manifestText = await upstream.text();
        if (manifestText.length > 5_000_000) {
          res.status(413).json({ ok: false, error: 'Manifest HLS trop volumineux.' });
          return;
        }
        const rewritten = rewriteHlsManifestLines(manifestText, finalUrl);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.send(rewritten);
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > 15_000_000) {
        res.status(413).json({ ok: false, error: 'Segment média trop volumineux.' });
        return;
      }
      if (contentType) {
        res.setHeader('Content-Type', contentType);
      } else {
        res.setHeader('Content-Type', 'video/mp2t');
      }
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur relais flux streaming';
      const isClientReject =
        message.includes('URL') ||
        message.includes('HTTP') ||
        message.includes('IP') ||
        message.includes('Hôte') ||
        message.includes('réseau') ||
        message.includes('Domaine') ||
        message.includes('domaine') ||
        message.includes('autorisé');
      res.status(isClientReject ? 400 : 502).json({ ok: false, error: message });
    }
  });

  // GameDay Addon engine: Parse .ics sports calendar URL or raw iCalendar text
  app.post('/api/gameday/parse-ics', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 1500) : '';
      const rawIcs =
        typeof req.body?.rawIcs === 'string' ? req.body.rawIcs.slice(0, 1_500_000) : '';
      const teamLabel =
        typeof req.body?.teamLabel === 'string' ? req.body.teamLabel.trim().slice(0, 100) : undefined;

      if (!rawUrl && !rawIcs) {
        res.status(400).json({
          ok: false,
          events: [],
          error: 'Lien .ics ou contenu iCalendar requis.',
        });
        return;
      }

      const result = rawUrl
        ? await fetchAndParseIcsUrl(rawUrl, teamLabel)
        : parseIcsTextContent(rawIcs, teamLabel);
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur lecture calendrier GameDay';
      res.status(400).json({ ok: false, events: [], error: message });
    }
  });

  // SQLite automatic fallback database (mirrors Supabase winday_data schema)
  app.get('/api/db/status', (_req, res) => {
    try {
      res.json(sqliteGetStats());
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur statut SQLite';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/db/all', (_req, res) => {
    try {
      const rows = sqliteGetAllRows();
      res.json({ ok: true, engine: 'sqlite', rows });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur lecture SQLite';
      res.status(500).json({ ok: false, error: message, rows: [] });
    }
  });

  app.post('/api/db/upsert', (req, res) => {
    try {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rows.length === 0) {
        res.json({ ok: true, count: 0 });
        return;
      }
      if (rows.length > 500) {
        res.status(400).json({ ok: false, error: 'Lot trop volumineux (max 500 entrées).' });
        return;
      }
      const result = sqliteUpsertRows(rows);
      res.json({ ok: true, engine: 'sqlite', count: result.count });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur écriture SQLite';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/db/delete', (req, res) => {
    try {
      const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
      if (!id) {
        res.status(400).json({ ok: false, error: 'Identifiant requis.' });
        return;
      }
      const result = sqliteDeleteById(id);
      res.json({ ok: true, engine: 'sqlite', changes: result.changes });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur suppression SQLite';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/db/clear-kind', (req, res) => {
    try {
      const kind = req.body?.kind;
      if (!isValidKind(kind)) {
        res.status(400).json({ ok: false, error: 'Catégorie invalide.' });
        return;
      }
      const result = sqliteDeleteByKind(kind);
      res.json({ ok: true, engine: 'sqlite', changes: result.changes });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur nettoyage SQLite';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // WeScore IA endpoints powered by @google/genai (server-side)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!message) {
        res.status(400).json({ ok: false, error: 'Veuillez écrire une question.' });
        return;
      }
      const history = Array.isArray(req.body?.history) ? req.body.history : [];
      const matchesContext =
        typeof req.body?.matchesContext === 'string' ? req.body.matchesContext : '';
      const result = await chatWithWeScoreAi({ message, history, matchesContext });
      res.json({ ok: true, reply: result.reply });
    } catch (err) {
      const anyErr = err as Error & { statusCode?: number };
      const status = anyErr?.statusCode && anyErr.statusCode >= 400 ? anyErr.statusCode : 500;
      res.status(status).json({
        ok: false,
        error: anyErr?.message || "Erreur lors de la réponse de WeScore IA.",
      });
    }
  });

  app.post('/api/ai/analyze-match', async (req, res) => {
    try {
      const match = req.body?.match;
      if (!match || typeof match.team1 !== 'string' || typeof match.team2 !== 'string') {
        res.status(400).json({ ok: false, error: 'Informations du match incomplètes.' });
        return;
      }
      const analysis = await analyzeMatchWithWeScoreAi({
        team1: match.team1.trim().slice(0, 100),
        team2: match.team2.trim().slice(0, 100),
        league: typeof match.league === 'string' ? match.league.slice(0, 100) : undefined,
        sport: typeof match.sport === 'string' ? match.sport.slice(0, 50) : undefined,
        date: typeof match.date === 'string' ? match.date.slice(0, 30) : undefined,
        time: typeof match.time === 'string' ? match.time.slice(0, 20) : undefined,
        score: typeof match.score === 'string' ? match.score.slice(0, 40) : undefined,
        prediction: typeof match.prediction === 'string' ? match.prediction.slice(0, 120) : undefined,
        odds: typeof match.odds === 'string' ? match.odds.slice(0, 20) : undefined,
        confidence: typeof match.confidence === 'number' ? match.confidence : undefined,
        status: typeof match.status === 'string' ? match.status.slice(0, 30) : undefined,
        analysisNote:
          typeof match.analysisNote === 'string' ? match.analysisNote.slice(0, 500) : undefined,
      });
      res.json({ ok: true, analysis });
    } catch (err) {
      const anyErr = err as Error & { statusCode?: number };
      const status = anyErr?.statusCode && anyErr.statusCode >= 400 ? anyErr.statusCode : 500;
      res.status(status).json({
        ok: false,
        error: anyErr?.message || "Erreur lors de l'analyse IA du match.",
      });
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

  let autoPublishRunning = false;
  const runServerAutoPublish = async () => {
    if (autoPublishRunning) return;
    autoPublishRunning = true;
    try {
      const result = await generateAutoMatches(0);
      const existingRows = sqliteGetAllRows();
      const deletedIds = new Set<string>();
      const existingMatches = new Map<string, Record<string, unknown>>();
      const existingCoupons = new Set<string>();

      for (const row of existingRows) {
        if (row.kind === 'settings' && row.id === 'auto_deleted_ids') {
          const ids = (row.payload as { ids?: unknown }).ids;
          if (Array.isArray(ids)) {
            ids.forEach((v) => {
              if (typeof v === 'string') deletedIds.add(v);
            });
          }
        } else if (row.kind === 'matches') {
          existingMatches.set(row.id, row.payload);
        } else if (row.kind === 'coupons') {
          existingCoupons.add(row.id);
        }
      }

      const toUpsert: Array<{
        id: string;
        kind: string;
        payload: Record<string, unknown>;
        created_at: number;
      }> = [];

      const nowTs = Date.now();
      for (const m of result.matches) {
        if (deletedIds.has(m.id)) continue;
        const prev = existingMatches.get(m.id);
        if (prev && prev.adminEdited) continue;
        if (prev && (prev.status === 'won' || prev.status === 'lost')) continue;
        const matchObj = prev
          ? {
              ...prev,
              date: m.date,
              time: m.time,
              isLive: m.isLive,
              isPreMatch: m.isPreMatch,
              score: m.isLive || m.status !== 'pending' ? m.score : (prev.score ?? m.score),
              status: m.status,
              resolvedDate: m.status !== 'pending' ? m.resolvedDate : prev.resolvedDate,
              resolvedTime: m.status !== 'pending' ? m.resolvedTime : prev.resolvedTime,
              analysisNote: m.analysisNote || prev.analysisNote,
            }
          : (m as unknown as Record<string, unknown>);
        toUpsert.push({
          id: m.id,
          kind: 'matches',
          payload: matchObj,
          created_at: nowTs,
        });
      }

      for (const c of result.coupons) {
        if (deletedIds.has(c.id)) continue;
        if (existingCoupons.has(c.id)) continue;
        toUpsert.push({
          id: c.id,
          kind: 'coupons',
          payload: c as unknown as Record<string, unknown>,
          created_at: nowTs,
        });
      }

      if (toUpsert.length > 0) {
        sqliteUpsertRows(toUpsert);
        console.log(
          `WeScore Auto-Publisher: ${result.matches.length} matchs & ${result.coupons.length} coupons synchronisés automatiquement`
        );
      }
    } catch (err) {
      console.warn('WeScore Auto-Publisher warning:', err instanceof Error ? err.message : err);
    } finally {
      autoPublishRunning = false;
    }
  };

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WeScore server running on http://0.0.0.0:${PORT}`);
    startLiveGoalWatcher();
    warmVestiaireDirectory();
    setTimeout(() => void runServerAutoPublish(), 1000);
    setInterval(() => void runServerAutoPublish(), 180_000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WeScore server:', err);
  process.exit(1);
});
