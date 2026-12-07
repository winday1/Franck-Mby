import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Shield, Star, Users, ChevronRight, Award } from 'lucide-react';
import { ClubRatingVote, ClubSubscription, Match, PlayerRatingVote } from '../types';
import { computeClubAggregatedStats, computePlayerAggregatedStats, normalizeEntityKey } from '../utils/ratingsAndCards';
import { TeamLogo } from './TeamLogo';
import { PlayerTargetDescriptor } from './PlayerProfileModal';
import { ClubTargetDescriptor } from './ClubProfileModal';
import { DirectoryModalSkeleton, usePageSkeleton } from './Skeletons';

interface PlayersClubsDirectoryModalProps {
  isOpen: boolean;
  matches: Match[];
  allPlayerVotes: PlayerRatingVote[];
  allClubVotes: ClubRatingVote[];
  allClubSubscriptions: ClubSubscription[];
  currentUserId: string;
  onSelectPlayer: (player: PlayerTargetDescriptor) => void;
  onSelectClub: (club: ClubTargetDescriptor) => void;
  onClose: () => void;
}

export function PlayersClubsDirectoryModal({
  isOpen,
  matches,
  allPlayerVotes,
  allClubVotes,
  allClubSubscriptions,
  currentUserId,
  onSelectPlayer,
  onSelectClub,
  onClose,
}: PlayersClubsDirectoryModalProps) {
  const [tab, setTab] = useState<'players' | 'clubs'>('players');
  const [query, setQuery] = useState('');
  const showDirSkeleton = usePageSkeleton(false, isOpen, 200, tab);

  const { playerEntries, clubEntries } = useMemo(() => {
    const pMap = new Map<string, { name: string; clubName: string; position?: string; jersey?: string; photoUrl?: string }>();
    for (const v of allPlayerVotes) {
      const k = normalizeEntityKey(v.playerName);
      if (!pMap.has(k)) {
        pMap.set(k, {
          name: v.playerName,
          clubName: v.clubName,
          position: v.position,
          jersey: v.jersey,
          photoUrl: v.photoUrl,
        });
      }
    }

    const cMap = new Map<string, { name: string; league?: string; sport?: string }>();
    for (const m of matches) {
      const k1 = normalizeEntityKey(m.team1);
      const k2 = normalizeEntityKey(m.team2);
      if (!cMap.has(k1)) cMap.set(k1, { name: m.team1, league: m.league, sport: m.sport });
      if (!cMap.has(k2)) cMap.set(k2, { name: m.team2, league: m.league, sport: m.sport });
    }
    for (const v of allClubVotes) {
      const k = normalizeEntityKey(v.clubName);
      if (!cMap.has(k)) cMap.set(k, { name: v.clubName });
    }
    for (const s of allClubSubscriptions) {
      const k = normalizeEntityKey(s.clubName);
      if (!cMap.has(k)) cMap.set(k, { name: s.clubName });
    }

    const playersList = Array.from(pMap.values()).map((p) => ({
      ...p,
      stats: computePlayerAggregatedStats(p.name, allPlayerVotes, 7.5),
    }));
    playersList.sort((a, b) => b.stats.displayNote - a.stats.displayNote);

    const clubsList = Array.from(cMap.values()).map((c) => {
      const cKey = normalizeEntityKey(c.name);
      const subscribed = allClubSubscriptions.some(
        (s) => s.clubKey === cKey && s.userId === currentUserId
      );
      return {
        ...c,
        subscribed,
        stats: computeClubAggregatedStats(c.name, allClubVotes, allClubSubscriptions),
      };
    });
    clubsList.sort(
      (a, b) =>
        (b.subscribed ? 1 : 0) - (a.subscribed ? 1 : 0) ||
        b.stats.subscriberCount - a.stats.subscriberCount ||
        b.stats.totalVotes - a.stats.totalVotes
    );

    return { playerEntries: playersList, clubEntries: clubsList };
  }, [matches, allPlayerVotes, allClubVotes, allClubSubscriptions, currentUserId]);

  if (!isOpen || typeof document === 'undefined') return null;

  const q = query.trim().toLowerCase();
  const filteredPlayers = playerEntries.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || p.clubName.toLowerCase().includes(q)
  );
  const filteredClubs = clubEntries.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.league || '').toLowerCase().includes(q)
  );

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-lg rounded-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-slate-900">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <Award size={18} className="text-[#0284C7]" />
            <h2 className="text-sm font-black text-black">Notes Joueurs &amp; Clubs WeScore</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setTab('players')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                tab === 'players'
                  ? 'bg-[#0EA5E9] text-white shadow'
                  : 'text-slate-600'
              }`}
            >
              <Star size={13} />
              <span>Joueurs ({playerEntries.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('clubs')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                tab === 'clubs'
                  ? 'bg-[#0EA5E9] text-white shadow'
                  : 'text-slate-600'
              }`}
            >
              <Shield size={13} />
              <span>Clubs ({clubEntries.length})</span>
            </button>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === 'players'
                  ? 'Rechercher ou ouvrir n’importe quel joueur (ex: Mbappé)...'
                  : 'Rechercher un club (ex: Real Madrid, PSG)...'
              }
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-9 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0EA5E9]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {showDirSkeleton ? (
            <DirectoryModalSkeleton />
          ) : (
            <>
          {tab === 'players' && (
            <>
              {query.trim().length >= 2 &&
                !filteredPlayers.some(
                  (p) => p.name.toLowerCase() === query.trim().toLowerCase()
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPlayer({
                        name: query.trim(),
                        clubName: 'Club',
                        sport: 'Football',
                      });
                    }}
                    className="w-full p-3 rounded-2xl bg-sky-50 border border-[#0EA5E9]/40 flex items-center justify-between text-left hover:bg-sky-100 transition-colors"
                  >
                    <div>
                      <p className="text-xs font-black text-[#0284C7]">
                        Ouvrir la Page Joueur : &ldquo;{query.trim()}&rdquo;
                      </p>
                      <p className="text-[10px] text-slate-600">
                        Rechercher son profil officiel &amp; noter ce joueur
                      </p>
                    </div>
                    <ChevronRight size={16} className="text-[#0284C7]" />
                  </button>
                )}

              {filteredPlayers.length === 0 ? (
                <div className="text-center py-10 space-y-2 text-slate-500">
                  <Star size={28} className="mx-auto text-slate-300" />
                  <p className="text-xs font-bold text-slate-700">
                    Touchez un joueur sur la feuille d&apos;un match ou tapez son nom ci-dessus
                  </p>
                </div>
              ) : (
                filteredPlayers.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPlayer({
                        name: p.name,
                        clubName: p.clubName,
                        position: p.position,
                        jersey: p.jersey,
                        photoUrl: p.photoUrl,
                      });
                    }}
                    className="w-full p-3 rounded-2xl bg-white border border-slate-200 hover:border-[#0EA5E9] flex items-center justify-between gap-3 text-left transition-all"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden border border-slate-200 flex items-center justify-center shrink-0">
                        {p.photoUrl ? (
                          <img
                            src={p.photoUrl}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="text-xs font-black text-[#0284C7]">
                            {p.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {p.clubName} · {p.stats.totalFans} fan{p.stats.totalFans > 1 ? 's' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="px-2 py-1 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-black tabular-nums">
                        {p.stats.displayNote.toFixed(1)}/10
                      </span>
                      <ChevronRight size={15} className="text-slate-400" />
                    </div>
                  </button>
                ))
              )}
            </>
          )}

          {tab === 'clubs' && (
            <>
              {query.trim().length >= 2 &&
                !filteredClubs.some(
                  (c) => c.name.toLowerCase() === query.trim().toLowerCase()
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectClub({ name: query.trim(), sport: 'Football' });
                    }}
                    className="w-full p-3 rounded-2xl bg-sky-50 border border-[#0EA5E9]/40 flex items-center justify-between text-left hover:bg-sky-100 transition-colors"
                  >
                    <div>
                      <p className="text-xs font-black text-[#0284C7]">
                        Ouvrir la Page Club : &ldquo;{query.trim()}&rdquo;
                      </p>
                      <p className="text-[10px] text-slate-600">
                        Voir stade, classement, abonnés &amp; noter
                      </p>
                    </div>
                    <ChevronRight size={16} className="text-[#0284C7]" />
                  </button>
                )}

              {filteredClubs.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectClub({ name: c.name, league: c.league, sport: c.sport });
                  }}
                  className="w-full p-3 rounded-2xl bg-white border border-slate-200 hover:border-[#0EA5E9] flex items-center justify-between gap-3 text-left transition-all"
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <TeamLogo teamName={c.name} size="w-9 h-9" />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 truncate flex items-center space-x-1.5">
                        <span className="truncate">{c.name}</span>
                        {c.subscribed && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold shrink-0">
                            Abonné
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate flex items-center space-x-1.5">
                        {c.league && <span className="truncate">{c.league} ·</span>}
                        <span className="inline-flex items-center space-x-0.5">
                          <Users size={10} />
                          <span>{c.stats.subscriberCount}</span>
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {c.stats.overallAvg !== null && (
                      <span className="px-2 py-1 rounded-xl bg-sky-50 border border-sky-200 text-[#0284C7] text-xs font-black tabular-nums">
                        {c.stats.overallAvg.toFixed(1)}/10
                      </span>
                    )}
                    <ChevronRight size={15} className="text-slate-400" />
                  </div>
                </button>
              ))}
            </>
          )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
