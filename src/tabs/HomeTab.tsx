import { useState, useCallback, useEffect, useRef } from 'react';
import { ChevronRight, UserPlus, X, Send, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFunds } from '../hooks/useFunds';
import { supabase } from '../lib/supabase';
import { getNextWeekday, formatDate, getWeekKey, makeInitials } from '../lib/constants';
import { getCutoffInfo, isVotingClosed, isSessionEndPassed, fetchServerTimeOffset } from '../lib/cutoff';
import type { Day, RsvpStatus, GuestLevel } from '../types';
import { notifyRsvp } from '../lib/notifications';
import ExtraSessionCard from '../components/ExtraSessionCard';
import BroadcastBanner from '../components/BroadcastBanner';

const LEVEL_LABELS: Record<GuestLevel, string> = { E: 'Experienced', I: 'Intermediate', B: 'Beginner' };
const LEVEL_COLORS: Record<GuestLevel, string> = {
  E: 'bg-emerald-900/50 text-emerald-400 border-emerald-700/40',
  I: 'bg-cyan-900/50 text-cyan-400 border-cyan-700/40',
  B: 'bg-amber-900/50 text-amber-400 border-amber-700/40',
};

const SAT_TIME = '7:00 AM – 9:00 AM';

function SessionCard({ day }: { day: Day }) {
  const { myName, rsvpData, guestData, setGuestData, courtData, settings, players, showToast, loadRSVPs, ratePerCourt, completeSession, completedSessions, verifyAdminPin, currentUser } = useApp();
  
  // Bring in your fresh funds ledger actions to handle side effects cleanly
  const { refresh: refreshFundsLedger } = useFunds(currentUser);

  const sessionCompleted = useRef(false);
  const [guestModal, setGuestModal] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestLevel, setGuestLevel] = useState<GuestLevel>('I');

  const isCancelled = settings[`cancelled_${day}`] === 'true';
  const votingLocked = settings[`voting_locked_${day}`] === 'true';
  const courts = courtData[day];
  const rsvps = rsvpData[day] ?? {};
  const guests = guestData[day] ?? [];

  const goingPlayers = Object.entries(rsvps).filter(([, s]) => s === 'going').map(([n]) => n);
  const notComingPlayers = Object.entries(rsvps).filter(([, s]) => s === 'skip').map(([n]) => n);
  const goingCount = goingPlayers.length + guests.length;
  const maxCapacity = courts.length * 4;
  const myStatus = myName ? rsvps[myName] : undefined;
  const { passed: cutoffPassed, label: cutoffLabel } = getCutoffInfo(day);
  const myGuests = guests.filter(g => g.brought_by === myName);
  const myGuestCount = myGuests.length;

  const date = day === 'saturday' ? getNextWeekday(6) : getNextWeekday(2);
  const dateStr = formatDate(date);

  let tueTime = SAT_TIME;
  let tueStartHour = 18;
  let tueEndHour = 20;
  if (day === 'tuesday') {
    try {
      const t = JSON.parse(settings.tue_time || '{}');
      tueTime = t.start && t.end ? `${t.start} – ${t.end}` : '6:00 PM – 8:00 PM';
      if (t.start) {
        const [hStr, rest] = t.start.split(':');
        const isPM = rest?.toUpperCase().includes('PM');
        let h = parseInt(hStr, 10);
        if (isPM && h !== 12) h += 12;
        if (!isPM && h === 12) h = 0;
        if (!isNaN(h)) tueStartHour = h;
      }
      if (t.end) {
        const [hStr, rest] = t.end.split(':');
        const isPM = rest?.toUpperCase().includes('PM');
        let h = parseInt(hStr, 10);
        if (isPM && h !== 12) h += 12;
        if (!isPM && h === 12) h = 0;
        if (!isNaN(h)) tueEndHour = h;
      }
    } catch {
      tueTime = '6:00 PM – 8:00 PM';
    }
  }
  const timeStr = day === 'saturday' ? SAT_TIME : tueTime;
  const votingClosed = isVotingClosed(day, 7, tueStartHour);

  const autoCancel = cutoffPassed && goingPlayers.length < 3;
  const sessionEnded = isSessionEndPassed(day, 9, tueEndHour);
  const week = getWeekKey();
  const alreadyCompleted = completedSessions.some(s => s.week === week && s.day === day);

  useEffect(() => {
    const runAutoFinalize = async () => {
      if (sessionEnded && !isCancelled && !autoCancel && goingPlayers.length >= 3 && !alreadyCompleted && !sessionCompleted.current) {
        sessionCompleted.current = true;
        
        // 1. Fire complete metadata generation function inside context
        await completeSession(day);
        
        // 2. Synchronize our financial transactions and remaining court hour hooks instantly
        await refreshFundsLedger();
      }
    };
    
    runAutoFinalize();
  }, [sessionEnded, isCancelled, autoCancel, goingPlayers.length, alreadyCompleted, day, completeSession, refreshFundsLedger]);

  const handleRsvp = useCallback(async (status: RsvpStatus) => {
    if (!myName) { showToast('Please select your name first'); return; }
    if (cutoffPassed && status === 'skip') { showToast('Cannot cancel after cutoff'); return; }
    const week = getWeekKey();
    await supabase.from('rsvps').upsert(
      { week, day, player_name: myName, status },
      { onConflict: 'week,day,player_name' }
    );
    if (status === 'going') {
      await supabase.from('attendance').upsert(
        { week, day, player_name: myName },
        { onConflict: 'week,day,player_name' }
      );
    } else if (status === 'skip') {
      await supabase.from('attendance').delete()
        .eq('week', week).eq('day', day).eq('player_name', myName);
    }
    await loadRSVPs();
    showToast(status === 'going' ? "You're in!" : "Marked as not coming");
    const totalGoing = Object.values(rsvpData[day]).filter(v => v === 'going').length;
    notifyRsvp(myName, day, status, status === 'going' ? totalGoing + 1 : totalGoing);
  }, [myName, day, cutoffPassed, showToast, loadRSVPs, rsvpData]);

  const handleAddGuest = useCallback(() => {
    if (!myName || myGuestCount >= 2) return;
    setGuestName('');
    setGuestLevel('I');
    setGuestModal(true);
  }, [myName, myGuestCount]);

  const handleConfirmAddGuest = useCallback(async () => {
    if (!myName) return;
    const name = guestName.trim() || `${myName}'s guest`;
    const newGuest = { name, level: guestLevel };
    const updatedGuests = [...myGuests.map(g => ({ name: g.name, level: g.level })), newGuest];
    setGuestModal(false);
    setGuestData(prev => {
      const existing = prev[day].filter(g => g.brought_by !== myName);
      return { ...prev, [day]: [...existing, ...updatedGuests.map(f => ({ ...f, brought_by: myName }))] };
    });
    const week = getWeekKey();
    await supabase.from('guests').upsert(
      { week, day, brought_by: myName, friends: JSON.stringify(updatedGuests) },
      { onConflict: 'week,day,brought_by' }
    );
    await loadRSVPs();
  }, [myName, guestName, guestLevel, myGuests, day, setGuestData, loadRSVPs]);

  const handleRemoveGuest = useCallback(async (index: number) => {
    if (!myName) return;
    if (cutoffPassed) { showToast('Cannot remove guests after cutoff'); return; }
    const updated = myGuests.filter((_, i) => i !== index);
    const week = getWeekKey();
    setGuestData(prev => {
      const existing = prev[day].filter(g => g.brought_by !== myName);
      return { ...prev, [day]: [...existing, ...updated.map(g => ({ name: g.name, brought_by: myName }))] };
    });
    if (updated.length === 0) {
      await supabase.from('guests').delete().eq('week', week).eq('day', day).eq('brought_by', myName);
    } else {
      await supabase.from('guests').upsert(
        { week, day, brought_by: myName, friends: JSON.stringify(updated.map(g => ({ name: g.name, level: g.level }))) },
        { onConflict: 'week,day,brought_by' }
      );
    }
    await loadRSVPs();
  }, [myName, day, myGuests, cutoffPassed, showToast, setGuestData, loadRSVPs]);

  const handleAdminRemovePlayer = useCallback(async (playerName: string) => {
    if (!verifyAdminPin()) return;
    if (!window.confirm(`Remove ${playerName} from ${day} session?`)) return;
    const week = getWeekKey();
    await supabase.from('rsvps').delete().eq('week', week).eq('day', day).eq('player_name', playerName);
    await supabase.from('attendance').delete().eq('week', week).eq('day', day).eq('player_name', playerName);
    await loadRSVPs();
    showToast(`${playerName} removed ✓`);
  }, [day, showToast, loadRSVPs, verifyAdminPin]);

  const handleAdminRemoveGuest = useCallback(async (broughtBy: string, index: number) => {
    if (!verifyAdminPin()) return;
    if (!window.confirm(`Remove guest of ${broughtBy}?`)) return;
    const week = getWeekKey();
    const hostGuests = guests.filter(g => g.brought_by === broughtBy);
    const updated = hostGuests.filter((_, i) => i !== index);
    if (updated.length === 0) {
      await supabase.from('guests').delete().eq('week', week).eq('day', day).eq('brought_by', broughtBy);
    } else {
      const friends = updated.map(g => ({ name: g.name }));
      await supabase.from('guests').upsert(
        { week, day, brought_by: broughtBy, friends: JSON.stringify(friends) },
        { onConflict: 'week,day,brought_by' }
      );
    }
    await loadRSVPs();
    showToast(`Guest removed ✓`);
  }, [day, guests, showToast, loadRSVPs, verifyAdminPin]);

  const sessionDatePast = date < new Date(new Date().setHours(0, 0, 0, 0));
  const isToday = date.toDateString() === new Date().toDateString();

  const statusColor = isCancelled || autoCancel
    ? 'bg-red-900/40 text-red-400'
    : alreadyCompleted
    ? 'bg-emerald-900/40 text-emerald-400'
    : sessionDatePast
    ? 'bg-slate-700/60 text-slate-500'
    : isToday && sessionEnded
    ? 'bg-slate-700/60 text-slate-500'
    : isToday && !sessionEnded
    ? 'bg-green-900/40 text-green-400'
    : votingLocked
    ? 'bg-amber-900/40 text-amber-400'
    : cutoffPassed
    ? 'bg-amber-900/40 text-amber-400'
    : 'bg-cyan-900/40 text-cyan-400';

  const statusLabel = isCancelled || autoCancel
    ? 'Cancelled'
    : alreadyCompleted
    ? 'Completed'
    : sessionDatePast
    ? 'Past'
    : isToday && sessionEnded
    ? 'Ended'
    : isToday && !sessionEnded
    ? 'Ongoing'
    : votingLocked
    ? 'Locked'
    : cutoffPassed
    ? 'Upcoming'
    : 'Open';

  const perPersonCost = goingCount > 0 ? (courts.length * ratePerCourt) / goingCount : 0;

  const allAttendees = [
    ...goingPlayers.map(n => ({ name: n, isGuest: false, broughtBy: undefined as string | undefined, level: undefined as GuestLevel | undefined })),
    ...guests.map(g => ({ name: g.name, isGuest: true, broughtBy: g.brought_by, level: g.level as GuestLevel | undefined })),
  ];

  return (
    <div className={`neon-card mb-3 ${day === 'saturday' ? 'card-cyan' : 'card-lime'} ${votingLocked ? '!border-amber-600/40' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="text-base font-semibold text-slate-100 capitalize">{day}</div>
          <div className="text-xs text-slate-400">{dateStr}</div>
          <div className="text-xs text-slate-400">{timeStr}</div>
        </div>
        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${statusColor}`}>{statusLabel}</span>
      </div>

      {sessionEnded && !alreadyCompleted && !isCancelled && !autoCancel && (
        <div className="bg-slate-800/60 border border-slate-700/40 rounded-xl px-4 py-3 mb-3 flex items-center gap-2.5">
          <Clock size={14} className="text-slate-400 flex-shrink-0 animate-pulse" />
          <div>
            <div className="text-xs font-semibold text-slate-300">Session ended — completing soon</div>
            <div className="text-xs text-slate-500 mt-0.5">Fees will be deducted shortly</div>
          </div>
        </div>
      )}

      {alreadyCompleted && (() => {
        const completedSession = completedSessions.find(s => s.week === week && s.day === day);
        const myPlayer = players.find(p => p.name === myName);
        const wasGoing = completedSession?.players?.includes(myName ?? '');
        const pp = completedSession?.per_person ?? perPersonCost;
        const myGuestsInSession = completedSession?.guests?.filter(g => g.brought_by === myName) ?? [];
        const totalDeducted = pp * (1 + myGuestsInSession.length);
        const newBal = myPlayer?.balance ?? 0;
        const oldBal = wasGoing ? newBal + totalDeducted : null;
        return (
          <div className="bg-emerald-900/20 border border-emerald-700/30 rounded-xl px-4 py-3 mb-3">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle size={13} className="text-emerald-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-emerald-400">Session completed — fees deducted</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <span>{completedSession?.players_count ?? goingCount} players</span>
              <span className="text-slate-600">·</span>
              <span>{completedSession?.courts_count ?? courts.length} court{(completedSession?.courts_count ?? courts.length) !== 1 ? 's' : ''}</span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400 font-medium">${pp.toFixed(2)}/person</span>
            </div>
            {myName && wasGoing && oldBal !== null && myPlayer && (
              <div className="mt-2 pt-2 border-t border-emerald-900/40">
                <div className="text-xs text-slate-500 mb-1.5">Your balance change</div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-300">${oldBal.toFixed(2)}</span>
                  <span className="text-xs text-slate-600">→</span>
                  <span className="text-xs text-red-400 font-medium">−${totalDeducted.toFixed(2)}</span>
                  {myGuestsInSession.length > 0 && (
                    <span className="text-xs text-slate-500">(+{myGuestsInSession.length} guest)</span>
                  )}
                  <span className="text-xs text-slate-600">→</span>
                  <span className={`text-sm font-bold ${newBal < 0 ? 'text-red-400' : newBal < 15 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    ${newBal.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
            {myName && !wasGoing && (
              <div className="text-xs text-slate-600 mt-1">You were not in this session</div>
            )}
          </div>
        );
      })()}

      {!isCancelled && !autoCancel && !alreadyCompleted && (
        <div className={`rounded-lg px-3 py-2 mb-3 text-xs flex items-center gap-1.5 ${
          cutoffPassed
            ? 'bg-amber-900/20 border border-amber-700/30 text-amber-400'
            : 'bg-cyan-900/20 border border-cyan-700/30 text-cyan-400'
        }`}>
          <Clock size={12} className="flex-shrink-0" />
          <span>{cutoffLabel}</span>
        </div>
      )}

      {(isCancelled || autoCancel) && (
        <div className="bg-red-900/20 border border-red-700/30 rounded-lg px-3 py-2 mb-3 text-xs text-red-400">
          {isCancelled ? 'Session cancelled by admin' : 'Session auto-cancelled (less than 3 players)'}
        </div>
      )}

      <div className="flex gap-1.5 mb-3 flex-wrap">
        {courts.map(c => (
          <span key={c} className="bg-cyan-900/30 text-cyan-400 text-xs font-semibold px-2 py-1 rounded-full border border-cyan-700/30">
            Court {c}
          </span>
        ))}
      </div>

      <div className="mb-3">
        <div className="flex justify-between text-xs text-slate-400 mb-1">
          <span>{goingCount} going</span>
          <span>Max {maxCapacity}</span>
        </div>
        <div className="progress-bar-wrap">
          <div className="progress-fill" style={{ width: `${Math.min(100, (goingCount / maxCapacity) * 100)}%` }} />
        </div>
      </div>

      {perPersonCost > 0 && (
        <div className="text-xs text-slate-400 mb-3">
          Est. cost: <span className="text-cyan-400 font-semibold">${perPersonCost.toFixed(2)}/person</span>
        </div>
      )}

      {!isCancelled && !autoCancel && !alreadyCompleted && (
        <>
          {(votingLocked || votingClosed) ? (
            <div style={{
              background: votingClosed ? 'rgba(239,68,68,0.08)' : 'rgba(251,191,36,0.08)',
              border: `1px solid ${votingClosed ? 'rgba(239,68,68,0.3)' : 'rgba(251,191,36,0.3)'}`,
              borderRadius: 12,
              padding: '12px 16px',
              marginBottom: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              <AlertCircle size={16} style={{ color: votingClosed ? '#f87171' : '#fbbf24', flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: votingClosed ? '#f87171' : '#fbbf24' }}>
                  {votingClosed ? 'Voting closed — 24h before session' : 'Voting locked by admin'}
                </div>
                <div style={{ fontSize: 11, color: '#78716c', marginTop: 2 }}>
                  {votingClosed ? 'RSVP is no longer available for this session' : 'Admin has disabled voting for this session'}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex gap-2 mb-2">
                <button
                  onClick={() => handleRsvp('going')}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                    myStatus === 'going'
                      ? 'bg-cyan-500 border-cyan-500 text-white shadow-[0_0_12px_rgba(34,211,238,0.3)]'
                      : 'bg-transparent border-slate-700 text-slate-300 hover:border-cyan-500/50'
                  }`}
                >
                  Going
                </button>
                {!cutoffPassed && (
                  <button
                    onClick={() => handleRsvp('skip')}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                      myStatus === 'skip'
                        ? 'bg-red-500/80 border-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.3)]'
                        : 'bg-transparent border-slate-700 text-slate-300 hover:border-red-500/50'
                    }`}
                  >
                    Not coming
                  </button>
                )}
              </div>
              {cutoffPassed && (
                <div className="flex items-start gap-1.5 mb-3 text-xs text-amber-400/80">
                  <AlertCircle size={12} className="flex-shrink-0 mt-0.5" />
                  <span>You can still join, but you cannot cancel after cutoff.</span>
                </div>
              )}
            </>
          )}
        </>
      )}

      {!isCancelled && !autoCancel && !alreadyCompleted && !votingLocked && !votingClosed && (myStatus === 'going' || myStatus === 'skip') && (
        <div className="bg-slate-800/60 rounded-xl px-4 py-3 mb-3">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <UserPlus size={14} className="text-slate-400" />
              <span className="text-xs text-slate-400">
                Guests ({myGuestCount}/2)
                {myStatus === 'skip' && (
                  <span className="text-amber-400 ml-1">— you'll be charged for your guests</span>
                )}
              </span>
            </div>
            {myGuestCount < 2 && (
              <button
                onClick={handleAddGuest}
                className="flex items-center gap-1 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              ><UserPlus size={12} /> Add guest</button>
            )}
          </div>
          {myGuests.map((g, i) => (
            <div key={i} className="flex items-center gap-2 mt-1.5">
              <div className="w-6 h-6 rounded-full bg-pink-900/40 text-pink-400 flex items-center justify-center text-xs font-semibold flex-shrink-0">G</div>
              <span className="text-sm text-slate-200 flex-1">{g.name}</span>
              {g.level && (
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${LEVEL_COLORS[g.level as GuestLevel]}`}>{g.level}</span>
              )}
              {!cutoffPassed && (
                <button
                  onClick={() => handleRemoveGuest(i)}
                  className="w-6 h-6 rounded-full bg-slate-700 hover:bg-red-900/60 text-slate-400 hover:text-red-400 flex items-center justify-center transition-colors"
                ><X size={12} /></button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Attendance — Going */}
      {(allAttendees.length > 0 || notComingPlayers.length > 0) && (
        <div>
          {allAttendees.length > 0 && (
            <>
              <div className="text-xs font-medium text-slate-500 mb-2">
                Attendance ({allAttendees.length})
              </div>
              <div className="flex flex-col gap-1.5 mb-3">
                {allAttendees.map((a, i) => {
                  const player = players.find(p => p.name === a.name);
                  const initials = a.isGuest ? 'G' : makeInitials(a.name);
                  const bg = a.isGuest ? 'rgba(14,116,144,0.2)' : (player?.color.bg ?? 'rgba(100,100,100,0.2)');
                  const fg = a.isGuest ? '#22d3ee' : (player?.color.fg ?? '#aaa');
                  const guestIndex = a.isGuest && a.broughtBy
                    ? guests.filter(g => g.brought_by === a.broughtBy).findIndex(g => g.name === a.name)
                    : -1;
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <span className="text-xs w-4 text-white">{i + 1}.</span>
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0"
                        style={{ background: bg, color: fg }}
                      >{initials}</div>
                      <span className="text-sm text-slate-300 flex-1 uppercase">{a.name}</span>
                      {a.isGuest && a.broughtBy && (
                        <span className="text-xs text-slate-500">by <span className="uppercase">{a.broughtBy}</span></span>
                      )}
                      {a.isGuest && a.level && (
                        <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${LEVEL_COLORS[a.level]}`}>{a.level}</span>
                      )}
                      {!a.isGuest && (
                        <button
                          onClick={() => handleAdminRemovePlayer(a.name)}
                          className="w-6 h-6 rounded-full bg-red-900/20 hover:bg-red-900/50 text-red-400/50 hover:text-red-400 flex items-center justify-center transition-colors"
                        ><X size={10} /></button>
                      )}
                      {a.isGuest && a.broughtBy && guestIndex >= 0 && (
                        <button
                          onClick={() => handleAdminRemoveGuest(a.broughtBy!, guestIndex)}
                          className="w-6 h-6 rounded-full bg-red-900/20 hover:bg-red-900/50 text-red-400/50 hover:text-red-400 flex items-center justify-center transition-colors"
                        ><X size={10} /></button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Not coming section */}
          {notComingPlayers.length > 0 && (
            <div className="mt-1">
              <div className="text-xs font-medium text-red-400/70 mb-2">
                Not coming ({notComingPlayers.length})
              </div>
              <div className="flex flex-col gap-1.5">
                {notComingPlayers.map((name, i) => {
                  const player = players.find(p => p.name === name);
                  const initials = makeInitials(name);
                  return (
                    <div key={name} className="flex items-center gap-2 opacity-50">
                      <span className="text-xs w-4 text-slate-600">{i + 1}.</span>
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0"
                        style={{ background: player?.color.bg ?? 'rgba(100,100,100,0.2)', color: player?.color.fg ?? '#aaa' }}
                      >{initials}</div>
                      <span className="text-sm text-slate-500 flex-1 line-through uppercase">{name}</span>
                      <button
                        onClick={() => handleAdminRemovePlayer(name)}
                        className="w-6 h-6 rounded-full bg-red-900/20 hover:bg-red-900/50 text-red-400/50 hover:text-red-400 flex items-center justify-center transition-colors"
                      ><X size={10} /></button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function HomeTab() {
  const { myName, players, setShowNamePicker, showToast, playerTransfers, loadPlayerTransfers, extraSessions } = useApp();
  const [activeDay, setActiveDay] = useState<Day>('saturday');
  const [submitting, setSubmitting] = useState(false);
  const [customAmount, setCustomAmount] = useState('50');

  useEffect(() => { fetchServerTimeOffset(); }, []);

  const myPlayer = players.find(p => p.name === myName);
  const myBalance = myPlayer?.balance ?? 0;
  const isLow = myBalance < 15;

  const myPendingTransfer = playerTransfers.find(
    t => t.player_name === myName && t.status === 'pending'
  );
  const myRecentConfirmed = playerTransfers.find(
    t => t.player_name === myName && t.status === 'confirmed'
      && (Date.now() - new Date(t.confirmed_at || t.created_at).getTime()) < 24 * 60 * 60 * 1000
  );

  const handleSubmitTransfer = async () => {
    if (!myName || submitting) return;
    if (myPendingTransfer) {
      showToast('You already have a pending transfer');
      return;
    }
    const parsed = parseFloat(customAmount);
    if (!parsed || parsed <= 0) {
      showToast('Enter a valid amount');
      return;
    }
    setSubmitting(true);
    await supabase.from('player_transfers').insert({
      player_name: myName,
      amount: parsed,
      recipient: 'Arun',
      method: 'Zelle',
      status: 'pending',
      notes: '',
    });
    await loadPlayerTransfers();
    setSubmitting(false);
    showToast(`Transfer of $${parsed.toFixed(2)} submitted! Admin will confirm soon.`);
  };

  return (
    <div className="px-4 pt-4">
      <BroadcastBanner />
      {!myName && (
        <button
          onClick={() => setShowNamePicker(true)}
          className="w-full bg-cyan-400/5 backdrop-blur-md border border-cyan-400/20 hover:border-cyan-400/50 transition-all rounded-2xl px-4 py-3 mb-3 flex items-center justify-between shadow-lg shadow-black/40"
          style={{ animation: 'heartbeat 1.6s ease-in-out infinite', transformOrigin: 'center' }}
        >
          <span className="text-sm text-cyan-400 font-medium">Get started -- who are you?</span>
          <ChevronRight size={16} className="text-cyan-400" />
        </button>
      )}

      {myName && myPlayer && (
        <div className={`neon-card !rounded-2xl mb-3 ${isLow ? 'card-rose' : 'card-emerald'}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs text-slate-400 mb-0.5">My Balance -- <span className="uppercase">{myName}</span></div>
              <div className={`text-2xl font-bold ${isLow ? 'text-red-400 blink' : 'text-emerald-400'}`}>
                ${myBalance.toFixed(2)}
              </div>
            </div>
            {myPendingTransfer && (
              <div className="flex items-center gap-1.5 bg-amber-900/30 border border-amber-700/30 text-amber-400 text-xs font-semibold px-3 py-1.5 rounded-lg">
                <Clock size={12} />
                Pending
              </div>
            )}
          </div>
          {isLow && (
            <div className="text-xs text-red-400 mb-2 flex items-center gap-1.5">
              <AlertCircle size={12} className="flex-shrink-0" />
              Balance low! Top up soon.
            </div>
          )}
          {!myPendingTransfer && (
            <div className="border-t border-slate-700/40 pt-3">
              <div className="text-xs text-slate-500 mb-2">Send payment via Interac e-Transfer to Arun, then notify below</div>
              <div className="flex items-center gap-2 bg-slate-800/60 border border-slate-700/40 rounded-xl px-3 py-2 mb-2">
                <div className="w-6 h-6 rounded-full bg-emerald-900/50 border border-emerald-700/40 flex items-center justify-center flex-shrink-0">
                  <span className="text-emerald-400 text-xs font-bold">$</span>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-500 leading-none mb-0.5">Interac e-Transfer</div>
                  <div className="text-xs font-semibold text-slate-200 truncate">arun.gedela@gmail.com</div>
                </div>
              </div>
              <div className="flex gap-2">
                <div className="relative w-28 flex-shrink-0">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-semibold pointer-events-none">$</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={customAmount}
                    onChange={e => setCustomAmount(e.target.value)}
                    className="w-full bg-slate-800/80 border border-slate-600/60 rounded-xl pl-7 pr-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500/60"
                    placeholder="50"
                  />
                </div>
                <button
                  onClick={handleSubmitTransfer}
                  disabled={submitting}
                  className="flex-1 flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors"
                >
                  <Send size={14} />
                  {submitting ? 'Submitting...' : 'Pay to Admin'}
                </button>
              </div>
            </div>
          )}
          {myPendingTransfer && (
            <div className="text-xs text-amber-400 mt-2 flex items-center gap-1.5">
              <Clock size={12} />
              Transfer of ${myPendingTransfer.amount.toFixed(2)} submitted -- waiting for admin confirmation
            </div>
          )}
          {myRecentConfirmed && !myPendingTransfer && (
            <div className="text-xs text-emerald-400 mt-2 flex items-center gap-1.5">
              <CheckCircle size={12} />
              Last transfer confirmed!
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 mb-4">
        {(['saturday', 'tuesday'] as Day[]).map(d => (
          <button
            key={d}
            onClick={() => setActiveDay(d)}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all capitalize ${
              activeDay === d
                ? d === 'tuesday'
                  ? 'bg-lime-500 border-lime-500 text-white shadow-[0_0_12px_rgba(132,204,22,0.25)]'
                  : 'bg-cyan-500 border-cyan-500 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                : 'bg-transparent border-slate-700/60 text-slate-400 hover:border-slate-500/50'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      <SessionCard day={activeDay} />

      {extraSessions
        .filter(s => {
          const end = new Date(`${s.session_date}T${s.end_time}`);
          return !s.cancelled && new Date() < end;
        })
        .map(s => (
          <ExtraSessionCard key={s.id} session={s} />
        ))
      }
      <div className="h-6" />
    </div>
  );
}