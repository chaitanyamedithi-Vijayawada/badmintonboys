import { Lock, Unlock, ArrowLeftRight, ChevronDown, ChevronUp, X } from 'lucide-react';
import { useState } from 'react';
import type { MatchRound } from '../../types';

interface RoundCardProps {
  round: MatchRound;
  isCurrentRound: boolean;
  isAdmin: boolean;
  onToggleLock: (roundNumber: number) => void;
  onSwapPlayers: (roundNumber: number, playerA: string, playerB: string) => void;
  allPlayingPlayers: string[];
  gamesPlayed: Record<string, number>;
  skillMap?: Record<string, string>;
}

function SkillBadge({ skill }: { skill?: string }) {
  if (!skill) return null;
  const styles: Record<string, string> = {
    E: 'bg-emerald-900/40 text-emerald-400 border-emerald-700/30',
    I: 'bg-amber-900/40 text-amber-400 border-amber-700/30',
    B: 'bg-blue-900/40 text-blue-400 border-blue-700/30',
  };
  return (
    <span className={`text-[9px] font-bold px-1 py-0.5 rounded border ${styles[skill] ?? 'bg-slate-800 text-slate-400 border-slate-700'}`}>
      {skill}
    </span>
  );
}

function PlayerChip({
  name,
  gamesPlayed,
  skillMap,
  selected,
  onClick,
}: {
  name: string;
  gamesPlayed: Record<string, number>;
  skillMap?: Record<string, string>;
  selected?: boolean;
  onClick?: () => void;
}) {
  const skill = skillMap?.[name];
  return (
    <div
      onClick={onClick}
      className={`flex flex-col items-center gap-0.5 ${onClick ? 'cursor-pointer' : ''} ${
        selected ? 'ring-2 ring-cyan-400 rounded-lg p-1' : ''
      }`}
    >
      <div className="flex items-center gap-1">
        <span className={`text-sm ${selected ? 'text-cyan-300' : 'text-slate-200'}`}>{name}</span>
        <SkillBadge skill={skill} />
      </div>
      <span className="text-[9px] text-slate-500">{gamesPlayed[name] || 0}g</span>
    </div>
  );
}

export default function RoundCard({
  round,
  isCurrentRound,
  isAdmin,
  onToggleLock,
  onSwapPlayers,
  gamesPlayed,
  skillMap,
}: RoundCardProps) {
  const [expanded, setExpanded] = useState(isCurrentRound);
  const [swapMode, setSwapMode] = useState(false);
  const [playerA, setPlayerA] = useState<string | null>(null);
  const [playerB, setPlayerB] = useState<string | null>(null);

  // All players in this round (playing + resting)
  const allInRound = [
    ...round.assignments.flatMap(a => [...a.team1, ...a.team2]),
    ...round.resting,
  ];

  const handlePlayerSelect = (name: string) => {
    if (!playerA) {
      setPlayerA(name);
    } else if (playerA === name) {
      // Deselect
      setPlayerA(null);
    } else if (!playerB) {
      setPlayerB(name);
    } else {
      // Reset and start over
      setPlayerA(name);
      setPlayerB(null);
    }
  };

  const handleConfirmSwap = () => {
    if (!playerA || !playerB) return;
    onSwapPlayers(round.roundNumber, playerA, playerB);
    setSwapMode(false);
    setPlayerA(null);
    setPlayerB(null);
  };

  const handleCancelSwap = () => {
    setSwapMode(false);
    setPlayerA(null);
    setPlayerB(null);
  };

  const getPlayerPosition = (name: string): string => {
    for (const a of round.assignments) {
      if (a.team1.includes(name)) return `Court ${a.court} · Team A`;
      if (a.team2.includes(name)) return `Court ${a.court} · Team B`;
    }
    if (round.resting.includes(name)) return 'Resting';
    return '';
  };

  return (
    <div className={`neon-card !rounded-xl ${isCurrentRound ? '!border-cyan-700/50 hover:!border-cyan-500/60' : ''} mb-2 overflow-hidden`}>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between bg-transparent border-none cursor-pointer -m-4 p-4"
      >
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${isCurrentRound ? 'text-cyan-400' : 'text-slate-300'}`}>
            Round {round.roundNumber}
          </span>
          {round.locked && <Lock size={12} className="text-amber-400" />}
          {isCurrentRound && (
            <span className="text-[10px] bg-cyan-900/40 text-cyan-400 px-2 py-0.5 rounded-full font-medium">Current</span>
          )}
        </div>
        {expanded ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
      </button>

      {expanded && (
        <div className="pt-3 mt-3 border-t border-slate-800/40">
          {round.assignments.map((a, idx) => (
            <div key={idx} className="bg-slate-800/40 rounded-lg px-3 py-2.5 mb-2">
              <div className="text-[10px] text-slate-500 font-medium mb-2">Court {a.court}</div>
              <div className="flex items-center gap-2">
                {/* Team 1 */}
                <div className="flex-1 flex flex-col items-center gap-2">
                  <div className="text-[10px] text-emerald-400/60 font-medium">Team A</div>
                  <PlayerChip
                    name={a.team1[0]} gamesPlayed={gamesPlayed} skillMap={skillMap}
                    selected={playerA === a.team1[0] || playerB === a.team1[0]}
                    onClick={swapMode ? () => handlePlayerSelect(a.team1[0]) : undefined}
                  />
                  <div className="text-xs text-slate-600">+</div>
                  <PlayerChip
                    name={a.team1[1]} gamesPlayed={gamesPlayed} skillMap={skillMap}
                    selected={playerA === a.team1[1] || playerB === a.team1[1]}
                    onClick={swapMode ? () => handlePlayerSelect(a.team1[1]) : undefined}
                  />
                </div>

                {/* VS */}
                <div className="flex-shrink-0">
                  <span className="text-[10px] font-bold text-cyan-400 bg-cyan-400/10 px-1.5 py-0.5 rounded">VS</span>
                </div>

                {/* Team 2 */}
                <div className="flex-1 flex flex-col items-center gap-2">
                  <div className="text-[10px] text-blue-400/60 font-medium">Team B</div>
                  <PlayerChip
                    name={a.team2[0]} gamesPlayed={gamesPlayed} skillMap={skillMap}
                    selected={playerA === a.team2[0] || playerB === a.team2[0]}
                    onClick={swapMode ? () => handlePlayerSelect(a.team2[0]) : undefined}
                  />
                  <div className="text-xs text-slate-600">+</div>
                  <PlayerChip
                    name={a.team2[1]} gamesPlayed={gamesPlayed} skillMap={skillMap}
                    selected={playerA === a.team2[1] || playerB === a.team2[1]}
                    onClick={swapMode ? () => handlePlayerSelect(a.team2[1]) : undefined}
                  />
                </div>
              </div>
            </div>
          ))}

          {round.resting.length > 0 && (
            <div className="bg-amber-900/10 border border-amber-700/20 rounded-lg px-3 py-2 mb-2">
              <div className="text-[10px] text-amber-400/70 font-medium mb-1">
                🪑 Resting ({round.resting.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {round.resting.map(p => (
                  <div
                    key={p}
                    onClick={swapMode ? () => handlePlayerSelect(p) : undefined}
                    className={`flex items-center gap-1 bg-slate-800/60 rounded-full px-2 py-1 ${
                      swapMode ? 'cursor-pointer' : ''
                    } ${
                      playerA === p || playerB === p
                        ? 'ring-2 ring-cyan-400'
                        : ''
                    }`}
                  >
                    <span className="text-xs text-slate-300">{p}</span>
                    <SkillBadge skill={skillMap?.[p]} />
                    <span className="text-[9px] text-slate-500">({gamesPlayed[p] || 0}g)</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Swap mode UI */}
          {swapMode && (
            <div className="bg-slate-800/60 border border-cyan-700/30 rounded-xl px-3 py-3 mb-2">
              <div className="text-xs font-semibold text-cyan-400 mb-2">
                Select 2 players to swap
              </div>
              <div className="flex gap-2 mb-3">
                <div className={`flex-1 rounded-lg border px-2 py-1.5 text-xs ${playerA ? 'border-cyan-600 text-cyan-300' : 'border-slate-700 text-slate-500'}`}>
                  {playerA ? (
                    <div>
                      <div className="font-semibold">{playerA}</div>
                      <div className="text-[10px] text-slate-500">{getPlayerPosition(playerA)}</div>
                    </div>
                  ) : 'Player 1'}
                </div>
                <div className="flex items-center">
                  <ArrowLeftRight size={14} className="text-slate-500" />
                </div>
                <div className={`flex-1 rounded-lg border px-2 py-1.5 text-xs ${playerB ? 'border-cyan-600 text-cyan-300' : 'border-slate-700 text-slate-500'}`}>
                  {playerB ? (
                    <div>
                      <div className="font-semibold">{playerB}</div>
                      <div className="text-[10px] text-slate-500">{getPlayerPosition(playerB)}</div>
                    </div>
                  ) : 'Player 2'}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCancelSwap}
                  className="flex-1 py-1.5 rounded-lg bg-slate-700/50 text-slate-300 text-xs border border-slate-600/40"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmSwap}
                  disabled={!playerA || !playerB}
                  className="flex-1 py-1.5 rounded-lg bg-cyan-600 disabled:opacity-40 text-white text-xs font-semibold"
                >
                  Confirm Swap
                </button>
              </div>
            </div>
          )}

          {isAdmin && (
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => onToggleLock(round.roundNumber)}
                className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                  round.locked
                    ? 'border-amber-700/30 bg-amber-900/20 text-amber-400 hover:bg-amber-900/40'
                    : 'border-slate-700/60 bg-slate-800/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                {round.locked ? <><Unlock size={12} /> Unlock</> : <><Lock size={12} /> Lock</>}
              </button>
              {!round.locked && (
                <button
                  onClick={() => { setSwapMode(!swapMode); setPlayerA(null); setPlayerB(null); }}
                  className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                    swapMode
                      ? 'border-cyan-600 bg-cyan-900/30 text-cyan-400'
                      : 'border-slate-700/60 bg-slate-800/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowLeftRight size={12} /> {swapMode ? 'Cancel' : 'Swap'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}