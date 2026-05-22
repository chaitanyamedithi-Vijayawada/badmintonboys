import { useState, useMemo } from 'react';
import { CheckCircle, Zap, UserPlus, X, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { makeInitials } from '../lib/constants';
import { supabase } from '../lib/supabase';
import type { Day, ExtraSession, ExtraSessionRsvp, GuestLevel } from '../types';

const LEVEL_LABELS: Record<GuestLevel, string> = { E: 'Experienced', I: 'Intermediate', B: 'Beginner' };
const LEVEL_COLORS: Record<GuestLevel, string> = {
  E: 'bg-emerald-900/50 text-emerald-400 border-emerald-700/40',
  I: 'bg-cyan-900/50 text-cyan-400 border-cyan-700/40',
  B: 'bg-amber-900/50 text-amber-400 border-amber-700/40',
};

interface SessionGroup {
  week: string;
  day: Day;
  date: string;
  players: string[];
  guests: { name: string; brought_by: string }[];
  courts: number[];
  totalCost: number;
  perPerson: number;
  totalPeople: number;
  isDeducted: boolean;
}

function getSessionDate(week: string, day: Day): string {
  if (week.match(/^\d{4}-\d{2}-\d{2}$/)) {
    const satDate = new Date(week + 'T00:00:00');
    if (day === 'tuesday') {
      satDate.setDate(satDate.getDate() - 4);
    }
    return satDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  const match = week.match(/^(\d{4})-W(\d+)$/);
  if (!match) return week;
  const year = parseInt(match[1], 10);
  const weekNum = parseInt(match[2], 10);
  const jan1 = new Date(year, 0, 1);
  const jan1Day = jan1.getDay();
  const daysToMonday = (jan1Day === 0 ? -6 : 1) - jan1Day;
  const week1Monday = new Date(year, 0, 1 + daysToMonday);
  const targetMonday = new Date(week1Monday);
  targetMonday.setDate(week1Monday.getDate() + (weekNum - 1) * 7);
  const dayOffset = day === 'saturday' ? 5 : 1;
  const targetDate = new Date(targetMonday);
  targetDate.setDate(targetMonday.getDate() + dayOffset);
  return targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface CompletedSessionLite {
  id?: string | number;
  week: string;
  day: Day;
  players_count: number;
  per_person: number;
  total_cost: number;
  courts: number[];
  auto_deducted?: boolean;
  guests?: { name: string; brought_by: string }[];
}

function groupAttendance(
  attendanceData: { id: string; week: string; day: Day; player_name: string; created_at: string }[],
  ratePerCourt: number,
  courtData: { saturday: number[]; tuesday: number[] },
  completedSessions: CompletedSessionLite[],
  totalSatGuests: number,
  totalTueGuests: number,
  currentWeek: string,
  satGuests: { name: string; brought_by: string }[],
  tueGuests: { name: string; brought_by: string }[]
): SessionGroup[] {
  const groups: Record<string, SessionGroup> = {};

  attendanceData.forEach(record => {
    const key = `${record.week}-${record.day}`;
    if (!groups[key]) {
      const courts = courtData[record.day] ?? [];
      const totalCost = courts.length * ratePerCourt;
      const completedRef = completedSessions.find(s => s.week === record.week && s.day === record.day);
      
      groups[key] = {
        week: record.week,
        day: record.day,
        date: getSessionDate(record.week, record.day),
        players: [],
        guests: [],
        courts,
        totalCost,
        perPerson: 0,
        totalPeople: 0,
        isDeducted: completedRef ? !!completedRef.auto_deducted : false,
      };
    }
    if (!groups[key].players.includes(record.player_name)) {
      groups[key].players.push(record.player_name);
    }
  });

  Object.values(groups).forEach(g => {
    const completed = completedSessions.find(s => s.week === g.week && s.day === g.day);
    if (completed && completed.players_count > 0) {
      g.totalCost = completed.total_cost;
      g.courts = completed.courts;
      g.guests = completed.guests || [];
      const actualCount = g.players.length + g.guests.length;
      g.totalPeople = actualCount;
      g.perPerson = completed.per_person || (actualCount > 0 ? g.totalCost / actualCount : 0);
    } else {
      const isCurrentWeek = g.week === currentWeek;
      const guestList = isCurrentWeek ? (g.day === 'saturday' ? satGuests : tueGuests) : [];
      g.guests = guestList;
      const guestsCount = isCurrentWeek ? (g.day === 'saturday' ? totalSatGuests : totalTueGuests) : 0;
      const totalPeople = g.players.length + guestsCount;
      g.totalPeople = totalPeople;
      g.perPerson = totalPeople > 0 ? g.totalCost / totalPeople : 0;
    }
  });

  return Object.values(groups).sort((a, b) => b.week.localeCompare(a.week));
}

export default function HistoryTab() {
  const {
    attendanceData, players, ratePerCourt, courtData,
    completedSessions, guestData, currentUser,
    loadAttendance, loadWallets, loadCompletedSessions, verifyAdminPin, showToast,
    extraSessions, extraSessionRsvps,
  } = useApp();
  
  const isAdmin = currentUser?.role === 'admin';

  const [selectedPlayer, setSelectedPlayer] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removingPlayer, setRemovingPlayer] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [guestForPlayer, setGuestForPlayer] = useState<string>('');
  const [guestName, setGuestName] = useState('');
  const [guestLevel, setGuestLevel] = useState<GuestLevel>('I');

  const currentWeek = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const daysUntilSat = (6 - day + 7) % 7;
    const thisSat = new Date(now);
    thisSat.setDate(now.getDate() + daysUntilSat);
    const yyyy = thisSat.getFullYear();
    const mm = String(thisSat.getMonth() + 1).padStart(2, '0');
    const dd = String(thisSat.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const totalSatGuests = guestData.saturday.length;
  const totalTueGuests = guestData.tuesday.length;

  const sessions = useMemo(() => {
    const combined = groupAttendance(
      attendanceData, ratePerCourt, courtData,
      completedSessions, totalSatGuests, totalTueGuests, currentWeek,
      guestData.saturday, guestData.tuesday
    );
    // Enforce strict history constraints: hide active/unfinalized week sessions from view
    return combined.filter(s => s.isDeducted || s.week !== currentWeek);
  }, [attendanceData, ratePerCourt, courtData, completedSessions, totalSatGuests, totalTueGuests, currentWeek, guestData]);

  const months = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach(s => {
      const d = new Date(s.date);
      if (!isNaN(d.getTime())) {
        set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
    });
    return Array.from(set).sort().reverse();
  }, [sessions]);

  const filtered = useMemo(() => {
    return sessions.filter(s => {
      if (selectedPlayer && !s.players.includes(selectedPlayer)) return false;
      if (selectedMonth) {
        const d = new Date(s.date);
        if (isNaN(d.getTime())) return true;
        const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        if (month !== selectedMonth) return false;
      }
      return true;
    });
  }, [sessions, selectedPlayer, selectedMonth]);

  const playerStats = useMemo(() => {
    if (!selectedPlayer) return null;
    const playerSessions = sessions.filter(s => s.players.includes(selectedPlayer));
    const totalPaid = playerSessions.reduce((sum, s) => sum + s.perPerson, 0);
    const sessionsCount = playerSessions.length;
    return { sessionsCount, totalPaid };
  }, [sessions, selectedPlayer]);

  const playerInfo = players.find(p => p.name === selectedPlayer);

  const handleAddPlayer = async (session: SessionGroup, playerName: string) => {
    if (adding) return;
    setAdding(true);
    try {
      const targetPlayer = players.find(p => p.name === playerName);
      if (!targetPlayer) throw new Error('Player profile not found');

      const completedSession = completedSessions.find(s => s.week === session.week && s.day === session.day);

      await supabase.from('attendance').upsert(
        { week: session.week, day: session.day, player_name: playerName },
        { onConflict: 'week,day,player_name' }
      );

      const chargeAmount = completedSession ? Number(completedSession.per_person) : session.perPerson;

      await supabase.from('transactions').insert({
        player_id: targetPlayer.id,
        type: 'match_charge',
        amount: -chargeAmount,
        session_id: completedSession ? String(completedSession.id) : null,
        note: `Late Adjustment — Match ${session.date}`,
      });

      await loadAttendance();
      await loadWallets();
      showToast(`${playerName} added to history rows ✓`);
      setAddingTo(null);
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    }
    setAdding(false);
  };

  const handleStartAdd = (key: string) => {
    if (!verifyAdminPin()) return;
    setAddingTo(addingTo === key ? null : key);
    setGuestMode(false);
    setGuestForPlayer('');
  };

  const handleRemovePlayer = async (session: SessionGroup, playerName: string) => {
    if (adding) return;
    if (!verifyAdminPin()) return;
    if (!window.confirm(`Remove ${playerName} from session records and reverse match charges?`)) return;
    setAdding(true);
    setRemovingPlayer(playerName);
    try {
      const targetPlayer = players.find(p => p.name === playerName);
      if (!targetPlayer) throw new Error('Player profile not found');

      await supabase.from('attendance')
        .delete()
        .eq('week', session.week)
        .eq('day', session.day)
        .eq('player_name', playerName);

      await supabase.from('transactions').insert({
        player_id: targetPlayer.id,
        type: 'top_up',
        amount: session.perPerson,
        note: `Reversal Credit — Removed from Match ${session.date}`,
      });

      await loadAttendance();
      await loadWallets();
      showToast(`${playerName} removed from match logs ✓`);
      setAddingTo(null);
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    }
    setAdding(false);
    setRemovingPlayer(null);
  };

  const handleAddGuest = async (session: SessionGroup) => {
    if (adding || !guestForPlayer) return;
    setAdding(true);
    try {
      const name = guestName.trim() || `${guestForPlayer}'s guest`;
      const hostPlayer = players.find(p => p.name === guestForPlayer);
      if (!hostPlayer) throw new Error('Host player profile not found');

      const completedSession = completedSessions.find(s => s.week === session.week && s.day === session.day);

      if (completedSession) {
        const existingGuests = completedSession.guests ?? [];
        const updatedGuests = [...existingGuests, { name, brought_by: guestForPlayer }];

        await supabase.from('completed_sessions').update({
          guests: updatedGuests,
        }).eq('id', completedSession.id);

        await supabase.from('transactions').insert({
          player_id: hostPlayer.id,
          type: 'match_charge',
          amount: -Number(completedSession.per_person),
          session_id: String(completedSession.id),
          note: `Guest Charge — ${name} hosted by ${guestForPlayer}`,
        });
      }

      await loadAttendance();
      await loadWallets();
      await loadCompletedSessions();
      showToast(`Guest ledger entry posted cleanly ✓`);
      setGuestMode(false);
      setGuestForPlayer('');
      setGuestName('');
      setAddingTo(null);
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    }
    setAdding(false);
  };

  const handleRemoveGuest = async (session: SessionGroup, guestIndex: number) => {
    if (adding) return;
    if (!verifyAdminPin()) return;
    const guest = session.guests[guestIndex];
    if (!window.confirm(`Evict guest ledger log and refund host player ${guest.brought_by}?`)) return;
    setAdding(true);
    try {
      const hostPlayer = players.find(p => p.name === guest.brought_by);
      if (!hostPlayer) throw new Error('Host profile missing');

      const completedSession = completedSessions.find(s => s.week === session.week && s.day === session.day);

      if (completedSession) {
        const updatedGuests = session.guests.filter((_, i) => i !== guestIndex);
        await supabase.from('completed_sessions').update({
          guests: updatedGuests,
          id: completedSession.id
        }).eq('id', completedSession.id);

        await supabase.from('transactions').insert({
          player_id: hostPlayer.id,
          type: 'top_up',
          amount: session.perPerson,
          note: `Guest Reversal — Evicted ${guest.name || 'Guest'} from ${session.date}`,
        });
      }

      await loadAttendance();
      await loadWallets();
      await loadCompletedSessions();
      showToast(`Guest record successfully reversed ✓`);
      setAddingTo(null);
    } catch (e: any) {
      showToast(`Error: ${e.message}`);
    }
    setAdding(false);
  };

  return (
    <div className="px-4 pt-4 pb-6">
      <div className="flex gap-2 mb-4">
        <select
          value={selectedPlayer}
          onChange={e => setSelectedPlayer(e.target.value)}
          className="flex-1 bg-slate-900/80 border border-slate-700/60 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none"
        >
          <option value="">All Players</option>
          {players.map(p => (
            <option key={p.name} value={p.name}>{p.name}</option>
          ))}
        </select>
        <select
          value={selectedMonth}
          onChange={e => setSelectedMonth(e.target.value)}
          className="flex-1 bg-slate-900/80 border border-slate-700/60 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none"
        >
          <option value="">All Months</option>
          {months.map(m => {
            const [year, mon] = m.split('-');
            const label = new Date(Number(year), Number(mon) - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            return <option key={m} value={m}>{label}</option>;
          })}
        </select>
      </div>

      {selectedPlayer && playerStats && playerInfo && (
        <div className="neon-card card-rose mb-4">
          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold"
              style={{ background: playerInfo.color?.bg ?? '#1e293b', color: playerInfo.color?.fg ?? '#fff' }}
            >{makeInitials(selectedPlayer)}</div>
            <div>
              <div className="text-base font-semibold text-slate-100">{selectedPlayer}</div>
              <div className="text-xs text-slate-400">Balance: <span className={playerInfo.balance < 15 ? 'text-red-400' : 'text-emerald-400'}>${playerInfo.balance.toFixed(2)}</span></div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-800/60 rounded-xl p-2.5">
              <div className="text-xs text-slate-400 mb-0.5">Sessions Played</div>
              <div className="text-xl font-bold text-cyan-400">{playerStats.sessionsCount}</div>
            </div>
            <div className="bg-slate-800/60 rounded-xl p-2.5">
              <div className="text-xs text-slate-400 mb-0.5">Total Owed</div>
              <div className="text-xl font-bold text-red-400">${playerStats.totalPaid.toFixed(2)}</div>
            </div>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-center text-slate-500 py-10">
          <div className="text-sm">No historical sessions stored yet</div>
        </div>
       ) :
       (
        <div className="flex flex-col gap-3">
          {filtered.map(session => {
            const key = `${session.week}-${session.day}`;
            const missingPlayers = players.filter(p => !session.players.includes(p.name));
            const isAddingHere = addingTo === key;

            return (
              <div key={key} className={`neon-card ${session.day === 'saturday' ? 'card-cyan' : 'card-lime'}`}>
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-semibold text-slate-100 capitalize">{session.day}</div>
                      <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-900/30 border border-emerald-700/30 px-2 py-0.5 rounded-full">
                        <Zap size={10} /> Live Log Balanced
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">{session.date}</div>
                    <div className="text-xs text-slate-500">{session.week}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-bold text-cyan-400">${session.totalCost.toFixed(2)}</div>
                    <div className="text-xs text-slate-400">{session.totalPeople > 0 ? `${session.totalPeople} people` : 'total'}</div>
                    {session.perPerson > 0 && (
                      <div className="text-xs text-emerald-400">${session.perPerson.toFixed(2)}/person</div>
                    )}
                  </div>
                </div>

                <div className="flex gap-1 mb-2 flex-wrap">
                  {session.courts.map(c => (
                    <span key={c} className="bg-cyan-900/30 text-cyan-400 text-xs px-2 py-0.5 rounded-full border border-cyan-700/30">
                      Court {c}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 mb-3">
                  {session.players.map(name => {
                    const p = players.find(pl => pl.name === name);
                    const initials = makeInitials(name);
                    return (
                      <div
                        key={name}
                        className="flex items-center gap-1.5 bg-slate-800/60 rounded-full px-2 py-1"
                        title={name}
                      >
                        <div
                          className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-semibold"
                          style={{ background: p?.color?.bg ?? 'rgba(100,100,100,0.2)', color: p?.color?.fg ?? '#aaa' }}
                        >{initials}</div>
                        <span className="text-xs text-slate-300 uppercase">{name}</span>
                        {isAdmin && isAddingHere && (
                          <button
                            onClick={() => handleRemovePlayer(session, name)}
                            disabled={adding && removingPlayer === name}
                            className="w-4 h-4 rounded-full bg-red-900/40 hover:bg-red-900/70 text-red-400/60 hover:text-red-400 flex items-center justify-center transition-colors"
                            title={`Remove ${name}`}
                          ><X size={9} /></button>
                        )}
                      </div>
                    );
                  })}
                  {session.guests.map((g, i) => (
                    <div
                      key={`guest-${i}`}
                      className="flex items-center gap-1.5 bg-amber-900/20 rounded-full px-2 py-1 border border-amber-700/30"
                      title={`${g.name} (by ${g.brought_by})`}
                    >
                      <div className="w-5 h-5 rounded-full bg-amber-900/50 flex items-center justify-center text-xs font-semibold text-amber-400">G</div>
                      <span className="text-xs text-amber-300 uppercase">{g.name || 'Guest'}</span>
                      <span className="text-xs text-amber-500/60">· {g.brought_by}</span>
                      {isAdmin && isAddingHere && (
                        <button
                          onClick={() => handleRemoveGuest(session, i)}
                          disabled={adding}
                          className="w-4 h-4 rounded-full bg-red-900/40 hover:bg-red-900/70 text-red-400/60 hover:text-red-400 flex items-center justify-center transition-colors"
                          title="Remove guest"
                        ><X size={9} /></button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Admin actions adjustment shelf wrapper */}
                {isAdmin && (
                  <div className="border-t border-slate-800/60 pt-2">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => { handleStartAdd(key); setGuestMode(false); }}
                        className={`flex items-center gap-1.5 text-xs transition-colors ${isAddingHere && !guestMode ? 'text-cyan-400' : 'text-slate-400 hover:text-cyan-400'}`}
                      >
                        {isAddingHere && !guestMode ? <><X size={12} /> Cancel</> : <><UserPlus size={12} /> Add player</>}
                      </button>
                      <button
                        onClick={() => {
                          if (isAddingHere && guestMode) { setAddingTo(null); setGuestMode(false); return; }
                          if (!verifyAdminPin()) return;
                          setAddingTo(key);
                          setGuestMode(true);
                          setGuestForPlayer(session.players[0] ?? '');
                          setGuestName('');
                        }}
                        className={`flex items-center gap-1.5 text-xs transition-colors ${isAddingHere && guestMode ? 'text-amber-400' : 'text-slate-400 hover:text-amber-400'}`}
                      >
                        {isAddingHere && guestMode ? <><X size={12} /> Cancel</> : <><Users size={12} /> Add guest</>}
                      </button>
                    </div>

                    {/* Add player execution panel shelf */}
                    {isAddingHere && !guestMode && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {missingPlayers.length === 0 ? (
                          <div className="text-xs text-slate-500">All members already logged</div>
                        ) : (
                          missingPlayers.map(p => (
                            <button
                              key={p.name}
                              onClick={() => handleAddPlayer(session, p.name)}
                              disabled={adding}
                              className="flex items-center gap-1.5 bg-cyan-900/30 hover:bg-cyan-900/50 border border-cyan-700/30 rounded-full px-2 py-1 transition-colors"
                            >
                              <div
                                className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-semibold"
                                style={{ background: p.color?.bg ?? '#334155', color: p.color?.fg ?? '#fff' }}
                              >{p.initials}</div>
                              <span className="text-xs text-cyan-300 uppercase">{p.name}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {/* Add guest execution panel shelf */}
                    {isAddingHere && guestMode && (
                      <div className="mt-3 bg-slate-800/50 rounded-xl p-3 flex flex-col gap-3">
                        <div>
                          <label className="text-xs text-slate-400 mb-1 block">Brought by</label>
                          <div className="flex flex-wrap gap-1.5">
                            {session.players.map(name => {
                              const p = players.find(pl => pl.name === name);
                              return (
                                <button
                                  key={name}
                                  onClick={() => setGuestForPlayer(name)}
                                  className={`flex items-center gap-1.5 rounded-full px-2 py-1 border text-xs transition-colors ${
                                    guestForPlayer === name
                                      ? 'bg-amber-900/40 border-amber-600/50 text-amber-300'
                                      : 'bg-slate-700/50 border-slate-600/40 text-slate-400'
                                  }`}
                                >
                                  <div
                                    className="w-4 h-4 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0"
                                    style={{ background: p?.color?.bg ?? '#1e293b', color: p?.color?.fg ?? '#aaa' }}
                                  >{makeInitials(name)}</div>
                                  <span className="uppercase">{name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 mb-1 block">Guest Identity Label</label>
                          <input
                            type="text"
                            value={guestName}
                            onChange={e => setGuestName(e.target.value)}
                            placeholder={guestForPlayer ? `${guestForPlayer}'s guest` : 'Guest identification name'}
                            className="w-full bg-slate-900/60 border border-slate-700/60 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 mb-1 block">Skill level</label>
                          <div className="flex gap-1.5">
                            {(['E', 'I', 'B'] as GuestLevel[]).map(lvl => (
                              <button
                                key={lvl}
                                onClick={() => setGuestLevel(lvl)}
                                className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                  guestLevel === lvl ? LEVEL_COLORS[lvl] : 'bg-transparent border-slate-700 text-slate-500'
                                }`}
                              >
                                <div>{lvl}</div>
                                <div className="text-xs font-normal opacity-75">{LEVEL_LABELS[lvl]}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                        <button
                          onClick={() => handleAddGuest(session)}
                          disabled={adding || !guestForPlayer}
                          className="w-full py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                        >
                          {adding ? 'Posting adjustments...' : 'Add Historical Guest Record'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
     )}

     {/* Extra sessions history module section */}
     {extraSessions.filter(s => {
       const end = new Date(`${s.session_date}T${s.end_time}`);
       return new Date() > end;
     }).length > 0 && (
       <>
         <div className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3 mt-4">
           Extra Session History
         </div>
         <div className="flex flex-col gap-3">
           {extraSessions
             .filter(s => {
               const end = new Date(`${s.session_date}T${s.end_time}`);
               return new Date() > end;
             })
             .sort((a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime())
             .map(s => {
               const rsvps = extraSessionRsvps.filter(r => r.session_id === s.id && r.status === 'going');
               const totalPeople = rsvps.length;
               const totalCost = s.courts.length * ratePerCourt;
               const perPerson = totalPeople > 0 ? totalCost / totalPeople : 0;
               const sessionDate = new Date(s.session_date + 'T00:00:00').toLocaleDateString('en-US', {
                 weekday: 'long', month: 'short', day: 'numeric', year: 'numeric'
               });

               return (
                 <div key={s.id} className="neon-card border-purple-700/20">
                   <div className="flex items-start justify-between mb-2">
                     <div>
                       <div className="flex items-center gap-2">
                         <div className="text-sm font-semibold text-slate-100">{s.title}</div>
                         <span className="text-xs px-2 py-0.5 rounded-full bg-purple-900/30 text-purple-400 border border-purple-700/30">Extra</span>
                       </div>
                       <div className="text-xs text-slate-400">{sessionDate}</div>
                       <div className="text-xs text-slate-500">{s.start_time} – {s.end_time}</div>
                     </div>
                     <div className="text-right">
                       <div className="text-base font-bold text-purple-400">${totalCost.toFixed(2)}</div>
                       <div className="text-xs text-slate-400">{totalPeople > 0 ? `${totalPeople} people` : 'total'}</div>
                       {perPerson > 0 && (
                         <div className="text-xs text-emerald-400">${perPerson.toFixed(2)}/person</div>
                       )}
                     </div>
                   </div>

                   <div className="flex gap-1 mb-2 flex-wrap">
                     {s.courts.map(c => (
                       <span key={c} className="bg-purple-900/30 text-purple-400 text-xs px-2 py-0.5 rounded-full border border-purple-700/30">
                         Court {c}
                       </span>
                     ))}
                   </div>

                   <div className="flex flex-wrap gap-1.5">
                     {rsvps.map(r => {
                       const p = players.find(pl => pl.name === r.player_name);
                       return (
                         <div
                           key={r.player_name}
                           className="flex items-center gap-1.5 bg-slate-800/60 rounded-full px-2 py-1"
                         >
                           <div
                             className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-semibold"
                             style={{ background: p?.color?.bg ?? 'rgba(100,100,100,0.2)', color: p?.color?.fg ?? '#aaa' }}
                           >{makeInitials(r.player_name)}</div>
                           <span className="text-xs text-slate-300 uppercase">{r.player_name}</span>
                         </div>
                       );
                     })}
                   </div>
                 </div>
               );
             })
           }
         </div>
       </>
     )}
   </div>
 );
}