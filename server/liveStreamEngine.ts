import dns from 'dns/promises';
import net from 'net';

export interface ParsedStreamChannel {
  id: string;
  name: string;
  baseName: string;
  groupTitle: string;
  sportTag: 'Football' | 'Basketball' | 'Sports' | 'Autre';
  quality?: '4K' | 'FHD' | 'HD' | 'SD';
  logoUrl?: string;
  streamUrl: string;
  tvgId?: string;
  sourceType: 'm3u' | 'xtream' | 'direct';
  streamId?: string;
}

export interface XtreamConnectResult {
  ok: boolean;
  serverOrigin: string;
  categories: Array<{ id: string; name: string; count: number }>;
  channels: ParsedStreamChannel[];
  totalRaw: number;
  error?: string;
}

export interface M3uParseResult {
  ok: boolean;
  channels: ParsedStreamChannel[];
  groups: string[];
  totalRaw: number;
  error?: string;
}

export interface GameDayIcsEvent {
  id: string;
  title: string;
  teamLabel?: string;
  location?: string;
  description?: string;
  startIso: string;
  endIso?: string;
  startMs: number;
  endMs: number;
  status: 'live' | 'upcoming' | 'finished';
  countdownLabel: string;
}

export interface GameDayIcsResult {
  ok: boolean;
  calendarName?: string;
  events: GameDayIcsEvent[];
  error?: string;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::') return true;
    if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrBlockedIp(mapped);
    }
    return false;
  }

  return true;
}

export async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL invalide.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Seuls les liens HTTP ou HTTPS sont autorisés.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Hôte local ou réservé non autorisé.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error('Adresse IP privée ou locale non autorisée.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) {
      throw new Error("Impossible de résoudre le nom d'hôte.");
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        throw new Error('Adresse résolue vers un réseau privé non autorisé.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('non autorisé')) {
      throw err;
    }
    throw new Error("Nom de domaine introuvable ou inaccessible.");
  }

  return parsed;
}

// Sports-focused filtering inspired by easy-xtream-football
const SPORTS_KEYWORDS = [
  'foot',
  'football',
  'soccer',
  'futbol',
  'calcio',
  'sport',
  'sports',
  'esportes',
  'bein',
  'beinsport',
  'canal+ sport',
  'canal+ foot',
  'canal sport',
  'rmc sport',
  'dazn',
  'espn',
  'sky sport',
  'tnt sport',
  'eurosport',
  'arena sport',
  'supersport',
  'eleven',
  'ziggo sport',
  'viaplay sport',
  'premier league',
  'champions league',
  'ucl',
  'laliga',
  'la liga',
  'ligue 1',
  'serie a',
  'bundesliga',
  'europa league',
  'caf',
  'nba',
  'basket',
  'rugby',
  'gol',
  'movistar liga',
  'sport tv',
  'nova sport',
  'fox sport',
  'cbs sport',
  'tsn',
  'match tv',
  'setanta',
  'kora',
  'ssc',
  'ad sports',
  'alkass',
  'ontime sports',
  'arryadia',
];

const NON_SPORTS_EXCLUDE_KEYWORDS = [
  'vod',
  'movie',
  'movies',
  'film',
  'films',
  'cinema',
  'series',
  'serie',
  'kids',
  'cartoon',
  'music',
  'radio',
  'xxx',
  'adult',
  'news 24',
  'documentary',
];

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function classifySportsChannel(
  name: string,
  groupTitle = ''
): { isSports: boolean; sportTag: ParsedStreamChannel['sportTag'] } {
  const combined = `${normalizeForMatch(name)} ${normalizeForMatch(groupTitle)}`;
  if (!combined.trim()) return { isSports: false, sportTag: 'Autre' };

  const hasExcluded = NON_SPORTS_EXCLUDE_KEYWORDS.some((kw) => combined.includes(kw));
  const hasSportKw = SPORTS_KEYWORDS.some((kw) => combined.includes(kw));

  if (hasExcluded && !hasSportKw) {
    return { isSports: false, sportTag: 'Autre' };
  }

  if (
    combined.includes('nba') ||
    combined.includes('basket') ||
    combined.includes('euroleague')
  ) {
    return { isSports: true, sportTag: 'Basketball' };
  }

  if (
    combined.includes('foot') ||
    combined.includes('soccer') ||
    combined.includes('futbol') ||
    combined.includes('calcio') ||
    combined.includes('ligue 1') ||
    combined.includes('laliga') ||
    combined.includes('la liga') ||
    combined.includes('premier league') ||
    combined.includes('champions') ||
    combined.includes('serie a') ||
    combined.includes('bundesliga') ||
    combined.includes('gol') ||
    combined.includes('kora')
  ) {
    return { isSports: true, sportTag: 'Football' };
  }

  if (hasSportKw) {
    return { isSports: true, sportTag: 'Sports' };
  }

  return { isSports: false, sportTag: 'Autre' };
}

export function detectQualityBadge(name: string): ParsedStreamChannel['quality'] | undefined {
  const upper = name.toUpperCase();
  if (/\b(4K|UHD|2160P)\b/.test(upper)) return '4K';
  if (/\b(FHD|1080P|HEVC|H\.265)\b/.test(upper)) return 'FHD';
  if (/\b(HD|720P)\b/.test(upper)) return 'HD';
  if (/\b(SD|480P|LOW)\b/.test(upper)) return 'SD';
  return undefined;
}

export function normalizeChannelBaseName(name: string): string {
  return name
    .replace(/\b(4K|UHD|FHD|HD|SD|HEVC|H\.265|RAW|VIP|BACKUP|BK|1080P|720P)\b/gi, '')
    .replace(/[|•[\]()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseExtInfAttributes(line: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(line)) !== null) {
    attrs[match[1].toLowerCase()] = match[2];
  }
  return attrs;
}

export function parseM3uTextContent(rawText: string, sportsOnly = true): M3uParseResult {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const allChannels: ParsedStreamChannel[] = [];
  let pendingMeta: {
    name: string;
    groupTitle: string;
    logoUrl?: string;
    tvgId?: string;
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const attrs = parseExtInfAttributes(line);
      const commaIdx = line.lastIndexOf(',');
      const displayName =
        (commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '') ||
        attrs['tvg-name'] ||
        `Chaîne ${allChannels.length + 1}`;
      pendingMeta = {
        name: displayName.slice(0, 140),
        groupTitle: (attrs['group-title'] || 'Direct').slice(0, 80),
        logoUrl: attrs['tvg-logo']?.startsWith('http') ? attrs['tvg-logo'] : undefined,
        tvgId: attrs['tvg-id'] || undefined,
      };
      continue;
    }

    if (line.startsWith('#')) continue;

    if (line.startsWith('http://') || line.startsWith('https://')) {
      const meta = pendingMeta || {
        name: `Flux Direct ${allChannels.length + 1}`,
        groupTitle: 'Direct',
      };
      const cls = classifySportsChannel(meta.name, meta.groupTitle);
      allChannels.push({
        id: `m3u_${allChannels.length}_${Buffer.from(line).toString('base64url').slice(0, 10)}`,
        name: meta.name,
        baseName: normalizeChannelBaseName(meta.name) || meta.name,
        groupTitle: meta.groupTitle,
        sportTag: cls.sportTag,
        quality: detectQualityBadge(meta.name),
        logoUrl: meta.logoUrl,
        streamUrl: line,
        tvgId: meta.tvgId,
        sourceType: 'm3u',
      });
      pendingMeta = null;
    }
  }

  const filtered = sportsOnly
    ? allChannels.filter((c) => {
        const cls = classifySportsChannel(c.name, c.groupTitle);
        return cls.isSports;
      })
    : allChannels;

  // Group sports channels cleanly so Football comes first
  const sorted = filtered.slice(0, 300).sort((a, b) => {
    const rank = (tag: ParsedStreamChannel['sportTag']) =>
      tag === 'Football' ? 0 : tag === 'Sports' ? 1 : tag === 'Basketball' ? 2 : 3;
    return rank(a.sportTag) - rank(b.sportTag);
  });

  const groups = Array.from(new Set(sorted.map((c) => c.groupTitle))).slice(0, 40);

  return {
    ok: true,
    channels: sorted,
    groups,
    totalRaw: allChannels.length,
  };
}

export async function safePublicFetch(
  rawUrl: string,
  options?: { timeoutMs?: number; userAgent?: string }
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = (await assertSafePublicHttpUrl(rawUrl)).toString();
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const userAgent = options?.userAgent ?? 'WeScoreStream/1.0';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop < 4; hop++) {
      const res = await fetch(currentUrl, {
        headers: { 'User-Agent': userAgent },
        redirect: 'manual',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return { response: res, finalUrl: currentUrl };
        }
        const resolvedNext = new URL(location, currentUrl).toString();
        currentUrl = (await assertSafePublicHttpUrl(resolvedNext)).toString();
        continue;
      }

      return { response: res, finalUrl: currentUrl };
    }
    throw new Error('Trop de redirections réseau.');
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndParseM3uUrl(
  playlistUrl: string,
  sportsOnly = true
): Promise<M3uParseResult> {
  const { response: res } = await safePublicFetch(playlistUrl, { timeoutMs: 12_000 });
  if (!res.ok) {
    return {
      ok: false,
      channels: [],
      groups: [],
      totalRaw: 0,
      error: `Le serveur distant a répondu avec le code ${res.status}.`,
    };
  }
  const text = await res.text();
  if (text.length > 15_000_000) {
    return {
      ok: false,
      channels: [],
      groups: [],
      totalRaw: 0,
      error: 'Playlist trop volumineuse (max 15 Mo).',
    };
  }
  return parseM3uTextContent(text, sportsOnly);
}

export async function connectXtreamCodes(params: {
  serverUrl: string;
  username: string;
  password: string;
  sportsOnly?: boolean;
}): Promise<XtreamConnectResult> {
  const cleanUser = params.username.trim();
  const cleanPass = params.password.trim();
  if (!cleanUser || !cleanPass) {
    return {
      ok: false,
      serverOrigin: '',
      categories: [],
      channels: [],
      totalRaw: 0,
      error: 'Identifiant et mot de passe Xtream requis.',
    };
  }

  const parsedServer = await assertSafePublicHttpUrl(params.serverUrl);
  const serverOrigin = `${parsedServer.protocol}//${parsedServer.host}`;
  const basePath = parsedServer.pathname.replace(/\/+$/, '');
  const apiBase = `${serverOrigin}${basePath}/player_api.php`;

  const catUrl = `${apiBase}?username=${encodeURIComponent(cleanUser)}&password=${encodeURIComponent(cleanPass)}&action=get_live_categories`;
  const streamsUrl = `${apiBase}?username=${encodeURIComponent(cleanUser)}&password=${encodeURIComponent(cleanPass)}&action=get_live_streams`;

  const [catFetch, streamFetch] = await Promise.all([
    safePublicFetch(catUrl, { timeoutMs: 14_000 }),
    safePublicFetch(streamsUrl, { timeoutMs: 14_000 }),
  ]);
  const catRes = catFetch.response;
  const streamRes = streamFetch.response;

  if (!streamRes.ok) {
    return {
      ok: false,
      serverOrigin,
      categories: [],
      channels: [],
      totalRaw: 0,
      error: `Connexion Xtream refusée (${streamRes.status}). Vérifiez l'URL et vos identifiants.`,
    };
  }

  const rawCategories = catRes.ok
    ? ((await catRes.json()) as Array<{ category_id?: string | number; category_name?: string }>)
    : [];
  const rawStreams = (await streamRes.json()) as Array<{
    stream_id?: string | number;
    name?: string;
    stream_icon?: string;
    epg_channel_id?: string;
    category_id?: string | number;
  }>;

  if (!Array.isArray(rawStreams)) {
    return {
      ok: false,
      serverOrigin,
      categories: [],
      channels: [],
      totalRaw: 0,
      error: 'Réponse Xtream invalide ou identifiants incorrects.',
    };
  }

  const categoryNameById = new Map<string, string>();
  if (Array.isArray(rawCategories)) {
    for (const c of rawCategories) {
      if (c.category_id !== undefined && c.category_name) {
        categoryNameById.set(String(c.category_id), String(c.category_name));
      }
    }
  }

  const sportsOnly = params.sportsOnly !== false;
  const channels: ParsedStreamChannel[] = [];
  const catCount = new Map<string, number>();

  for (const s of rawStreams) {
    if (!s.stream_id || !s.name) continue;
    const catId = s.category_id !== undefined ? String(s.category_id) : '0';
    const groupTitle = categoryNameById.get(catId) || 'Direct';
    const cls = classifySportsChannel(s.name, groupTitle);
    if (sportsOnly && !cls.isSports) continue;

    const sid = String(s.stream_id);
    const streamUrl = `${serverOrigin}${basePath}/live/${encodeURIComponent(cleanUser)}/${encodeURIComponent(cleanPass)}/${encodeURIComponent(sid)}.m3u8`;

    channels.push({
      id: `xt_${sid}`,
      streamId: sid,
      name: s.name.trim().slice(0, 140),
      baseName: normalizeChannelBaseName(s.name) || s.name.trim(),
      groupTitle,
      sportTag: cls.sportTag,
      quality: detectQualityBadge(s.name),
      logoUrl: s.stream_icon && s.stream_icon.startsWith('http') ? s.stream_icon : undefined,
      streamUrl,
      tvgId: s.epg_channel_id || undefined,
      sourceType: 'xtream',
    });

    catCount.set(groupTitle, (catCount.get(groupTitle) || 0) + 1);
  }

  const sortedChannels = channels.slice(0, 350).sort((a, b) => {
    const rank = (tag: ParsedStreamChannel['sportTag']) =>
      tag === 'Football' ? 0 : tag === 'Sports' ? 1 : tag === 'Basketball' ? 2 : 3;
    return rank(a.sportTag) - rank(b.sportTag);
  });

  const categories = Array.from(catCount.entries())
    .map(([name, count]) => ({ id: name, name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);

  return {
    ok: true,
    serverOrigin,
    categories,
    channels: sortedChannels,
    totalRaw: rawStreams.length,
  };
}

export interface XtreamShortEpgEntry {
  title: string;
  start?: string;
  end?: string;
  description?: string;
}

export async function fetchXtreamShortEpg(params: {
  serverUrl: string;
  username: string;
  password: string;
  streamId: string;
}): Promise<{ ok: boolean; listings: XtreamShortEpgEntry[] }> {
  const cleanUser = params.username.trim();
  const cleanPass = params.password.trim();
  const cleanStreamId = params.streamId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUser || !cleanPass || !cleanStreamId) {
    return { ok: false, listings: [] };
  }

  const parsedServer = await assertSafePublicHttpUrl(params.serverUrl);
  const serverOrigin = `${parsedServer.protocol}//${parsedServer.host}`;
  const basePath = parsedServer.pathname.replace(/\/+$/, '');
  const epgUrl = `${serverOrigin}${basePath}/player_api.php?username=${encodeURIComponent(cleanUser)}&password=${encodeURIComponent(cleanPass)}&action=get_short_epg&stream_id=${encodeURIComponent(cleanStreamId)}&limit=4`;

  const { response } = await safePublicFetch(epgUrl, { timeoutMs: 8_000 });
  if (!response.ok) {
    return { ok: false, listings: [] };
  }
  const payload = (await response.json()) as {
    epg_listings?: Array<{
      title?: string;
      start?: string;
      end?: string;
      description?: string;
    }>;
  };
  const rawList = Array.isArray(payload?.epg_listings) ? payload.epg_listings : [];

  const decodeMaybeBase64 = (val?: string): string => {
    if (!val) return '';
    const trimmed = val.trim();
    if (/^[A-Za-z0-9+/=]{8,}$/.test(trimmed) && trimmed.length % 4 === 0) {
      try {
        const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
        if (decoded && !/\uFFFD/.test(decoded)) return decoded;
      } catch {
        // Fallback to raw
      }
    }
    return trimmed;
  };

  return {
    ok: true,
    listings: rawList.slice(0, 4).map((item) => ({
      title: decodeMaybeBase64(item.title) || 'Programme en direct',
      start: item.start,
      end: item.end,
      description: decodeMaybeBase64(item.description).slice(0, 200) || undefined,
    })),
  };
}

export function rewriteHlsManifestLines(
  manifestText: string,
  baseManifestUrl: string,
  proxyEndpointPrefix = '/api/streams/hls-proxy?url='
): string {
  const toProxyUrl = (rawRef: string): string => {
    try {
      const resolved = new URL(rawRef.trim(), baseManifestUrl).toString();
      return `${proxyEndpointPrefix}${encodeURIComponent(resolved)}`;
    } catch {
      return rawRef;
    }
  };

  return manifestText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_m, uriValue: string) => {
          return `URI="${toProxyUrl(uriValue)}"`;
        });
      }
      return toProxyUrl(trimmed);
    })
    .join('\n');
}

function parseIcsDateToMs(rawValue: string): number | null {
  const clean = rawValue.trim();
  // Format: YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS or YYYYMMDD
  const fullMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(clean);
  if (fullMatch) {
    const [, y, m, d, hh, mm, ss, z] = fullMatch;
    if (z === 'Z') {
      return Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    }
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)).getTime();
  }

  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
  }

  const fallback = Date.parse(clean);
  return Number.isFinite(fallback) ? fallback : null;
}

function formatGameDayCountdown(startMs: number, endMs: number, nowMs: number): {
  status: GameDayIcsEvent['status'];
  label: string;
} {
  if (nowMs >= startMs && nowMs <= endMs) {
    return { status: 'live', label: 'En direct maintenant' };
  }
  if (nowMs > endMs) {
    return { status: 'finished', label: 'Terminé' };
  }

  const diffMin = Math.max(1, Math.round((startMs - nowMs) / 60_000));
  if (diffMin < 60) {
    return { status: 'upcoming', label: `Coup d'envoi dans ${diffMin} min` };
  }
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) {
    return {
      status: 'upcoming',
      label: mins > 0 ? `Coup d'envoi dans ${hours}h ${mins}m` : `Coup d'envoi dans ${hours}h`,
    };
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return {
    status: 'upcoming',
    label: remHours > 0 ? `Dans ${days}j ${remHours}h` : `Dans ${days} jour${days > 1 ? 's' : ''}`,
  };
}

export function parseIcsTextContent(rawIcs: string, teamLabel?: string): GameDayIcsResult {
  // Unfold folded iCalendar lines per RFC 5545
  const unfolded = rawIcs.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.replace(/\r\n/g, '\n').split('\n');

  let calendarName: string | undefined;
  let inEvent = false;
  let cur: Record<string, string> = {};
  const events: GameDayIcsEvent[] = [];
  const nowMs = Date.now();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('X-WR-CALNAME:') && !inEvent) {
      calendarName = line.slice('X-WR-CALNAME:'.length).trim();
      continue;
    }

    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      cur = {};
      continue;
    }

    if (line === 'END:VEVENT') {
      inEvent = false;
      const title = (cur.SUMMARY || '').replace(/\\,/g, ',').replace(/\\n/g, ' ').trim();
      const startMs = cur.DTSTART ? parseIcsDateToMs(cur.DTSTART) : null;
      if (title && startMs !== null) {
        const endMs =
          (cur.DTEND ? parseIcsDateToMs(cur.DTEND) : null) || startMs + 2 * 60 * 60 * 1000;
        // Keep events from 12 hours ago up to 45 days ahead
        if (endMs >= nowMs - 12 * 60 * 60 * 1000 && startMs <= nowMs + 45 * 24 * 60 * 60 * 1000) {
          const gd = formatGameDayCountdown(startMs, endMs, nowMs);
          events.push({
            id: cur.UID || `ics_${events.length}_${startMs}`,
            title,
            teamLabel: teamLabel?.trim() || calendarName,
            location: cur.LOCATION?.replace(/\\,/g, ',').trim() || undefined,
            description: cur.DESCRIPTION?.replace(/\\n/g, ' ').replace(/\\,/g, ',').trim().slice(0, 180) || undefined,
            startIso: new Date(startMs).toISOString(),
            endIso: new Date(endMs).toISOString(),
            startMs,
            endMs,
            status: gd.status,
            countdownLabel: gd.label,
          });
        }
      }
      cur = {};
      continue;
    }

    if (inEvent) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const rawKey = line.slice(0, colonIdx);
        const key = rawKey.split(';')[0].toUpperCase();
        const val = line.slice(colonIdx + 1);
        cur[key] = val;
      }
    }
  }

  events.sort((a, b) => {
    const rank = (s: GameDayIcsEvent['status']) => (s === 'live' ? 0 : s === 'upcoming' ? 1 : 2);
    const diff = rank(a.status) - rank(b.status);
    if (diff !== 0) return diff;
    return a.startMs - b.startMs;
  });

  return {
    ok: true,
    calendarName: calendarName || teamLabel,
    events: events.slice(0, 60),
  };
}

export async function fetchAndParseIcsUrl(
  icsUrl: string,
  teamLabel?: string
): Promise<GameDayIcsResult> {
  const { response: res } = await safePublicFetch(icsUrl, {
    timeoutMs: 10_000,
    userAgent: 'WeScoreGameDay/1.0',
  });
  if (!res.ok) {
    return {
      ok: false,
      events: [],
      error: `Impossible de charger le calendrier (.ics) : code ${res.status}.`,
    };
  }
  const text = await res.text();
  if (text.length > 5_000_000) {
    return {
      ok: false,
      events: [],
      error: 'Fichier calendrier trop volumineux (max 5 Mo).',
    };
  }
  if (!text.includes('BEGIN:VCALENDAR')) {
    return {
      ok: false,
      events: [],
      error: 'Le lien fourni ne contient pas un calendrier iCalendar (.ics) valide.',
    };
  }
  return parseIcsTextContent(text, teamLabel);
}
