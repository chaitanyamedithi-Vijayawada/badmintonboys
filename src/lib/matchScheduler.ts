import type { MatchAssignment, MatchRound } from '../types';

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function groupKey(players: string[]): string {
  return [...players].sort().join('::');
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function skillScore(p: string, skillMap: Record<string, string>): number {
  const s = skillMap[p];
  if (s === 'B') return 0;
  if (s === 'I') return 1;
  if (s === 'E') return 2;
  return 1;
}

function skillTier(p: string, skillMap: Record<string, string>): 'E' | 'I' | 'B' | 'U' {
  const s = skillMap[p];
  if (s === 'E') return 'E';
  if (s === 'I') return 'I';
  if (s === 'B') return 'B';
  return 'U';
}

// Score a team pairing — higher is better/more balanced
function pairScore(p1: string, p2: string, skillMap: Record<string, string>): number {
  const t1 = skillTier(p1, skillMap);
  const t2 = skillTier(p2, skillMap);
  if ((t1 === 'E' && t2 === 'B') || (t1 === 'B' && t2 === 'E')) return 10; // E+B best
  if ((t1 === 'E' && t2 === 'I') || (t1 === 'I' && t2 === 'E')) return 6;  // E+I good
  if ((t1 === 'I' && t2 === 'B') || (t1 === 'B' && t2 === 'I')) return 6;  // I+B good
  if (t1 === 'I' && t2 === 'I') return 3;                                    // I+I acceptable
  if (t1 === t2) return 0;                                                    // E+E or B+B avoid
  return 4;
}

// Pick the most balanced team split from 4 players
function buildBalancedTeams(
  courtPlayers: string[],
  skillMap: Record<string, string>,
): { team1: [string, string]; team2: [string, string] } {
  const [a, b, c, d] = courtPlayers;
  const pairings = [
    { team1: [a, b] as [string, string], team2: [c, d] as [string, string] },
    { team1: [a, c] as [string, string], team2: [b, d] as [string, string] },
    { team1: [a, d] as [string, string], team2: [b, c] as [string, string] },
  ];
  pairings.sort((x, y) => {
    const sx = pairScore(x.team1[0], x.team1[1], skillMap) + pairScore(x.team2[0], x.team2[1], skillMap);
    const sy = pairScore(y.team1[0], y.team1[1], skillMap) + pairScore(y.team2[0], y.team2[1], skillMap);
    return sy - sx;
  });
  return { team1: pairings[0].team1, team2: pairings[0].team2 };
}

function scoreCandidateRound(
  assignments: MatchAssignment[],
  resting: string[],
  partnerHistory: Record<string, number>,
  opponentHistory: Record<string, number>,
  courtGroupHistory: Record<string, number>,
  restCount: Record<string, number>,
  gamesPlayed: Record<string, number>,
  totalPlayers: number,
  courtCapacity: number,
): number {
  let penalty = 0;

  for (const a of assignments) {
    const pk1 = pairKey(a.team1[0], a.team1[1]);
    const pk2 = pairKey(a.team2[0], a.team2[1]);
    penalty += (partnerHistory[pk1] || 0) * 20;
    penalty += (partnerHistory[pk2] || 0) * 20;

    const opponents = [
      pairKey(a.team1[0], a.team2[0]), pairKey(a.team1[0], a.team2[1]),
      pairKey(a.team1[1], a.team2[0]), pairKey(a.team1[1], a.team2[1]),
    ];
    for (const ok of opponents) penalty += (opponentHistory[ok] || 0) * 8;

    const gk = groupKey([...a.team1, ...a.team2]);
    penalty += (courtGroupHistory[gk] || 0) * 25;
  }

  const fairRestShare = totalPlayers > courtCapacity
    ? Math.floor((totalPlayers - courtCapacity) / totalPlayers * 10) / 10
    : 0;

  for (const p of resting) {
    const extraRest = (restCount[p] || 0) - fairRestShare;
    if (extraRest > 0) penalty += extraRest * 5;
  }

  const minGames = Math.min(...Object.values(gamesPlayed), 999);
  for (const p of resting) {
    if ((gamesPlayed[p] || 0) <= minGames) penalty += 10;
  }

  return penalty;
}

function selectResting(
  players: string[],
  needToRest: number,
  restCount: Record<string, number>,
  gamesPlayed: Record<string, number>,
  skillMap: Record<string, string>,
  guestSet: Set<string>,
): { resting: string[]; active: string[] } {
  if (needToRest <= 0) return { resting: [], active: [...players] };

  const restPriority = (p: string): number => {
    if (guestSet.has(p)) return 0;
    const tier = skillTier(p, skillMap);
    if (tier === 'B') return 1;
    if (tier === 'I' || tier === 'U') return 2;
    return 3; // E rests last
  };

  const sorted = [...players].sort((a, b) => {
    const pd = restPriority(a) - restPriority(b);
    if (pd !== 0) return pd;
    const rd = (restCount[a] || 0) - (restCount[b] || 0);
    if (rd !== 0) return rd;
    return (gamesPlayed[b] || 0) - (gamesPlayed[a] || 0);
  });

  return { resting: sorted.slice(0, needToRest), active: sorted.slice(needToRest) };
}

function generateCandidateRound(
  players: string[],
  courts: number[],
  restCount: Record<string, number>,
  gamesPlayed: Record<string, number>,
  skillMap: Record<string, string>,
  isFreeMixRound: boolean,
  guestSet: Set<string>,
): { assignments: MatchAssignment[]; resting: string[] } {
  const courtCapacity = courts.length * 4;
  const needToRest = Math.max(0, players.length - courtCapacity);

  const { resting, active: activePlayers } = selectResting(
    players, needToRest, restCount, gamesPlayed, skillMap, guestSet
  );

  const assignments: MatchAssignment[] = [];

  if (isFreeMixRound) {
    // Rounds 1-3: random court assignment, but balanced teams within each court
    const shuffled = shuffle(activePlayers);
    for (let i = 0; i < courts.length; i++) {
      const courtPlayers = shuffled.slice(i * 4, i * 4 + 4);
      if (courtPlayers.length < 4) break;
      const { team1, team2 } = buildBalancedTeams(courtPlayers, skillMap);
      assignments.push({ court: courts[i], team1, team2 });
    }
  } else {
    // Rounds 4+: snake draft across courts so EVERY court gets a mix of skill levels
    // Sort by skill descending: E, E, I, I, B, B...
    const bySkill = [...activePlayers].sort((a, b) => skillScore(b, skillMap) - skillScore(a, skillMap));

    // Snake draft: player 0 → court 0, player 1 → court 1, player 2 → court 2,
    // player 3 → court 2, player 4 → court 1, player 5 → court 0, etc.
    // This ensures each court gets one E, one I, one B where possible
    const courtBuckets: string[][] = Array.from({ length: courts.length }, () => []);
    bySkill.forEach((player, idx) => {
      const cycle = Math.floor(idx / courts.length);
      const pos = idx % courts.length;
      const courtIdx = cycle % 2 === 0 ? pos : courts.length - 1 - pos;
      courtBuckets[courtIdx].push(player);
    });

    for (let i = 0; i < courts.length; i++) {
      const courtPlayers = shuffle(courtBuckets[i]);
      if (courtPlayers.length < 4) break;
      const { team1, team2 } = buildBalancedTeams(courtPlayers, skillMap);
      assignments.push({ court: courts[i], team1, team2 });
    }
  }

  return { assignments, resting };
}

export function generateNextRound(
  players: string[],
  courts: number[],
  existingRounds: MatchRound[],
  partnerHistory: Record<string, number>,
  opponentHistory: Record<string, number>,
  restCount: Record<string, number>,
  gamesPlayed: Record<string, number>,
  skillMap: Record<string, string> = {},
  guestNames: string[] = [],
): MatchRound {
  const roundNumber = existingRounds.length + 1;
  const courtCapacity = courts.length * 4;
  const isFreeMixRound = roundNumber <= 3;
  const guestSet = new Set(guestNames);

  // Main players first, guests fill remaining spots
  const mainPlayers = players.filter(p => !guestSet.has(p));
  const guests = players.filter(p => guestSet.has(p));
  const orderedPlayers = [...mainPlayers, ...guests];

  if (orderedPlayers.length < 4) {
    return { roundNumber, assignments: [], resting: [...orderedPlayers], locked: false };
  }

  // Build court group history
  const courtGroupHistory: Record<string, number> = {};
  for (const round of existingRounds) {
    for (const a of round.assignments) {
      const gk = groupKey([...a.team1, ...a.team2]);
      courtGroupHistory[gk] = (courtGroupHistory[gk] || 0) + 1;
    }
  }

  let bestCandidate: { assignments: MatchAssignment[]; resting: string[] } | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < 150; i++) {
    const candidate = generateCandidateRound(
      orderedPlayers, courts, restCount, gamesPlayed, skillMap, isFreeMixRound, guestSet
    );
    const score = scoreCandidateRound(
      candidate.assignments, candidate.resting,
      partnerHistory, opponentHistory, courtGroupHistory,
      restCount, gamesPlayed, orderedPlayers.length, courtCapacity,
    );
    if (score < bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return {
    roundNumber,
    assignments: bestCandidate?.assignments ?? [],
    resting: bestCandidate?.resting ?? [],
    locked: false,
  };
}

export function updateTrackingFromRound(
  round: MatchRound,
  gamesPlayed: Record<string, number>,
  restCount: Record<string, number>,
  partnerHistory: Record<string, number>,
  opponentHistory: Record<string, number>,
): {
  gamesPlayed: Record<string, number>;
  restCount: Record<string, number>;
  partnerHistory: Record<string, number>;
  opponentHistory: Record<string, number>;
} {
  const gp = { ...gamesPlayed };
  const rc = { ...restCount };
  const ph = { ...partnerHistory };
  const oh = { ...opponentHistory };

  for (const a of round.assignments) {
    for (const p of [...a.team1, ...a.team2]) gp[p] = (gp[p] || 0) + 1;
    const pk1 = pairKey(a.team1[0], a.team1[1]);
    const pk2 = pairKey(a.team2[0], a.team2[1]);
    ph[pk1] = (ph[pk1] || 0) + 1;
    ph[pk2] = (ph[pk2] || 0) + 1;
    const opponents = [
      pairKey(a.team1[0], a.team2[0]), pairKey(a.team1[0], a.team2[1]),
      pairKey(a.team1[1], a.team2[0]), pairKey(a.team1[1], a.team2[1]),
    ];
    for (const ok of opponents) oh[ok] = (oh[ok] || 0) + 1;
  }
  for (const p of round.resting) rc[p] = (rc[p] || 0) + 1;

  return { gamesPlayed: gp, restCount: rc, partnerHistory: ph, opponentHistory: oh };
}

export function rebuildTrackingFromRounds(
  rounds: MatchRound[],
  allPlayers: string[],
): {
  gamesPlayed: Record<string, number>;
  restCount: Record<string, number>;
  partnerHistory: Record<string, number>;
  opponentHistory: Record<string, number>;
} {
  let gamesPlayed: Record<string, number> = {};
  let restCount: Record<string, number> = {};
  let partnerHistory: Record<string, number> = {};
  let opponentHistory: Record<string, number> = {};

  for (const p of allPlayers) { gamesPlayed[p] = 0; restCount[p] = 0; }

  for (const round of rounds) {
    const updated = updateTrackingFromRound(round, gamesPlayed, restCount, partnerHistory, opponentHistory);
    gamesPlayed = updated.gamesPlayed;
    restCount = updated.restCount;
    partnerHistory = updated.partnerHistory;
    opponentHistory = updated.opponentHistory;
  }

  return { gamesPlayed, restCount, partnerHistory, opponentHistory };
}

export function formatRoundText(
  round: MatchRound,
  sessionName: string,
  dateStr: string,
  playerCount: number,
  courts: number[],
): string {
  const lines: string[] = [];
  lines.push(sessionName);
  lines.push(dateStr);
  lines.push(`Players: ${playerCount} | Courts: ${courts.join(', ')}`);
  lines.push('');
  lines.push(`Round ${round.roundNumber}`);
  for (const a of round.assignments) {
    lines.push(`Court ${a.court}: ${a.team1[0]} + ${a.team1[1]} vs ${a.team2[0]} + ${a.team2[1]}`);
  }
  if (round.resting.length > 0) lines.push(`Resting: ${round.resting.join(', ')}`);
  return lines.join('\n');
}

export function formatFullScheduleText(
  rounds: MatchRound[],
  sessionName: string,
  dateStr: string,
  playerCount: number,
  courts: number[],
  gamesPlayed: Record<string, number>,
): string {
  const lines: string[] = [];
  lines.push(sessionName);
  lines.push(dateStr);
  lines.push(`Players: ${playerCount} | Courts: ${courts.join(', ')}`);
  lines.push('');
  for (const round of rounds) {
    lines.push(`Round ${round.roundNumber}`);
    for (const a of round.assignments) {
      lines.push(`Court ${a.court}: ${a.team1[0]} + ${a.team1[1]} vs ${a.team2[0]} + ${a.team2[1]}`);
    }
    if (round.resting.length > 0) lines.push(`Resting: ${round.resting.join(', ')}`);
    lines.push('');
  }
  lines.push('Games Played Summary:');
  const entries = Object.entries(gamesPlayed).sort(([, a], [, b]) => b - a);
  lines.push(entries.map(([name, count]) => `${name}: ${count}`).join(' | '));
  return lines.join('\n');
}