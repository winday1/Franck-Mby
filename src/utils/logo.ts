// Helper to get real official team logos via TheSportsDB API with fallback
const logoCache: Record<string, string> = {};

export function getTeamLogo(_teamName: string): string {
  return '';
}

export async function getTeamLogoAsync(teamName: string): Promise<string> {
  if (!teamName) return '';
  const cleanName = teamName.trim();
  const cacheKey = cleanName.toLowerCase();

  if (logoCache[cacheKey]) {
    return logoCache[cacheKey];
  }

  // Well known football clubs mapping for instant fallback
  const logoMap: Record<string, string> = {
    'real madrid': 'https://a.espncdn.com/i/teamlogos/soccer/500/86.png',
    'barcelona': 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
    'fc barcelona': 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png',
    'psg': 'https://a.espncdn.com/i/teamlogos/soccer/500/1603.png',
    'paris saint-germain': 'https://a.espncdn.com/i/teamlogos/soccer/500/1603.png',
    'manchester city': 'https://a.espncdn.com/i/teamlogos/soccer/500/382.png',
    'manchester united': 'https://a.espncdn.com/i/teamlogos/soccer/500/360.png',
    'arsenal': 'https://a.espncdn.com/i/teamlogos/soccer/500/359.png',
    'liverpool': 'https://a.espncdn.com/i/teamlogos/soccer/500/364.png',
    'bayern munich': 'https://a.espncdn.com/i/teamlogos/soccer/500/132.png',
    'juventus': 'https://a.espncdn.com/i/teamlogos/soccer/500/111.png',
    'ac milan': 'https://a.espncdn.com/i/teamlogos/soccer/500/103.png',
    'inter milan': 'https://a.espncdn.com/i/teamlogos/soccer/500/110.png',
    'chelsea': 'https://a.espncdn.com/i/teamlogos/soccer/500/363.png',
    'tottenham': 'https://a.espncdn.com/i/teamlogos/soccer/500/367.png',
    'atletico madrid': 'https://a.espncdn.com/i/teamlogos/soccer/500/1068.png',
    'dortmund': 'https://a.espncdn.com/i/teamlogos/soccer/500/124.png',
    'marseille': 'https://a.espncdn.com/i/teamlogos/soccer/500/176.png',
    'lyon': 'https://a.espncdn.com/i/teamlogos/soccer/500/167.png',
    'monaco': 'https://a.espncdn.com/i/teamlogos/soccer/500/174.png',
    'napoli': 'https://a.espncdn.com/i/teamlogos/soccer/500/114.png',
    'lakers': 'https://a.espncdn.com/i/teamlogos/nba/500/lal.png',
    'warriors': 'https://a.espncdn.com/i/teamlogos/nba/500/gs.png',
    'bulls': 'https://a.espncdn.com/i/teamlogos/nba/500/chi.png',
    'celtics': 'https://a.espncdn.com/i/teamlogos/nba/500/bos.png',
  };

  if (logoMap[cacheKey]) {
    logoCache[cacheKey] = logoMap[cacheKey];
    return logoMap[cacheKey];
  }

  try {
    const response = await fetch(`https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(cleanName)}`);
    const data = await response.json();
    if (data && data.teams && data.teams.length > 0 && data.teams[0].strTeamBadge) {
      const badge = data.teams[0].strTeamBadge;
      logoCache[cacheKey] = badge;
      return badge;
    }
  } catch (err) {
    console.error('TheSportsDB API error:', err);
  }

  // Fallback
  return '';
}

export function getInitials(name: string): string {
  if (!name) return 'WD';
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 3);
}
