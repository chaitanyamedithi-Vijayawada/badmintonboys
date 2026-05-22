import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Play, ListOrdered, RotateCcw, AlertTriangle, Users, LayoutGrid } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { generateNextRound, updateTrackingFromRound, rebuildTrackingFromRounds } from '../lib/matchScheduler';
import { formatDate, getNextWeekday } from '../lib/constants';
import type { MatchRound, Day } from '../types';
import RoundCard from '../components/match/RoundCard';
import FairnessSummary from '../components/match/FairnessSummary';
import ExportMenu from '../components/match/ExportMenu';
import DownloadPDF from '../components/match/DownloadPDF';

export default function MatchTab() {
  const { rsvpData, guestData, courtData, pinVerified, verifyAdminPin, showToast, players } = useApp();

  const [activeDay, setActiveDay] = useState<Day>('saturday');
  const [rounds, setRounds] = useState<MatchRound[]>([]);
  const [totalRoundsSetting, setTotalRoundsSetting] = useState(10);
  const [gamesPlayed, setGamesPlayed] = useState<Record<string, number>>({});
  const [restCount, setRestCount] = useState<Record<string, number>>({});
  const [partnerHistory, setPartnerHistory] = useState<Record<string, number>>({});
  const [opponentHistory, setOpponentHistory] = useState<Record<string, number>>({});
  const [playerSnapshot, setPlayerSnapshot] = useState<string[]>([]);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showPlayerChangePrompt, setShowPlayerChangePrompt] = useState(false);
  const playerChangeAction = useRef<'keep' | 'reset' | null>(null);

  const isAdmin = pinVerified;

  const rsvps = rsvpData[activeDay] ?? {};
  const guests = guestData[activeDay] ?? [];
  const courts = courtData[activeDay];

  const activePlayers = useMemo(() => {
    const going = Object.entries(rsvps)
      .filter(([, s]) => s === 'going')
      .map(([n]) => n);
    const guestNames = guests.map(g => g.name);
    return [...going, ...guestNames];
  }, [rsvps, guests]);

  const guestNames = useMemo(() => guests.map(g => g.name), [guests]);

  const skillMap = useMemo(() => {
    const map: Record<string, string> = {};
    players.forEach(p => {
      if (p.skill) map[p.name] = p.skill;
    });
    return map;
  }, [players]);

  const courtCapacity = courts.length * 4;
  const needsSchedule = activePlayers.length > courtCapacity;
  const enoughPlayers = activePlayers.length >= 4;

  const date = activeDay === 'saturday' ? getNextWeekday(6) : getNextWeekday(2);
  const dateStr = formatDate(date);
  const sessionName = `Badminton Boys - ${activeDay.charAt(0).toUpperCase() + activeDay.slice(1)}`;

  const prevPlayersRef = useRef<string[]>([]);
  useEffect(() => {
    if (rounds.length === 0) {
      prevPlayersRef.current = activePlayers;
      return;
    }

    const prevSet = new Set(playerSnapshot);
    const currSet = new Set(activePlayers);
    const changed = activePlayers.length !== playerSnapshot.length ||
      activePlayers.some(p => !prevSet.has(p)) ||
      playerSnapshot.some(p => !currSet.has(p));

    if (changed && rounds.length > 0) {
      setShowPlayerChangePrompt(true);
    }
    prevPlayersRef.current = activePlayers;
  }, [activePlayers, playerSnapshot, rounds.length]);

  const handlePlayerChangeDecision = useCallback((action: 'keep' | 'reset') => {
    playerChangeAction.current = action;
    setShowPlayerChangePrompt(false);

    if (action === 'reset') {
      setRounds([]);
      const gp: Record<string, number> = {};
      const rc: Record<string, number> = {};
      activePlayers.forEach(p => { gp[p] = 0; rc[p] = 0; });
      setGamesPlayed(gp);
      setRestCount(rc);
      setPartnerHistory({});
      setOpponentHistory({});
      setPlayerSnapshot([]);
      showToast('Schedule reset for new player list');
    } else {
      const frozenRounds = rounds.filter(r => r.locked);
      const tracking = rebuildTrackingFromRounds(frozenRounds, activePlayers);
      setRounds(frozenRounds);
      setGamesPlayed(tracking.gamesPlayed);
      setRestCount(tracking.restCount);
      setPartnerHistory(tracking.partnerHistory);
      setOpponentHistory(tracking.opponentHistory);
      setPlayerSnapshot(activePlayers);
      showToast('Keeping locked rounds, adjusting future rounds');
    }
  }, [activePlayers, rounds, showToast]);

  const initTracking = useCallback(() => {
    const gp: Record<string, number> = {};
    const rc: Record<string, number> = {};
    activePlayers.forEach(p => { gp[p] = 0; rc[p] = 0; });
    setGamesPlayed(gp);
    setRestCount(rc);
    setPartnerHistory({});
    setOpponentHistory({});
    setPlayerSnapshot([...activePlayers]);
  }, [activePlayers]);

  const handleGenerateNextRound = useCallback(() => {
    if (!isAdmin && !verifyAdminPin()) return;
    if (!enoughPlayers) {
      showToast('At least 4 players are needed');
      return;
    }

    if (rounds.length === 0) initTracking();

    const currentPlayers = rounds.length === 0 ? activePlayers : playerSnapshot.length > 0 ? playerSnapshot : activePlayers;
    const currentGuests = guestNames;

    const newRound = generateNextRound(
      currentPlayers,
      courts,
      rounds,
      rounds.length === 0 ? {} : partnerHistory,
      rounds.length === 0 ? {} : opponentHistory,
      rounds.length === 0 ? Object.fromEntries(currentPlayers.map(p => [p, 0])) : restCount,
      rounds.length === 0 ? Object.fromEntries(currentPlayers.map(p => [p, 0])) : gamesPlayed,
      skillMap,
      currentGuests,
    );

    const updated = updateTrackingFromRound(
      newRound,
      rounds.length === 0 ? Object.fromEntries(currentPlayers.map(p => [p, 0])) : gamesPlayed,
      rounds.length === 0 ? Object.fromEntries(currentPlayers.map(p => [p, 0])) : restCount,
      rounds.length === 0 ? {} : partnerHistory,
      rounds.length === 0 ? {} : opponentHistory,
    );

    setRounds(prev => [...prev, newRound]);
    setGamesPlayed(updated.gamesPlayed);
    setRestCount(updated.restCount);
    setPartnerHistory(updated.partnerHistory);
    setOpponentHistory(updated.opponentHistory);
    if (rounds.length === 0) setPlayerSnapshot([...currentPlayers]);
  }, [isAdmin, verifyAdminPin, enoughPlayers, rounds, activePlayers, playerSnapshot, courts, partnerHistory, opponentHistory, restCount, gamesPlayed, initTracking, showToast, skillMap, guestNames]);

  const handlePrepareFullSchedule = useCallback(() => {
    if (!isAdmin && !verifyAdminPin()) return;
    if (!enoughPlayers) {
      showToast('At least 4 players are needed');
      return;
    }

    const currentPlayers = [...activePlayers];
    const currentGuests = guestNames;

    let gp: Record<string, number> = {};
    let rc: Record<string, number> = {};
    let ph: Record<string, number> = {};
    let oh: Record<string, number> = {};
    currentPlayers.forEach(p => { gp[p] = 0; rc[p] = 0; });

    const allRounds: MatchRound[] = [];

    for (let i = 0; i < totalRoundsSetting; i++) {
      const newRound = generateNextRound(
        currentPlayers, courts, allRounds, ph, oh, rc, gp, skillMap, currentGuests
      );
      allRounds.push(newRound);
      const updated = updateTrackingFromRound(newRound, gp, rc, ph, oh);
      gp = updated.gamesPlayed;
      rc = updated.restCount;
      ph = updated.partnerHistory;
      oh = updated.opponentHistory;
    }

    setRounds(allRounds);
    setGamesPlayed(gp);
    setRestCount(rc);
    setPartnerHistory(ph);
    setOpponentHistory(oh);
    setPlayerSnapshot(currentPlayers);
    showToast(`Generated ${totalRoundsSetting} rounds`);
  }, [isAdmin, verifyAdminPin, enoughPlayers, activePlayers, courts, totalRoundsSetting, showToast, skillMap, guestNames]);

  const handleReset = useCallback(() => {
    if (!isAdmin && !verifyAdminPin()) return;
    setShowResetConfirm(true);
  }, [isAdmin, verifyAdminPin]);

  const confirmReset = useCallback(() => {
    setRounds([]);
    setGamesPlayed({});
    setRestCount({});
    setPartnerHistory({});
    setOpponentHistory({});
    setPlayerSnapshot([]);
    setShowResetConfirm(false);
    showToast('Schedule reset');
  }, [showToast]);

  const handleToggleLock = useCallback((roundNumber: number) => {
    if (!isAdmin && !verifyAdminPin()) return;
    setRounds(prev => prev.map(r =>
      r.roundNumber === roundNumber ? { ...r, locked: !r.locked } : r
    ));
  }, [isAdmin, verifyAdminPin]);

  // ── SWAP PLAYERS ─────────────────────────────────────
  const handleSwapPlayers = useCallback((roundNumber: number, playerA: string, playerB: string) => {
    setRounds(prev => prev.map(r => {
      if (r.roundNumber !== roundNumber) return r;

      const newAssignments = r.assignments.map(a => ({
        ...a,
        team1: [...a.team1] as [string, string],
        team2: [...a.team2] as [string, string],
      }));
      const newResting = [...r.resting];

      const findPos = (name: string): { type: 'team1' | 'team2' | 'resting'; courtIdx: number; playerIdx: number } | null => {
        for (let i = 0; i < newAssignments.length; i++) {
          const idx1 = newAssignments[i].team1.indexOf(name);
          if (idx1 !== -1) return { type: 'team1', courtIdx: i, playerIdx: idx1 };
          const idx2 = newAssignments[i].team2.indexOf(name);
          if (idx2 !== -1) return { type: 'team2', courtIdx: i, playerIdx: idx2 };
        }
        const restIdx = newResting.indexOf(name);
        if (restIdx !== -1) return { type: 'resting', courtIdx: -1, playerIdx: restIdx };
        return null;
      };

      const posA = findPos(playerA);
      const posB = findPos(playerB);
      if (!posA || !posB) return r;

      const setPlayer = (
        pos: { type: 'team1' | 'team2' | 'resting'; courtIdx: number; playerIdx: number },
        name: string
      ) => {
        if (pos.type === 'resting') {
          newResting[pos.playerIdx] = name;
        } else if (pos.type === 'team1') {
          newAssignments[pos.courtIdx].team1[pos.playerIdx] = name;
        } else {
          newAssignments[pos.courtIdx].team2[pos.playerIdx] = name;
        }
      };

      setPlayer(posA, playerB);
      setPlayer(posB, playerA);

      return { ...r, assignments: newAssignments, resting: newResting };
    }));
    showToast(`Swapped ${playerA} ↔ ${playerB}`);
  }, [showToast]);

  const currentRoundIndex = rounds.length - 1;

  return (
    <div className="px-4 pt-4 pb-4">
      <div
  className="rounded-2xl px-4 py-3 border mb-4"
  style={{
    background: 'rgba(15, 23, 42, 0.7)',
    borderColor: 'rgba(34, 211, 238, 0.15)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.3)',
  }}
>
  <div className="text-lg font-bold text-slate-100 mb-0.5">Match Scheduler</div>
  <div className="text-xs text-slate-500">{sessionName} &middot; {dateStr}</div>
</div>
      <div className="flex gap-2 mb-4">
        {(['saturday', 'tuesday'] as Day[]).map(d => (
          <button
            key={d}
            onClick={() => {
              setActiveDay(d);
              if (rounds.length > 0) {
                setRounds([]);
                setGamesPlayed({});
                setRestCount({});
                setPartnerHistory({});
                setOpponentHistory({});
                setPlayerSnapshot([]);
              }
            }}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all capitalize ${
              activeDay === d
                ? 'bg-cyan-500 border-cyan-500 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                : 'bg-transparent border-slate-700/60 text-slate-400 hover:border-cyan-500/30'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      <div className="flex gap-2 mb-4">
        <div className="flex-1 neon-card !p-3">
          <div className="flex items-center gap-1.5 mb-0.5">
            <Users size={12} className="text-cyan-400" />
            <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wide">Players</span>
          </div>
          <div className="text-lg font-bold text-slate-100">{activePlayers.length}</div>
        </div>
        <div className="flex-1 neon-card !p-3">
          <div className="flex items-center gap-1.5 mb-0.5">
            <LayoutGrid size={12} className="text-lime-400" />
            <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wide">Courts</span>
          </div>
          <div className="text-lg font-bold text-slate-100">
            {courts.join(', ')}
            <span className="text-xs text-slate-500 font-normal ml-1">({courtCapacity} cap)</span>
          </div>
        </div>
      </div>

      {!enoughPlayers && (
        <div className="neon-card !border-amber-700/30 hover:!border-amber-500/50 mb-4 flex items-start gap-2">
          <AlertTriangle size={14} className="text-amber-400 mt-0.5 flex-shrink-0" />
          <span className="text-xs text-amber-400">At least 4 players are needed to schedule doubles matches.</span>
        </div>
      )}

      {enoughPlayers && rounds.length === 0 && needsSchedule && (
        <div className="neon-card !border-cyan-700/30 hover:!border-cyan-500/50 mb-4">
          <div className="text-xs text-cyan-300 mb-1">
            More players ({activePlayers.length}) than court capacity ({courtCapacity}).
          </div>
          <div className="text-xs text-cyan-400 font-medium">Prepare a fair match schedule?</div>
        </div>
      )}

      {enoughPlayers && (
        <div className="space-y-2 mb-4">
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Rounds:</label>
            <input
              type="number"
              min={1}
              max={20}
              value={totalRoundsSetting}
              onChange={e => setTotalRoundsSetting(Math.min(20, Math.max(1, parseInt(e.target.value) || 1)))}
              className="w-16 bg-slate-800/80 border border-slate-700/60 rounded-lg px-2 py-1.5 text-sm text-slate-200 text-center"
            />
          </div>

          <div className="flex gap-2 flex-wrap">
            <button
              onClick={handleGenerateNextRound}
              className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white transition-colors shadow-[0_0_12px_rgba(34,211,238,0.2)]"
            >
              <Play size={14} /> Generate Next Round
            </button>
            <button
              onClick={handlePrepareFullSchedule}
              className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-lime-600 hover:bg-lime-500 text-white transition-colors shadow-[0_0_12px_rgba(163,230,53,0.2)]"
            >
              <ListOrdered size={14} /> Prepare Full Schedule
            </button>
            {rounds.length > 0 && (
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60 transition-colors"
              >
                <RotateCcw size={14} /> Reset
              </button>
            )}
          </div>
        </div>
      )}

      {rounds.length > 0 && (
        <>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-500">
              Round {rounds.length} of {totalRoundsSetting}
            </span>
            {isAdmin && (
              <div className="flex items-center gap-2">
                <ExportMenu
                  rounds={rounds}
                  currentRoundIndex={currentRoundIndex}
                  sessionName={sessionName}
                  dateStr={dateStr}
                  playerCount={activePlayers.length}
                  courts={courts}
                  gamesPlayed={gamesPlayed}
                />
                <DownloadPDF
                  rounds={rounds}
                  sessionName={sessionName}
                  dateStr={dateStr}
                  playerCount={activePlayers.length}
                  courts={courts}
                  gamesPlayed={gamesPlayed}
                />
              </div>
            )}
          </div>

          <div className="neon-card !p-3 mb-3">
            <div className="text-[10px] text-slate-500 font-medium mb-1.5 uppercase tracking-wide">Games Played</div>
            <div className="flex flex-wrap gap-1">
              {(playerSnapshot.length > 0 ? playerSnapshot : activePlayers).map(p => {
                const gp = gamesPlayed[p] || 0;
                return (
                  <span key={p} className="text-[10px] bg-slate-800/80 text-slate-300 px-1.5 py-0.5 rounded">
                    {p}: <span className="text-cyan-400 font-semibold">{gp}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {[...rounds].reverse().map(round => (
            <RoundCard
              key={round.roundNumber}
              round={round}
              isCurrentRound={round.roundNumber === rounds.length}
              isAdmin={isAdmin}
              onToggleLock={handleToggleLock}
              onSwapPlayers={handleSwapPlayers}
              allPlayingPlayers={playerSnapshot.length > 0 ? playerSnapshot : activePlayers}
              gamesPlayed={gamesPlayed}
              skillMap={skillMap}
            />
          ))}

          <FairnessSummary
            gamesPlayed={gamesPlayed}
            restCount={restCount}
            partnerHistory={partnerHistory}
            opponentHistory={opponentHistory}
            players={playerSnapshot.length > 0 ? playerSnapshot : activePlayers}
          />
        </>
      )}

      {showResetConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="neon-card !border-slate-600/50 !rounded-2xl !p-5 max-w-sm w-full shadow-2xl shadow-black/60">
            <div className="text-sm font-semibold text-slate-100 mb-2">Reset Schedule?</div>
            <div className="text-xs text-slate-400 mb-4">
              This will clear all generated rounds and scheduling history. Continue?
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-slate-700/60 bg-transparent text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmReset}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white border border-red-600 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {showPlayerChangePrompt && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="neon-card !border-slate-600/50 !rounded-2xl !p-5 max-w-sm w-full shadow-2xl shadow-black/60">
            <div className="text-sm font-semibold text-slate-100 mb-2">Player List Changed</div>
            <div className="text-xs text-slate-400 mb-4">
              Player list has changed. Keep previous rounds and adjust future rounds, or reset and start fresh?
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handlePlayerChangeDecision('keep')}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-slate-700/60 bg-transparent text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Keep & Adjust
              </button>
              <button
                onClick={() => handlePlayerChangeDecision('reset')}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white border border-red-600 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}