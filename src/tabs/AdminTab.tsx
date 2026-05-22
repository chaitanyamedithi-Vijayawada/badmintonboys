import { useState, useEffect,useMemo} from 'react';
import { DollarSign, ToggleLeft, ToggleRight, Send, AlertCircle, Lock, ShieldCheck, X, CheckCircle, Delete } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { supabase } from '../lib/supabase';
import { getWeekKey } from '../lib/constants';
import type { Day } from '../types';

import { notifyBroadcast } from '../lib/notifications';

const TRANSFER_ALERT_STYLES = `
  @keyframes heartbeat {
    0%,100% { transform: scale(1); }
    14%      { transform: scale(1.04); }
    28%      { transform: scale(1); }
    42%      { transform: scale(1.04); }
    56%      { transform: scale(1); }
  }
  @keyframes borderRotate {
    0%   { background-position: 0% 50%; }
    50%  { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  .transfer-alert-wrapper {
    padding: 2px;
    border-radius: 22px;
    background: linear-gradient(270deg, #22d3ee, #a855f7, #ec4899, #a855f7, #22d3ee);
    background-size: 300% 300%;
    animation: borderRotate 2s ease infinite, heartbeat 1.6s ease-in-out infinite;
    transform-origin: center;
    margin-bottom: 1rem;
  }
  .transfer-alert-inner {
    border-radius: 20px;
    overflow: hidden;
  }
`;

function CourtToggle({ day }: { day: Day }) {
  const { courtData, setCourtData, settings, showToast, loadSettings } = useApp();
  const courts = courtData[day];

  const toggleCourt = async (n: number) => {
    const updated = courts.includes(n) ? courts.filter(c => c !== n) : [...courts, n].sort((a, b) => a - b);
    setCourtData(prev => ({ ...prev, [day]: updated }));
    const key = `courts_${day}`;
    await supabase.from('settings').upsert({ key, value: JSON.stringify(updated) }, { onConflict: 'key' });
    await loadSettings();
    showToast(`Court ${n} ${courts.includes(n) ? 'removed' : 'added'}`);
  };

  const isCancelled = settings[`cancelled_${day}`] === 'true';

  const toggleCancel = async () => {
    const newVal = !isCancelled;
    const key = `cancelled_${day}`;
    await supabase.from('settings').upsert({ key, value: String(newVal) }, { onConflict: 'key' });
    await loadSettings();
    showToast(newVal ? `${day} session cancelled` : `${day} session restored`);
  };

  return (
    <div className="bg-slate-800/50 rounded-xl p-3 mb-2">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-slate-200 capitalize">{day}</span>
        <button
          onClick={toggleCancel}
          className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${isCancelled ? 'bg-red-900/40 text-red-400 border-red-700/40' : 'bg-cyan-900/40 text-cyan-400 border-cyan-700/40'}`}
        >
          {isCancelled ? <ToggleLeft size={14} /> : <ToggleRight size={14} />}
          {isCancelled ? 'Cancelled' : 'Active'}
        </button>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
          <button
            key={n}
            onClick={() => toggleCourt(n)}
            className={`w-9 h-9 rounded-lg text-sm font-semibold border transition-all ${
              courts.includes(n)
                ? 'bg-cyan-600 border-cyan-500 text-white shadow-[0_0_8px_rgba(34,211,238,0.2)]'
                : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function VotingLockToggle({ day }: { day: Day }) {
  const { settings, loadSettings, showToast } = useApp();
  const isLocked = settings[`voting_locked_${day}`] === 'true';

  const toggle = async () => {
    const newVal = !isLocked;
    await supabase.from('settings').upsert(
      { key: `voting_locked_${day}`, value: String(newVal) },
      { onConflict: 'key' }
    );
    await loadSettings();
    showToast(newVal ? `${day} voting locked 🔒` : `${day} voting unlocked 🔓`);
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: isLocked ? 'rgba(251,191,36,0.08)' : 'rgba(15,23,42,0.5)',
      border: `1px solid ${isLocked ? 'rgba(251,191,36,0.3)' : 'rgba(30,41,59,0.8)'}`,
      borderRadius: 12,
      padding: '12px 16px',
      marginBottom: 8,
      transition: 'all 0.3s',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 20 }}>{isLocked ? '🔒' : '🔓'}</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: isLocked ? '#fbbf24' : '#94a3b8', textTransform: 'capitalize' }}>
            {day} voting
          </div>
          <div style={{ fontSize: 11, color: '#55556a', marginTop: 2 }}>
            {isLocked ? 'Players cannot vote' : 'Players can vote freely'}
          </div>
        </div>
      </div>
      <button
        onClick={toggle}
        style={{
          padding: '6px 16px',
          borderRadius: 8,
          border: 'none',
          background: isLocked ? '#fbbf24' : '#1e293b',
          color: isLocked ? '#94a3b8' : '#94a3b8',
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.2s',
        }}
      >
        {isLocked ? 'Unlock' : 'Lock'}
      </button>
    </div>
  );
}

function PendingPayments() {
  const { pendingPayments, loadPendingPayments, myName, showToast, players, loadWallets } = useApp();

  const handleConfirm = async (id: string, playerName: string, amount: number) => {
    const targetPlayer = players.find(p => p.name === playerName);
    if (!targetPlayer) {
      showToast('Error: Resolved player profile missing');
      return;
    }

    // 1. Resolve pending request status
    await supabase.from('payments').update({ 
      status: 'confirmed', 
      confirmed_by: myName, 
      confirmed_at: new Date().toISOString() 
    }).eq('id', id);

    // 2. Route transaction directly into unified ledger matrix
    await supabase.from('transactions').insert({
      player_id: targetPlayer.id,
      type: 'top_up',
      amount: amount,
      note: 'Payment Deposit Confirmed by Admin',
    });

    await loadPendingPayments();
    await loadWallets();
    showToast(`Payment confirmed for ${playerName}`);
  };

  const handleReject = async (id: string, playerName: string) => {
    await supabase.from('payments').update({ status: 'rejected', confirmed_by: myName }).eq('id', id);
    await loadPendingPayments();
    showToast(`Payment rejected for ${playerName}`);
  };

  if (pendingPayments.length === 0) return (
    <div className="neon-card card-emerald mb-4">
      <div className="text-sm font-semibold text-slate-200 mb-2">Pending Payments</div>
      <div className="text-sm text-slate-500 text-center py-2">No pending payments</div>
    </div>
  );

  return (
    <div className="neon-card card-emerald mb-4">
      <div className="text-sm font-semibold text-slate-200 mb-3">Pending Payments ({pendingPayments.length})</div>
      <div className="flex flex-col gap-2">
        {pendingPayments.map(p => (
          <div key={p.id} className="bg-slate-800/50 rounded-xl p-3 flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-slate-100">{p.player_name}</div>
              <div className="text-xs text-slate-400">${p.amount.toFixed(2)} · {new Date(p.created_at).toLocaleDateString()}</div>
            </div>
            <button
              onClick={() => handleReject(p.id, p.player_name)}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-red-900/40 text-red-400 border border-red-700/30 font-medium"
            >Reject</button>
            <button
              onClick={() => handleConfirm(p.id, p.player_name, p.amount)}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-cyan-600 text-white font-medium"
            >Confirm</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function PendingTransfers() {
  const { playerTransfers, loadPlayerTransfers, myName, showToast, players, loadWallets } = useApp();

  const pendingTransfers = playerTransfers.filter(t => t.status === 'pending');
  const recentTransfers = playerTransfers.filter(t => t.status !== 'pending').slice(0, 10);
  const hasAlert = pendingTransfers.length > 0;

  const handleConfirmTransfer = async (id: string, playerName: string, amount: number) => {
    const targetPlayer = players.find(p => p.name === playerName);
    if (!targetPlayer) {
      showToast('Error: Target profile identity resolution missed');
      return;
    }

    // 1. Complete transfer queue visibility lifecycle
    await supabase.from('player_transfers').update({
      status: 'confirmed',
      confirmed_by: myName,
      confirmed_at: new Date().toISOString(),
    }).eq('id', id);

    // 2. Balance deposit cleanly directly to transactions ledger rows
    await supabase.from('transactions').insert({
      player_id: targetPlayer.id,
      type: 'top_up',
      amount: amount,
      note: 'Transfer Deposit Confirmed by Admin',
    });

    await loadPlayerTransfers();
    await loadWallets();
    showToast(`$${amount} transfer confirmed for ${playerName}`);
  };

  const handleRejectTransfer = async (id: string, playerName: string) => {
    await supabase.from('player_transfers').update({
      status: 'rejected',
      confirmed_by: myName,
    }).eq('id', id);
    await loadPlayerTransfers();
    showToast(`Transfer rejected for ${playerName}`);
  };

  const cardContent = (
    <div
      className="neon-card"
      style={{
        background: '#141c2e',
        border: '1px solid rgba(99,120,180,0.2)',
        borderRadius: '20px',
        marginBottom: hasAlert ? 0 : '1rem',
      }}
    >
      <div style={{ padding: '14px 16px' }}>
        <div className="flex items-center gap-2 mb-2.5">
          <DollarSign size={13} className="text-emerald-400" />
          <span style={{ fontSize: 12, fontWeight: 600 }} className="text-slate-200">Player Transfers</span>
          {hasAlert && (
            <span className="ml-auto bg-red-900/50 text-red-400 font-bold px-2 py-0.5 rounded-full" style={{ fontSize: 10 }}>
              {pendingTransfers.length} pending
            </span>
          )}
        </div>

        {!hasAlert && (
          <div style={{ fontSize: 11 }} className="text-slate-500 text-center py-1.5">No pending transfers</div>
        )}

        {pendingTransfers.map(t => (
          <div key={t.id} className="bg-amber-900/20 border border-amber-700/30 rounded-xl flex items-center gap-2 mb-2" style={{ padding: '8px 10px' }}>
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 11, fontWeight: 500 }} className="text-slate-100">{t.player_name}</div>
              <div style={{ fontSize: 10 }} className="text-slate-400">
                ${t.amount.toFixed(2)} via {t.method} to {t.recipient} · {new Date(t.created_at).toLocaleDateString()}
              </div>
            </div>
            <button
              onClick={() => handleRejectTransfer(t.id, t.player_name)}
              className="rounded-lg bg-red-900/40 text-red-400 border border-red-700/30 font-medium"
              style={{ fontSize: 10, padding: '4px 8px' }}
            >Reject</button>
            <button
              onClick={() => handleConfirmTransfer(t.id, t.player_name, t.amount)}
              className="rounded-lg bg-cyan-600 text-white font-medium"
              style={{ fontSize: 10, padding: '4px 8px' }}
            >Confirm</button>
          </div>
        ))}

        {recentTransfers.length > 0 && (
          <div className="mt-2">
            <div style={{ fontSize: 10 }} className="text-slate-500 mb-1.5">Recent Transfers</div>
            <div className="flex flex-col gap-1">
              {recentTransfers.map(t => (
                <div key={t.id} className="flex items-center gap-2" style={{ fontSize: 11 }}>
                  <span className="text-slate-300 flex-1">{t.player_name}</span>
                  <span className="text-slate-400">${t.amount.toFixed(2)}</span>
                  <span className={`font-medium px-1.5 py-0.5 rounded ${
                    t.status === 'confirmed'
                      ? 'bg-emerald-900/40 text-emerald-400'
                      : 'bg-red-900/40 text-red-400'
                  }`} style={{ fontSize: 10 }}>
                    {t.status}
                  </span>
                  <span className="text-slate-600" style={{ fontSize: 10 }}>{new Date(t.created_at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <style>{TRANSFER_ALERT_STYLES}</style>
      {hasAlert ? (
        <div className="transfer-alert-wrapper">
          <div className="transfer-alert-inner">
            {cardContent}
          </div>
        </div>
      ) : (
        cardContent
      )}
    </>
  );
}

function AllBalances() {
  const { players } = useApp();
  const sorted = useMemo(() => [...players].sort((a, b) => a.balance - b.balance), [players]);

  return (
    <div className="neon-card card-rose mb-4">
      <div className="text-sm font-semibold text-slate-200 mb-3">All Balances</div>
      <div className="flex flex-col gap-1.5">
        {sorted.map(p => {
          const isLow = p.balance < 15;
          const isArun = p.name === 'Arun';
          return (
            <div key={p.name} className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0"
                style={{ background: p.color?.bg ?? '#334155', color: p.color?.fg ?? '#fff' }}
              >{p.initials}</div>
              <div className="flex-1 flex flex-col">
                <span className="text-sm text-slate-300">{p.name}</span>
                {isArun && p.balance > 0 && (
                  <span className="text-[10px] text-cyan-400 font-medium">Reimbursed via Credit</span>
                )}
              </div>
              <span className={`text-sm font-bold ${isLow ? 'text-red-400' : 'text-emerald-400'}`}>
                ${p.balance.toFixed(2)}
              </span>
              {isLow && <AlertCircle size={12} className="text-red-400" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CreateExtraSession() {
  const { extraSessions, loadExtraSessions, showToast, verifyAdminPin } = useApp();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    session_date: '',
    start_time: '',
    end_time: '',
    courts: [] as number[],
    cutoff_time: '',
  });

  const activeSessions = extraSessions.filter(s => {
    const end = new Date(`${s.session_date}T${s.end_time}`);
    return !s.cancelled && new Date() < end;
  });

  const toggleCourt = (n: number) => {
    setForm(f => ({
      ...f,
      courts: f.courts.includes(n) ? f.courts.filter(c => c !== n) : [...f.courts, n].sort((a, b) => a - b)
    }));
  };

  const handleCreate = async () => {
    if (!verifyAdminPin()) return;
    if (!form.title || !form.session_date || !form.start_time || !form.end_time) {
      showToast('Please fill all required fields');
      return;
    }
    if (form.courts.length === 0) {
      showToast('Please select at least one court');
      return;
    }
    if (activeSessions.length >= 2) {
      showToast('Max 2 extra sessions at a time');
      return;
    }
    await supabase.from('extra_sessions').insert({
      title: form.title,
      session_date: form.session_date,
      start_time: form.start_time,
      end_time: form.end_time,
      courts: form.courts,
      cutoff_time: form.cutoff_time || null,
      created_by: 'Admin',
    });
    await loadExtraSessions();
    setShowForm(false);
    setForm({ title: '', session_date: '', start_time: '', end_time: '', courts: [], cutoff_time: '' });
    showToast('Extra session created! ✓');
  };

  const handleDelete = async (id: string) => {
    if (!verifyAdminPin()) return;
    if (!window.confirm('Delete this session?')) return;
    await supabase.from('extra_sessions').delete().eq('id', id);
    await loadExtraSessions();
    showToast('Session deleted ✓');
  };

  return (
    <div className="neon-card card-amber mb-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-base">📅</span>
        <span className="text-sm font-semibold text-slate-200">Extra Sessions</span>
        <span className="text-xs text-slate-500 ml-auto">{activeSessions.length}/2 active</span>
      </div>

      {activeSessions.map(s => (
        <div key={s.id} style={{
          background: '#1e1e30',
          border: '1px solid #252538',
          borderRadius: 12,
          padding: '10px 14px',
          marginBottom: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div>
            <div className="text-sm font-medium text-slate-200">{s.title}</div>
            <div className="text-xs text-slate-500">
              {new Date(s.session_date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · {s.start_time} – {s.end_time}
            </div>
            <div className="flex gap-1 mt-1 flex-wrap">
              {s.courts.map(c => (
                <span key={c} className="text-xs bg-purple-900/30 text-purple-400 px-2 py-0.5 rounded-full border border-purple-700/30">
                  Court {c}
                </span>
              ))}
            </div>
          </div>
          <button
            onClick={() => handleDelete(s.id)}
            className="text-red-400/50 hover:text-red-400 transition-colors p-1"
          >
            <X size={14} />
          </button>
        </div>
      ))}

      {showForm ? (
        <div className="bg-slate-800/50 rounded-xl p-4 space-y-3">
          <div className="text-xs font-medium text-slate-300 mb-1">New Extra Session</div>
          <input
            type="text"
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            placeholder="Session title (e.g. Sunday Special)"
            className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
          />
          <div>
            <label className="text-xs text-slate-500 mb-1 block">Date</label>
            <input
              type="date"
              value={form.session_date}
              onChange={e => setForm(f => ({ ...f, session_date: e.target.value }))}
              className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Start time</label>
              <input
                type="time"
                value={form.start_time}
                onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))}
                className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">End time</label>
              <input
                type="time"
                value={form.end_time}
                onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))}
                className="w-full bg-slate-900/60 border border-slate-700/40 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-500 mb-1 block">Courts</label>
            <div className="flex gap-1.5 flex-wrap">
              {[1,2,3,4,5,6,7,8,9].map(n => (
                <button
                  key={n}
                  onClick={() => toggleCourt(n)}
                  className={`w-9 h-9 rounded-lg text-sm font-semibold border transition-all ${
                    form.courts.includes(n)
                      ? 'bg-purple-600 border-purple-500 text-white'
                      : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => setShowForm(false)}
              className="flex-1 py-2 rounded-lg bg-slate-700/50 text-slate-300 text-sm border border-slate-600/40"
            >Cancel</button>
            <button
              onClick={handleCreate}
              className="flex-1 py-2 rounded-lg bg-purple-600 text-white text-sm font-semibold"
            >Create Session</button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => { if (!verifyAdminPin()) return; setShowForm(true); }}
          disabled={activeSessions.length >= 2}
          className="w-full py-2.5 rounded-xl border border-dashed border-purple-700/40 text-purple-400 text-sm font-medium hover:border-purple-500/60 transition-colors"
        >+ Create Extra Session</button>
      )}
    </div>
  );
}

function PinLockScreen() {
  const { submitPin } = useApp();
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    setPin(p => p + d);
  };

  const handleDelete = () => setPin(p => p.slice(0, -1));

  const handleSubmit = () => {
    if (!pin) return;
    const ok = submitPin(pin);
    if (!ok) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setPin('');
    }
  };

  const PAD = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

  return (
    <div className="px-4 pt-10 pb-6 flex flex-col items-center justify-center min-h-[70vh]">
      <div className="flex justify-center mb-5">
        <div className="w-16 h-16 rounded-2xl bg-rose-900/30 border border-rose-700/30 flex items-center justify-center shadow-[0_0_24px_rgba(244,63,94,0.15)]">
          <Lock size={28} className="text-rose-400" />
        </div>
      </div>
      <h2 className="text-lg font-bold text-slate-100 mb-1">Admin Access</h2>
      <p className="text-sm text-slate-500 mb-6">Enter your PIN</p>
      <div className={`flex gap-3 mb-8 transition-all duration-150 ${shake ? 'translate-x-2' : ''}`}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${i < pin.length ? 'bg-rose-400 border-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.5)]' : 'bg-transparent border-slate-600'}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
        {PAD.map((key, i) => {
          if (key === '') return <div key={i} />;
          if (key === '⌫') return (
            <button key={i} onClick={handleDelete} className="h-14 rounded-2xl bg-slate-800/60 border border-slate-700/40 text-slate-400 flex items-center justify-center active:scale-95 transition-transform">
              <Delete size={18} />
            </button>
          );
          return (
            <button key={i} onClick={() => handleDigit(key)} className="h-14 rounded-2xl bg-slate-800/60 border border-slate-700/40 text-slate-100 text-xl font-semibold active:scale-95 active:bg-slate-700/80 transition-all">
              {key}
            </button>
          );
        })}
      </div>
      <button onClick={handleSubmit} disabled={pin.length === 0} className="mt-6 w-full max-w-[260px] flex items-center justify-center gap-2 bg-rose-600 disabled:opacity-40 text-white font-semibold py-3 rounded-xl transition-colors shadow-[0_0_16px_rgba(244,63,94,0.2)]">
        <ShieldCheck size={18} />Unlock
      </button>
    </div>
  );
}

export default function AdminTab() {
  const { myName, settings, showToast, loadSettings, loadPendingPayments, loadPlayerTransfers, pinVerified, completedSessions, completeSession } = useApp();
  const [admin1, setAdmin1] = useState(settings.admin1 || 'Eswar');
  const [admin2, setAdmin2] = useState(settings.admin2 || 'Arun');
  const [tueStart, setTueStart] = useState('6:00 PM');
  const [tueEnd, setTueEnd] = useState('8:00 PM');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [completing, setCompleting] = useState<'saturday' | 'tuesday' | null>(null);

  useEffect(() => {
    if (pinVerified) {
      loadPendingPayments();
      loadPlayerTransfers();
    }
    try {
      const t = JSON.parse(settings.tue_time || '{}');
      if (t.start) setTueStart(t.start);
      if (t.end) setTueEnd(t.end);
    } catch { /* ignore */ }
    setAdmin1(settings.admin1 || 'Eswar');
    setAdmin2(settings.admin2 || 'Arun');
  }, [settings, pinVerified]);

  if (!pinVerified) return <PinLockScreen />;

  const handleSaveAdmins = async () => {
    await supabase.from('settings').upsert({ key: 'admin1', value: admin1 }, { onConflict: 'key' });
    await supabase.from('settings').upsert({ key: 'admin2', value: admin2 }, { onConflict: 'key' });
    await loadSettings();
    showToast('Admins updated!');
  };

  const handleSaveTueTime = async () => {
    const val = JSON.stringify({ start: tueStart, end: tueEnd });
    await supabase.from('settings').upsert({ key: 'tue_time', value: val }, { onConflict: 'key' });
    await loadSettings();
    showToast('Tuesday time updated!');
  };

  const handleBroadcastSend = async () => {
    const msg = broadcastMsg.trim();
    if (!msg) return;
    setBroadcasting(true);
    await supabase.from('broadcast_messages').insert({ content: msg, sent_by: myName || 'Admin' });
    await notifyBroadcast(msg, myName || 'Admin');
    setBroadcasting(false);
    setShowBroadcast(false);
    setBroadcastMsg('');
    showToast('Broadcast sent to all players!');
  };

  const handleCompleteSessionManual = async (day: Day) => {
    if (!window.confirm(`Force manual completion calculation for ${day} session?`)) return;
    setCompleting(day);
    try {
      // Cleanly link execution to our unified ledger mutation logic inside AppContext
      await completeSession(day);
    } catch (err: any) {
      showToast(`Deduction calculation failed: ${err.message}`);
    } finally {
      setCompleting(null);
    }
  };

  const handleScheduleReminder = async () => {
    const week = getWeekKey();
    const msg = `Session reminder for week ${week}`;
    await supabase.from('broadcast_messages').insert({ content: msg, sent_by: myName || 'Admin' });
    await notifyBroadcast(msg, myName || 'Admin');
    showToast('Reminder sent!');
  };

  return (
    <div className="px-4 pt-4 pb-6">
      <PendingTransfers />
      
      <CreateExtraSession />
      <div className="neon-card card-amber mb-4">
        <div className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
          <span>🔒</span> Voting Control
        </div>
        <VotingLockToggle day="saturday" />
        <VotingLockToggle day="tuesday" />
      </div>
      <div className="neon-card card-sky mb-4">
        <div className="text-sm font-semibold text-slate-200 mb-3">Court Management</div>
        <CourtToggle day="saturday" />
        <CourtToggle day="tuesday" />
      </div>
      <div className="neon-card card-emerald mb-4">
        <div className="flex items-center gap-2 mb-3">
          <CheckCircle size={15} className="text-emerald-400" />
          <span className="text-sm font-semibold text-slate-200">Complete Session</span>
        </div>
        <div className="text-xs text-slate-500 mb-3">Manually complete a session, deduct fees, and send emails to all players. Use this if auto-completion didn't trigger.</div>
        {(['saturday', 'tuesday'] as const).map(day => {
          const week = getWeekKey();
          const done = completedSessions.some(s => s.week === week && s.day === day);
          return (
            <div key={day} className="flex items-center justify-between bg-slate-800/50 rounded-xl px-4 py-3 mb-2">
              <div>
                <div className="text-sm font-medium text-slate-200 capitalize">{day}</div>
                <div className="text-xs text-slate-500 mt-0.5">{done ? 'Already completed this week' : 'Not yet completed'}</div>
              </div>
              {done ? (
                <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
                  <CheckCircle size={14} /> Done
                </div>
              ) : (
                <button
                  onClick={() => handleCompleteSessionManual(day)}
                  disabled={completing === day}
                  className="text-xs px-3 py-1.5 rounded-lg bg-emerald-700/60 hover:bg-emerald-600/70 text-emerald-200 font-semibold border border-emerald-600/40 transition-colors disabled:opacity-50"
                >
                  {completing === day ? 'Completing...' : 'Complete'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="neon-card card-lime mb-4">
        <div className="text-sm font-semibold text-slate-200 mb-3">Tuesday Session Time</div>
        <div className="grid grid-cols-2 gap-2 mb-2">
          <input type="text" value={tueStart} onChange={e => setTueStart(e.target.value)} placeholder="Start" className="w-full bg-slate-800/60 border border-slate-700/60 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500" />
          <input type="text" value={tueEnd} onChange={e => setTueEnd(e.target.value)} placeholder="End" className="w-full bg-slate-800/60 border border-slate-700/60 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500" />
        </div>
        <button onClick={handleSaveTueTime} className="w-full bg-slate-800/60 hover:bg-slate-700/60 text-slate-100 rounded-xl py-2 text-sm font-semibold transition-colors border border-slate-700/40">Save Time</button>
      </div>
      <div className="neon-card card-rose mb-4">
        <div className="text-sm font-semibold text-slate-200 mb-3">Admin Names</div>
        <div className="grid grid-cols-2 gap-2 mb-2">
          <input type="text" value={admin1} onChange={e => setAdmin1(e.target.value)} placeholder="Admin 1" className="w-full bg-slate-800/60 border border-slate-700/60 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500" />
          <input type="text" value={admin2} onChange={e => setAdmin2(e.target.value)} placeholder="Admin 2" className="w-full bg-slate-800/60 border border-slate-700/60 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500" />
        </div>
        <button onClick={handleSaveAdmins} className="w-full bg-slate-800/60 hover:bg-slate-700/60 text-slate-100 rounded-xl py-2 text-sm font-semibold transition-colors border border-slate-700/40">Save Admins</button>
      </div>
      <div className="neon-card card-cyan mb-4">
        <div className="flex items-center gap-2 mb-3">
          <Send size={16} className="text-cyan-400" />
          <span className="text-sm font-semibold text-slate-200">Notifications</span>
        </div>
        <div className="flex flex-col gap-2">
          <button onClick={handleScheduleReminder} className="w-full bg-slate-800/50 border border-slate-700/40 text-slate-200 rounded-xl py-2.5 text-sm font-medium text-left px-4 hover:bg-slate-700/50 transition-colors">Schedule Session Reminder</button>
          <button onClick={() => setShowBroadcast(v => !v)} className="w-full bg-slate-800/50 border border-slate-700/40 text-slate-200 rounded-xl py-2.5 text-sm font-medium text-left px-4 hover:bg-slate-700/50 transition-colors">Broadcast Message</button>
          {showBroadcast && (
            <div className="bg-slate-900/60 border border-slate-700/40 rounded-xl p-3 space-y-2">
              <textarea value={broadcastMsg} onChange={e => setBroadcastMsg(e.target.value)} placeholder="Type your message..." rows={3} className="w-full bg-slate-800/60 border border-slate-700/40 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none resize-none" />
              <div className="flex gap-2">
                <button onClick={() => { setShowBroadcast(false); setBroadcastMsg(''); }} className="flex-1 py-2 rounded-lg bg-slate-700/50 text-slate-300 text-sm border border-slate-600/40">Cancel</button>
                <button onClick={handleBroadcastSend} disabled={!broadcastMsg.trim() || broadcasting} className="flex-1 py-2 rounded-lg bg-cyan-600 disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-1.5"><Send size={14} />{broadcasting ? 'Sending...' : 'Send'}</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <PendingPayments />
      <AllBalances />
    </div>
  );
}