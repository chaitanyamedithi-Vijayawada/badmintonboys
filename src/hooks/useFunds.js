import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

const COURT_HOURS_ALERT_THRESHOLD = 20;

export function useFunds(currentUser) {
  const [fundBalance, setFundBalance]       = useState(0);
  const [playerBalances, setPlayerBalances] = useState([]);
  const [myTransactions, setMyTransactions] = useState([]);
  const [courtPayments, setCourtPayments]   = useState([]);
  const [miscCharges, setMiscCharges]       = useState([]);
  const [pendingSessions, setPendingSessions] = useState([]);
  const [courtHours, setCourtHours]         = useState({ purchased: 0, used: 0, remaining: 0 });
  const [loading, setLoading]               = useState(true);
  const [error, setError]                   = useState(null);

  const isAdmin = currentUser?.role === 'admin';

  // ── Fetchers ───────────────────────────────────────────────

  const fetchFundBalance = useCallback(async () => {
    const { data, error } = await supabase
      .from('transactions')
      .select('amount');
    if (error) throw error;
    setFundBalance(data.reduce((sum, t) => sum + Number(t.amount), 0));
  }, []);

  const fetchPlayerBalances = useCallback(async () => {
    const { data: players, error: pErr } = await supabase
      .from('players')
      .select('id, name')
      .order('name');
    if (pErr) throw pErr;

    const { data: txns, error: tErr } = await supabase
      .from('transactions')
      .select('player_id, amount');
    if (tErr) throw tErr;

    const map = {};
    txns.forEach(t => {
      map[t.player_id] = (map[t.player_id] || 0) + Number(t.amount);
    });

    setPlayerBalances(players.map(p => ({ ...p, balance: map[p.id] ?? 0 })));
  }, []);

  const fetchMyTransactions = useCallback(async () => {
    if (!currentUser?.id) return;
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('player_id', currentUser.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    setMyTransactions(data);
  }, [currentUser?.id]);

  const fetchCourtPayments = useCallback(async () => {
    const { data, error } = await supabase
      .from('court_payments')
      .select('*')
      .order('paid_at', { ascending: false });
    if (error) throw error;
    setCourtPayments(data);
  }, []);

  const fetchMiscCharges = useCallback(async () => {
    const { data, error } = await supabase
      .from('misc_charges')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    setMiscCharges(data);
  }, []);

  const fetchPendingSessions = useCallback(async () => {
    const { data, error } = await supabase
      .from('completed_sessions')
      .select('id, session_date, day, total_cost, per_person, players_count, players')
      .eq('auto_deducted', false)
      .order('session_date', { ascending: false });
    if (error) throw error;
    setPendingSessions(data);
  }, []);

  const fetchCourtHours = useCallback(async () => {
    // Purchased — sum of hours_purchased from court_payments
    const { data: cpData, error: cpErr } = await supabase
      .from('court_payments')
      .select('hours_purchased');
    if (cpErr) throw cpErr;
    const purchased = cpData.reduce((sum, r) => sum + Number(r.hours_purchased || 0), 0);
  
    // Used — sum of (courts_count × 2) from completed_sessions
    const { data: csData, error: csErr } = await supabase
      .from('completed_sessions')
      .select('courts_count, created_at');
    if (csErr) throw csErr;
    const used = csData.reduce((sum, r) => sum + (Number(r.courts_count || 0) * 2), 0);
  
    const systemCalculated = purchased - used;
  
    // Check for hours override in settings
    const { data: settingsData, error: sErr } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'hours_override')
      .single();
  
    let remaining = systemCalculated;
  
    if (!sErr && settingsData?.value) {
      try {
        const override = JSON.parse(settingsData.value);
        if (override && typeof override.value === 'number' && override.date) {
          const overrideTime = new Date(override.date).getTime();
          const deductionsSinceOverride = csData
            .filter(s => new Date(s.created_at).getTime() > overrideTime)
            .reduce((sum, s) => sum + (Number(s.courts_count || 0) * 2), 0);
          remaining = override.value - deductionsSinceOverride;
        }
      } catch { /* ignore malformed override */ }
    }
  
    setCourtHours({ purchased, used, remaining });
  }, []);

  // ── Load all ───────────────────────────────────────────────

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Core financial tracking and global hours run for ALL profiles
      await Promise.all([
        fetchFundBalance(),
        fetchMyTransactions(),
        fetchCourtHours(),
      ]);

      // Admin exclusive details panel data fetch
      if (isAdmin) {
        await Promise.all([
          fetchPlayerBalances(),
          fetchCourtPayments(),
          fetchMiscCharges(),
          fetchPendingSessions(),
        ]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [
    isAdmin,
    fetchFundBalance,
    fetchMyTransactions,
    fetchPlayerBalances,
    fetchCourtPayments,
    fetchMiscCharges,
    fetchPendingSessions,
    fetchCourtHours,
  ]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // ── Mutations ──────────────────────────────────────────────

  const addTopUp = async (playerId, amount, note = '') => {
    const { error } = await supabase.from('transactions').insert({
      player_id: playerId,
      type: 'top_up',
      amount: Math.abs(amount),
      note,
    });
    if (error) throw error;
    await loadAll();
  };

  const addMiscCharge = async (totalAmount, note = '') => {
    const { data: players, error: pErr } = await supabase
      .from('players')
      .select('id');
    if (pErr) throw pErr;

    const count = players.length;
    if (count === 0) throw new Error('No registered players found');

    const perPlayer = totalAmount / count;

    const { data: mc, error: mcErr } = await supabase
      .from('misc_charges')
      .insert({
        total_amount: totalAmount,
        per_player_amount: perPlayer,
        note,
        created_by: currentUser?.id,
      })
      .select()
      .single();
    if (mcErr) throw mcErr;

    const txns = players.map(p => ({
      player_id: p.id,
      type: 'misc_charge',
      amount: -perPlayer,
      misc_charge_id: mc.id,
      note,
    }));

    const { error: tErr } = await supabase.from('transactions').insert(txns);
    if (tErr) throw tErr;
    await loadAll();
  };

  const applyMatchCharges = async (sessionId) => {
    const { data: session, error: sErr } = await supabase
      .from('completed_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();
    if (sErr) throw sErr;
    if (session.auto_deducted) throw new Error('Charges already applied for this session');

    const rawPlayers = session.players ?? [];
    const playerNames = rawPlayers
      .map(p => (typeof p === 'string' ? p : (p.name ?? p.player_name ?? '')))
      .filter(Boolean);

    if (playerNames.length === 0) throw new Error('No players found in session record');

    const { data: matched, error: pErr } = await supabase
      .from('players')
      .select('id, name')
      .in('name', playerNames);
    if (pErr) throw pErr;
    if (!matched.length) throw new Error('No matching players found in players table');

    const perPlayer = Number(session.per_person);

    const txns = matched.map(p => ({
      player_id: p.id,
      type: 'match_charge',
      amount: -perPlayer,
      session_id: String(sessionId),
      note: `Match — ${session.session_date} · ${matched.length} players · $${perPlayer.toFixed(2)} each`,
    }));

    const { error: tErr } = await supabase.from('transactions').insert(txns);
    if (tErr) throw tErr;

    const { error: uErr } = await supabase
      .from('completed_sessions')
      .update({ auto_deducted: true })
      .eq('id', sessionId);
    if (uErr) throw uErr;

    await loadAll();
  };

  const addCourtPayment = async ({ amount, hoursPurchased, note, paidAt }) => {
    const { error } = await supabase.from('court_payments').insert({
      amount,
      hours_purchased: hoursPurchased || 0,
      note,
      paid_at: paidAt,
    });
    if (error) throw error;
    await loadAll();
  };

  const myBalance = myTransactions.reduce((sum, t) => sum + Number(t.amount), 0);

  return {
    fundBalance,
    playerBalances,
    myTransactions,
    myBalance,
    courtPayments,
    miscCharges,
    pendingSessions,
    courtHours,
    courtHoursAlertThreshold: COURT_HOURS_ALERT_THRESHOLD,
    loading,
    error,
    refresh: loadAll,
    addTopUp,
    addMiscCharge,
    applyMatchCharges,
    addCourtPayment,
  };
}