import { useState, useRef, useMemo } from 'react';
import { Plus, Trash2, Mail, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { supabase } from '../lib/supabase';

import { COLORS, makeInitials } from '../lib/constants';

const SKILL_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  E: { label: 'E', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' },
  I: { label: 'I', color: 'text-sky-400',  bg: 'bg-sky-500/10 border-sky-500/30' },
  B: { label: 'B', color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
};

export default function PlayersTab() {
  const { players, setPlayers, showToast, verifyAdminPin, pinVerified, settings } = useApp();
  const [newName, setNewName] = useState('');
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fundManager = settings.admin2 || '';

  const handleAddPlayer = async () => {
    const name = newName.trim();
    if (!name) return;
    if (!verifyAdminPin()) return;
    if (players.find(p => p.name.toLowerCase() === name.toLowerCase())) {
      showToast('Player already exists');
      return;
    }
    const colorIndex = players.length % COLORS.length;
    const color = COLORS[colorIndex];
    const initials = makeInitials(name);
    const newPlayer = { name, skill: null, balance: 0, color, initials };
    await supabase.from('players').upsert({ name, skill: null }, { onConflict: 'name' });
    // wallets line removed — balance lives in transactions now
    setPlayers(prev => [...prev, newPlayer]);
    setNewName('');
    showToast(`${name} added!`);
  };

  const handleDeletePlayer = async (name: string) => {
    if (!verifyAdminPin()) return;
    if (!window.confirm(`Delete ${name}? This cannot be undone.`)) return;
    await supabase.from('players').delete().eq('name', name);
    // wallets line removed — transactions cascade delete via FK
    setPlayers(prev => prev.filter(p => p.name !== name));
    showToast(`${name} removed`);
  };

  const handleSetSkill = async (name: string, skill: string | null) => {
    if (!verifyAdminPin()) return;
    await supabase.from('players').update({ skill }).eq('name', name);
    setPlayers(prev => prev.map(p => p.name === name ? { ...p, skill } : p));
  };

  const handleLongPressStart = (name: string) => {
    longPressTimer.current = setTimeout(() => handleDeletePlayer(name), 700);
  };

  const handleLongPressEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState('');

  const handleEditEmail = (name: string, currentEmail: string | null | undefined) => {
    setEditingEmail(name);
    setEmailDraft(currentEmail ?? '');
  };

  const handleSaveEmail = async (name: string) => {
    const trimmed = emailDraft.trim().toLowerCase();
    await supabase.from('players').update({ email: trimmed || null }).eq('name', name);
    setPlayers(prev => prev.map(p => p.name === name ? { ...p, email: trimmed || null } : p));
    setEditingEmail(null);
    showToast('Email saved');
  };

  const handleCancelEmail = () => {
    setEditingEmail(null);
    setEmailDraft('');
  };

  const lowBalancePlayers = players.filter(p => p.balance < 15).length;
  console.log('Fund manager:', fundManager);

  const totalBalance = useMemo(() => {
    return players
      .filter(p => p.name.trim().toLowerCase() !== fundManager.trim().toLowerCase())
      .reduce((sum, p) => {
        const balance = Number(p.balance) || 0;
        return sum + balance;
      }, 0);
  }, [players, fundManager]);

  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="px-4 pt-4 pb-24 overflow-y-auto">
      {/* STATS SECTION */}
      <div className="flex gap-3 mb-5">
        <div className="bg-slate-950/30 backdrop-blur-md border border-slate-800/40 p-3 rounded-2xl flex-1 text-center shadow-md">
          <div className="text-2xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-sky-400">{players.length}</div>
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mt-0.5">Players</div>
        </div>
        <div className="bg-slate-950/30 backdrop-blur-md border border-slate-800/40 p-3 rounded-2xl flex-1 text-center shadow-md">
          <div className="text-2xl font-black tracking-tight text-red-400">{lowBalancePlayers}</div>
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mt-0.5">Low Balance</div>
        </div>
        <div className="bg-slate-950/30 backdrop-blur-md border border-slate-800/40 p-3 rounded-2xl flex-1 text-center shadow-md">
          <div className="text-xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-400">
          ${totalBalance.toFixed(2)}
          </div>
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mt-0.5">Total Pool</div>
        </div>
      </div>

      {/* ADD PLAYER SECTION */}
      <div className="flex gap-2 mb-5">
        <input
          type="text"
          value={newName}
          onChange={e => setNewName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAddPlayer()}
          placeholder="Add new player..."
          className="flex-1 bg-slate-950/40 border border-slate-800/80 rounded-xl px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500/50 transition-all backdrop-blur-md"
        />
        <button
          onClick={handleAddPlayer}
          className="bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white rounded-xl px-4 py-2.5 flex items-center gap-1.5 text-sm font-bold tracking-wide transition-all active:scale-95 shadow-md shadow-cyan-950/20"
        >
          <Plus size={16} className="stroke-[2.5]" /> Add
        </button>
      </div>

      {/* ROSTER LIST */}
      <div className="flex flex-col gap-2.5">
        {sorted.map(p => {
          const isLow = p.balance < 15;
          return (
            <div
              key={p.name}
              className={`flex flex-col gap-2.5 rounded-2xl p-3 border backdrop-blur-sm transition-all duration-300 ${
                isLow
                  ? 'bg-red-950/10 border-red-500/20 shadow-sm shadow-red-950/10'
                  : 'bg-slate-950/20 border-slate-800/50 shadow-sm'
              }`}
            >
              <div
                className="flex items-center gap-3"
                onTouchStart={() => handleLongPressStart(p.name)}
                onTouchEnd={handleLongPressEnd}
                onMouseDown={() => handleLongPressStart(p.name)}
                onMouseUp={handleLongPressEnd}
                onMouseLeave={handleLongPressEnd}
              >
                {/* Avatar */}
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-black tracking-wide flex-shrink-0 shadow-inner border border-white/5"
                  style={{ background: p.color.bg, color: p.color.fg }}
                >
                  {p.initials}
                </div>

                {/* PLAYER NAME */}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-100 tracking-wide truncate uppercase">{p.name}</div>
                </div>

                {/* SKILL SELECTOR */}
                <div className="flex items-center gap-1 bg-slate-950/30 p-0.5 rounded-lg border border-slate-900/40">
                  {(['E', 'I', 'B'] as const).map(level => {
                    const s = SKILL_LABELS[level];
                    const active = p.skill === level;
                    return (
                      <button
                        key={level}
                        onClick={e => { e.stopPropagation(); handleSetSkill(p.name, active ? null : level); }}
                        className={`w-6 h-6 rounded-md border text-[10px] font-black transition-all ${
                          active
                            ? `${s.bg} ${s.color} border-opacity-100 scale-105 shadow-sm`
                            : 'bg-transparent border-transparent text-slate-500 hover:text-slate-300'
                        }`}
                        title={level === 'E' ? 'Expert' : level === 'I' ? 'Intermediate' : 'Beginner'}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>

                {/* BALANCE */}
                <div className="flex items-center gap-1.5 ml-1">
                  {isLow && (
                    <span className="text-base animate-pulse" title="Low balance!">💸</span>
                  )}
                  <span className={`text-sm font-black tracking-tight tabular-nums ${isLow ? 'text-red-400' : 'text-teal-400'}`}>
                    ${p.balance.toFixed(2)}
                  </span>
                </div>

                <button
                  onClick={e => { e.stopPropagation(); handleDeletePlayer(p.name); }}
                  className="text-slate-600 hover:text-red-400 transition-colors p-1"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {/* EMAIL SUBSYSTEM */}
              {editingEmail === p.name ? (
                <div className="flex items-center gap-2 pl-1.5" onClick={e => e.stopPropagation()}>
                  <Mail size={12} className="text-cyan-500 flex-shrink-0" />
                  <input
                    type="email"
                    value={emailDraft}
                    onChange={e => setEmailDraft(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleSaveEmail(p.name); if (e.key === 'Escape') handleCancelEmail(); }}
                    placeholder="your@email.com"
                    autoFocus
                    className="flex-1 bg-slate-950/40 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-100 placeholder-slate-600 outline-none focus:border-cyan-500/40"
                  />
                  <button onClick={() => handleSaveEmail(p.name)} className="text-teal-400 hover:text-teal-300 transition-colors p-0.5"><Check size={14} /></button>
                  <button onClick={handleCancelEmail} className="text-slate-500 hover:text-slate-300 transition-colors p-0.5"><X size={14} /></button>
                </div>
              ) : (
                <button
                  className="flex items-center gap-2 pl-1.5 text-left group w-fit"
                  onClick={e => { e.stopPropagation(); handleEditEmail(p.name, p.email); }}
                >
                  <Mail size={12} className={p.email ? 'text-cyan-500/80' : 'text-slate-600'} />
                  <span className={`text-[11px] font-medium tracking-wide transition-colors truncate ${p.email ? 'text-slate-400/80 group-hover:text-slate-300' : 'text-slate-600 group-hover:text-slate-400'}`}>
                    {p.email ?? 'Add email...'}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="text-[10px] uppercase font-bold tracking-widest text-slate-500 text-center mt-6">
        Sorted A–Z · Long press to delete
      </div>
    </div>
  );
}