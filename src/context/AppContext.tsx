// @refresh reset
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { COLORS, makeInitials, ADMIN_PIN, getWeekKey } from '../lib/constants';
import { notifySessionComplete, sendSessionEmail, registerPlayerForNotifications } from '../lib/notifications';
import type {
  Player, Day, RsvpData, GuestData, GuestEntry, CourtData, AttendanceRecord,
  CompletedSession, Payment, PlayerTransfer, CourtPayment, MiscExpense,
  FinanceHistoryEntry, ExtraSession, ExtraSessionRsvp, ExtraSessionGuest, TabId,
} from '../types';

interface AppContextValue {
  // Auth / identity
  myName: string;
  setMyName: (name: string) => void;
  currentUser: { id?: string; name?: string; role?: string } | null;

  // UI
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  showNamePicker: boolean;
  setShowNamePicker: (v: boolean) => void;
  dataReady: boolean;
  fontSize: number;
  toast: string;
  showToast: (msg: string) => void;
  refreshTab: () => Promise<void>;

  // Admin PIN
  pinVerified: boolean;
  verifyAdminPin: () => boolean;
  submitPin: (pin: string) => boolean;

  // Players & wallets
  players: Player[];
  setPlayers: React.Dispatch<React.SetStateAction<Player[]>>;
  loadPlayers: () => Promise<void>;
  loadWallets: () => Promise<void>;

  // Settings
  settings: Record<string, string>;
  loadSettings: () => Promise<void>;

  // RSVP / sessions
  rsvpData: RsvpData;
  guestData: GuestData;
  setGuestData: React.Dispatch<React.SetStateAction<GuestData>>;
  courtData: CourtData;
  setCourtData: React.Dispatch<React.SetStateAction<CourtData>>;
  ratePerCourt: number;
  setRatePerCourt: (rate: number) => void;
  loadRSVPs: () => Promise<void>;

  // Attendance & history
  attendanceData: AttendanceRecord[];
  loadAttendance: () => Promise<void>;

  // Completed sessions
  completedSessions: CompletedSession[];
  loadCompletedSessions: () => Promise<void>;
  completeSession: (day: Day) => Promise<void>;

  // Payments
  pendingPayments: Payment[];
  loadPendingPayments: () => Promise<void>;
  confirmedPayments: Payment[];

  // Player transfers
  playerTransfers: PlayerTransfer[];
  loadPlayerTransfers: () => Promise<void>;

  // Finance
  courtPayments: CourtPayment[];
  miscExpenses: MiscExpense[];
  loadMiscExpenses: () => Promise<void>;
  financeHistory: FinanceHistoryEntry[];
  loadFinanceHistory: () => Promise<void>;
  remainingFunds: number;
  remainingHours: number;
  activePlayerCount: number;

  // Extra sessions
  extraSessions: ExtraSession[];
  loadExtraSessions: () => Promise<void>;
  extraSessionRsvps: ExtraSessionRsvp[];
  loadExtraSessionRsvps: () => Promise<void>;
  extraSessionGuests: ExtraSessionGuest[];
  loadExtraSessionGuests: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

function buildPlayerFromRow(
  row: { id?: string; name: string; skill: string | null; email?: string | null; role?: string },
  index: number,
  balanceMap: Record<string, number>
): Player {
  const color = COLORS[index % COLORS.length];
  const initials = makeInitials(row.name);
  const balance = balanceMap[row.id ?? ''] ?? balanceMap[row.name] ?? 0;
  return { 
    id: row.id,
    name: row.name, 
    skill: row.skill, 
    balance, 
    color, 
    initials, 
    email: row.email ?? null,
    role: row.role ?? 'player'
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  // ── Identity ─────────────────────────────────────────────────────────────────
  const [myName, setMyNameState] = useState<string>(() => localStorage.getItem('lb_name') || '');
  const setMyName = useCallback((name: string) => {
    setMyNameState(name);
    if (name) localStorage.setItem('lb_name', name);
    else localStorage.removeItem('lb_name');
  }, []);

  // ── UI ───────────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<TabId>('sessions');
  const [showNamePicker, setShowNamePicker] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [fontSize] = useState(100);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  }, []);

  // ── Admin PIN ────────────────────────────────────────────────────────────────
  const [pinVerified, setPinVerified] = useState(false);
  const verifyAdminPin = useCallback((): boolean => {
    if (pinVerified) return true;
    const pin = window.prompt('Enter admin PIN:');
    if (pin === ADMIN_PIN) {
      setPinVerified(true);
      return true;
    }
    return false;
  }, [pinVerified]);
  
  const submitPin = useCallback((pin: string): boolean => {
    if (pin === ADMIN_PIN) {
      setPinVerified(true);
      return true;
    }
    return false;
  }, []);

  // ── Players & Ledger Realignment ──────────────────────────────────────────────
  const [players, setPlayers] = useState<Player[]>([]);
  const playerRowsRef = useRef<{ id?: string; name: string; skill: string | null; email?: string | null; role?: string }[]>([]);

  const loadWallets = useCallback(async () => {
    // 1. Fetch live transactions to calculate net running balances
    const { data: txns } = await supabase.from('transactions').select('player_id, amount');
    const balanceMap: Record<string, number> = {};
    
    (txns ?? []).forEach((t: any) => {
      balanceMap[t.player_id] = (balanceMap[t.player_id] || 0) + Number(t.amount);
    });

    setPlayers(
      playerRowsRef.current.map((row, i) => buildPlayerFromRow(row, i, balanceMap))
    );
  }, []);

  const loadPlayers = useCallback(async () => {
    // 2. Load primary player profile rows
    const { data: playerRows } = await supabase
      .from('players')
      .select('id, name, skill, email, role')
      .order('name');
      
    // 3. Load active transactions to compute derived ledger sums
    const { data: txns } = await supabase.from('transactions').select('player_id, amount');
    const balanceMap: Record<string, number> = {};
    
    (txns ?? []).forEach((t: any) => {
      balanceMap[t.player_id] = (balanceMap[t.player_id] || 0) + Number(t.amount);
    });


const rows = playerRows ?? [];
playerRowsRef.current = rows;
setPlayers(rows.map((row, i) => buildPlayerFromRow(row, i, balanceMap)));
    
  }, []);

  // ── Settings ─────────────────────────────────────────────────────────────────
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [ratePerCourt, setRatePerCourt] = useState(45.40);
  const [courtData, setCourtData] = useState<CourtData>({ saturday: [1, 2], tuesday: [1, 2] });

  const loadSettings = useCallback(async () => {
    const { data } = await supabase.from('settings').select('key, value');
    const map: Record<string, string> = {};
    (data ?? []).forEach((s: { key: string; value: string }) => { map[s.key] = s.value; });
    setSettings(map);
    if (map.court_rate) setRatePerCourt(parseFloat(map.court_rate) * 2);
    if (map.courts_saturday) {
      try { setCourtData(prev => ({ ...prev, saturday: JSON.parse(map.courts_saturday) })); } catch { /* ignore */ }
    }
    if (map.courts_tuesday) {
      try { setCourtData(prev => ({ ...prev, tuesday: JSON.parse(map.courts_tuesday) })); } catch { /* ignore */ }
    }
  }, []);

  // ── RSVPs / Guests ───────────────────────────────────────────────────────────
  const [rsvpData, setRsvpData] = useState<RsvpData>({ saturday: {}, tuesday: {} });
  const [guestData, setGuestData] = useState<GuestData>({ saturday: [], tuesday: [] });

  const loadRSVPs = useCallback(async () => {
    const week = getWeekKey();

    const { data: rsvps } = await supabase
      .from('rsvps')
      .select('day, player_name, status')
      .eq('week', week);

    const newRsvpData: RsvpData = { saturday: {}, tuesday: {} };
    (rsvps ?? []).forEach((r: { day: Day; player_name: string; status: 'going' | 'skip' }) => {
      if (r.day === 'saturday' || r.day === 'tuesday') {
        newRsvpData[r.day][r.player_name] = r.status;
      }
    });
    setRsvpData(newRsvpData);

    const { data: guests } = await supabase
      .from('guests')
      .select('day, brought_by, friends')
      .eq('week', week);

    const newGuestData: GuestData = { saturday: [], tuesday: [] };
    (guests ?? []).forEach((g: { day: Day; brought_by: string; friends: string }) => {
      if (g.day !== 'saturday' && g.day !== 'tuesday') return;
      let friends: { name: string; level?: string }[] = [];
      try { friends = JSON.parse(g.friends); } catch { /* ignore */ }
      friends.forEach(f => {
        newGuestData[g.day].push({ name: f.name, brought_by: g.brought_by, level: f.level as GuestEntry['level'] });
      });
    });
    setGuestData(newGuestData);
  }, []);

  // ── Attendance ───────────────────────────────────────────────────────────────
  const [attendanceData, setAttendanceData] = useState<AttendanceRecord[]>([]);

  const loadAttendance = useCallback(async () => {
    const { data } = await supabase
      .from('attendance')
      .select('id, week, day, player_name, created_at')
      .order('created_at', { ascending: false });
    setAttendanceData(data ?? []);
  }, []);

  // ── Completed Sessions ───────────────────────────────────────────────────────
  const [completedSessions, setCompletedSessions] = useState<CompletedSession[]>([]);

  const loadCompletedSessions = useCallback(async () => {
    const { data } = await supabase
      .from('completed_sessions')
      .select('*')
      .order('created_at', { ascending: false });
    setCompletedSessions(data ?? []);
  }, []);

  // ── Complete Session Logic ───────────────────────────────────────────────────
  const completeSession = useCallback(async (day: Day) => {
    const week = getWeekKey();
    const existing = completedSessions.find(s => s.week === week && s.day === day);
    if (existing) return;

    const rsvps = rsvpData[day] ?? {};
    const guests = guestData[day] ?? [];
    const courts = courtData[day];
    const goingPlayers = Object.entries(rsvps).filter(([, s]) => s === 'going').map(([n]) => n);

    if (goingPlayers.length < 3) return;

    const totalPeople = goingPlayers.length + guests.length;
    const totalCost = courts.length * ratePerCourt;
    const perPerson = totalPeople > 0 ? totalCost / totalPeople : 0;
    const sessionDate = new Date().toISOString().split('T')[0];

    const { data: newSession, error: sessionErr } = await supabase.from('completed_sessions').upsert({
      week,
      day,
      session_date: sessionDate,
      players: goingPlayers,
      guests: guests.map((g: GuestEntry) => ({ name: g.name, brought_by: g.brought_by })),
      courts,
      courts_count: courts.length,
      rate_per_court: ratePerCourt,
      total_cost: totalCost,
      players_count: totalPeople,
      per_person: perPerson,
      auto_deducted: true,
    }, { onConflict: 'week,day' }).select().single();

    if (sessionErr || !newSession) {
      showToast('Error completing session metadata');
      return;
    }

    try {
      const uniqueNamesToLookup = Array.from(new Set([
        ...goingPlayers,
        ...guests.map((g: GuestEntry) => g.brought_by).filter(Boolean),
      ])) as string[];

      const { data: matchedPlayers, error: playerLookupErr } = await supabase
        .from('players')
        .select('id, name')
        .in('name', uniqueNamesToLookup);

      if (playerLookupErr || !matchedPlayers) throw new Error('Could not resolve player UUID profiles');

      const nameToIdMap: Record<string, string> = {};
      matchedPlayers.forEach((p: { id: string; name: string }) => { nameToIdMap[p.name] = p.id; });

      const ledgerTxns: Record<string, unknown>[] = [];

      goingPlayers.forEach(name => {
        const playerId = nameToIdMap[name];
        if (playerId) {
          ledgerTxns.push({
            player_id: playerId,
            type: 'match_charge',
            amount: -perPerson,
            session_id: String(newSession.id),
            note: `Match — ${sessionDate} · ${day} (${week})`,
          });
        }
      });

      guests.forEach((g: GuestEntry) => {
        if (g.brought_by) {
          const hostId = nameToIdMap[g.brought_by];
          if (hostId) {
            ledgerTxns.push({
              player_id: hostId,
              type: 'match_charge',
              amount: -perPerson,
              session_id: String(newSession.id),
              note: `Guest Charge — ${g.name} hosted by ${g.brought_by} · ${sessionDate}`,
            });
          }
        }
      });

      if (ledgerTxns.length > 0) {
        const { error: txPostErr } = await supabase.from('transactions').insert(ledgerTxns);
        if (txPostErr) throw txPostErr;
      }

      const notifyPlayers = goingPlayers.map(name => {
        const guestCount = guests.filter((g: GuestEntry) => g.brought_by === name).length;
        const totalDeductions = (1 + guestCount) * perPerson;
        return { name, oldBalance: 0, newBalance: -totalDeductions, guestCount: guestCount || undefined };
      });

      notifySessionComplete({
        day, week, perPerson, totalCost, courtsCount: courts.length, players: notifyPlayers,
      });

      const { data: freshEmails } = await supabase.from('players').select('name, email');
      const emailMap: Record<string, string> = {};
      (freshEmails ?? []).forEach((p: { name: string; email?: string | null }) => {
        if (p.email) emailMap[p.name] = p.email;
      });

      sendSessionEmail({
        day, sessionDate, courtsCount: courts.length, playersCount: totalPeople, perPerson, allPlayerNames: goingPlayers,
        players: notifyPlayers.map(p => ({ ...p, email: emailMap[p.name] ?? '', guestCount: p.guestCount ?? 0 })),
      });

      showToast('Session finalized: charges applied cleanly to ledger rows');

    } catch (txnError: unknown) {
      // Type safe BigInt column lookup translation rollback guard
      await supabase.from('completed_sessions').update({ auto_deducted: false }).eq('id', Number(newSession.id));
      const msg = txnError instanceof Error ? txnError.message : String(txnError);
      showToast(`Ledger distribution failed: ${msg}`);
    }

    await loadCompletedSessions();
    await loadWallets();
  }, [completedSessions, rsvpData, guestData, courtData, ratePerCourt, loadCompletedSessions, loadWallets, showToast]);

  // ── Payments ─────────────────────────────────────────────────────────────────
  const [pendingPayments, setPendingPayments] = useState<Payment[]>([]);
  const [confirmedPayments, setConfirmedPayments] = useState<Payment[]>([]);

  const loadPendingPayments = useCallback(async () => {
    const { data } = await supabase
      .from('payments')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    setPendingPayments(data ?? []);

    const { data: confirmed } = await supabase
      .from('payments')
      .select('*')
      .eq('status', 'confirmed')
      .order('confirmed_at', { ascending: false });
    setConfirmedPayments(confirmed ?? []);
  }, []);

  // ── Player Transfers ─────────────────────────────────────────────────────────
  const [playerTransfers, setPlayerTransfers] = useState<PlayerTransfer[]>([]);

  const loadPlayerTransfers = useCallback(async () => {
    const { data } = await supabase
      .from('player_transfers')
      .select('*')
      .order('created_at', { ascending: false });
    setPlayerTransfers(data ?? []);
  }, []);

  // ── Finance ───────────────────────────────────────────────────────────────────
  const [courtPayments, setCourtPayments] = useState<CourtPayment[]>([]);
  const [miscExpenses, setMiscExpenses] = useState<MiscExpense[]>([]);
  const [financeHistory, setFinanceHistory] = useState<FinanceHistoryEntry[]>([]);

  const loadCourtPayments = useCallback(async () => {
    const { data } = await supabase
      .from('court_payments')
      .select('*')
      .order('paid_at', { ascending: false });
    setCourtPayments(data ?? []);
  }, []);

  const loadMiscExpenses = useCallback(async () => {
    setMiscExpenses([]);
  }, []);

  const loadFinanceHistory = useCallback(async () => {
    setFinanceHistory([]);
  }, []);

  const remainingFunds = React.useMemo(() => {
    return players.reduce((sum, p) => sum + p.balance, 0);
  }, [players]);

  const remainingHours = React.useMemo(() => {
    const purchased = courtPayments.reduce((sum, p: any) => sum + Number(p.hours_purchased || 0), 0);
    const used = completedSessions.reduce((sum, s) => sum + s.courts_count * 2, 0);
    return purchased - used;
  }, [courtPayments, completedSessions]);

  const activePlayerCount = React.useMemo(() => {
    const satGoing = Object.values(rsvpData.saturday).filter(s => s === 'going').length;
    const tueGoing = Object.values(rsvpData.tuesday).filter(s => s === 'going').length;
    const active = Math.max(satGoing, tueGoing);
    return active > 0 ? active : players.length;
  }, [rsvpData, players]);

  // ── Extra Sessions ────────────────────────────────────────────────────────────
  const [extraSessions, setExtraSessions] = useState<ExtraSession[]>([]);
  const [extraSessionRsvps, setExtraSessionRsvps] = useState<ExtraSessionRsvp[]>([]);
  const [extraSessionGuests, setExtraSessionGuests] = useState<ExtraSessionGuest[]>([]);

  const loadExtraSessions = useCallback(async () => {
    const { data } = await supabase
      .from('extra_sessions')
      .select('*')
      .order('session_date', { ascending: false });
    setExtraSessions(data ?? []);
  }, []);

  const loadExtraSessionRsvps = useCallback(async () => {
    const { data } = await supabase
      .from('extra_session_rsvps')
      .select('*')
      .order('created_at', { ascending: false });
    setExtraSessionRsvps(data ?? []);
  }, []);

  const loadExtraSessionGuests = useCallback(async () => {
    const { data } = await supabase
      .from('extra_session_guests')
      .select('*')
      .order('created_at', { ascending: false });
    setExtraSessionGuests(data ?? []);
  }, []);

  // ── Bootstrap ────────────────────────────────────────────────────────────────
  const bootstrapped = useRef(false);

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;

    const init = async () => {
      await Promise.all([
        loadPlayers(),
        loadSettings(),
        loadRSVPs(),
        loadAttendance(),
        loadCompletedSessions(),
        loadPendingPayments(),
        loadPlayerTransfers(),
        loadCourtPayments(),
        loadMiscExpenses(),
        loadFinanceHistory(),
        loadExtraSessions(),
        loadExtraSessionRsvps(),
        loadExtraSessionGuests(),
      ]);
      setDataReady(true);
    };
    init();
  }, [
    loadPlayers, loadSettings, loadRSVPs, loadAttendance, loadCompletedSessions,
    loadPendingPayments, loadPlayerTransfers, loadCourtPayments, loadMiscExpenses,
    loadFinanceHistory, loadExtraSessions, loadExtraSessionRsvps, loadExtraSessionGuests,
  ]);

  // ── Realtime Alignment channel ───────────────────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel('app_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => loadWallets())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, () => loadPlayers())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rsvps' }, () => loadRSVPs())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guests' }, () => loadRSVPs())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, () => loadSettings())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'completed_sessions' }, () => loadCompletedSessions())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'player_transfers' }, () => loadPlayerTransfers())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => loadAttendance())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'extra_sessions' }, () => loadExtraSessions())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'extra_session_rsvps' }, () => loadExtraSessionRsvps())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'extra_session_guests' }, () => loadExtraSessionGuests())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [
    loadWallets, loadPlayers, loadRSVPs, loadSettings, loadCompletedSessions,
    loadPlayerTransfers, loadAttendance, loadExtraSessions,
    loadExtraSessionRsvps, loadExtraSessionGuests,
  ]);

  // ── Name picker trigger ───────────────────────────────────────────────────────
  useEffect(() => {
    if (dataReady && !myName) setShowNamePicker(true);
  }, [dataReady, myName]);

  // ── OneSignal registration ────────────────────────────────────────────────────
  useEffect(() => {
    if (!myName || !dataReady) return;
    const admin1 = settings.admin1 || 'Eswar';
    const admin2 = settings.admin2 || 'Arun';
    registerPlayerForNotifications(myName, [admin1, admin2]);
  }, [myName, dataReady, settings]);

  // ── Refresh tab ───────────────────────────────────────────────────────────────
  const refreshTab = useCallback(async () => {
    await Promise.all([
      loadPlayers(),
      loadRSVPs(),
      loadCompletedSessions(),
      loadAttendance(),
      loadExtraSessions(),
      loadExtraSessionRsvps(),
    ]);
  }, [loadPlayers, loadRSVPs, loadCompletedSessions, loadAttendance, loadExtraSessions, loadExtraSessionRsvps]);

  // ── currentUser Dynamic Role Resolution ───────────────────────────────────────
  const currentUser = React.useMemo(() => {
    if (!myName) return null;
    const player = players.find(p => p.name.toUpperCase() === myName.toUpperCase());
    return { 
      name: myName, 
      id: player?.id, 
      role: player?.role ?? 'player' 
    };
  }, [myName, players]);

  const value: AppContextValue = {
    myName, setMyName, currentUser,
    activeTab, setActiveTab,
    showNamePicker, setShowNamePicker,
    dataReady, fontSize, toast, showToast, refreshTab,
    pinVerified, verifyAdminPin, submitPin,
    players, setPlayers, loadPlayers, loadWallets,
    settings, loadSettings,
    rsvpData, guestData, setGuestData, courtData, setCourtData,
    ratePerCourt, setRatePerCourt, loadRSVPs,
    attendanceData, loadAttendance,
    completedSessions, loadCompletedSessions, completeSession,
    pendingPayments, loadPendingPayments, confirmedPayments,
    playerTransfers, loadPlayerTransfers,
    courtPayments, miscExpenses, loadMiscExpenses,
    financeHistory, loadFinanceHistory,
    remainingFunds, remainingHours, activePlayerCount,
    extraSessions, loadExtraSessions,
    extraSessionRsvps, loadExtraSessionRsvps,
    extraSessionGuests, loadExtraSessionGuests,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}