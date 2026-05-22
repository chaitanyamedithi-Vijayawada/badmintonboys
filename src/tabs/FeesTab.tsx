import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useFunds } from '../hooks/useFunds';

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-CA', {
    year: 'numeric', month: 'short', day: 'numeric',
  });

const LABELS = {
  top_up:       'Top-Up',
  match_charge: 'Match Charge',
  misc_charge:  'Misc Charge',
};
const TX_COLOR = {
  top_up:       'text-cyan-400',
  match_charge: 'text-red-400',
  misc_charge:  'text-orange-400',
};

const balColor  = (n) => (n >= 0 ? 'text-cyan-400' : 'text-red-400');
const fmtAmt    = (n) => (n >= 0 ? `$${Number(n).toFixed(2)}` : `-$${Math.abs(Number(n)).toFixed(2)}`);
const fmtSigned = (n) => (n >= 0 ? `+$${Number(n).toFixed(2)}` : `-$${Math.abs(Number(n)).toFixed(2)}`);
const fmtHrs    = (n) => `${Number(n).toFixed(1)} hrs`;

function Card({ children, className = '' }) {
  return (
    <div className={`bg-gray-900 border border-gray-700 rounded-xl p-4 ${className}`}>
      {children}
    </div>
  );
}

function SectionTitle({ title }) {
  return (
    <h3 className="text-cyan-400 font-semibold text-xs uppercase tracking-widest mb-3">
      {title}
    </h3>
  );
}

function Field({ label, type = 'text', value, onChange, placeholder }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs text-gray-400">{label}</label>}
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-white
                   text-sm focus:outline-none focus:border-cyan-400 transition-colors"
      />
    </div>
  );
}

function Btn({ onClick, children, disabled, variant = 'primary', size = 'md' }) {
  const base = 'rounded-lg font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed';
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm' };
  const vars = {
    primary: 'bg-cyan-500 text-black hover:bg-cyan-400',
    ghost:   'border border-gray-600 text-gray-300 hover:border-cyan-400 hover:text-cyan-400',
    danger:  'bg-red-600 text-white hover:bg-red-500',
  };
  return (
    <button onClick={onClick} disabled={disabled}
      className={`${base} ${sizes[size]} ${vars[variant]}`}>
      {children}
    </button>
  );
}

function Divider() {
  return <div className="border-b border-gray-800" />;
}

function CourtHoursCard({ courtHours, threshold, showAlert }) {
  const { purchased, used, remaining } = courtHours;
  const isLow = remaining < threshold;
  return (
    <Card className={showAlert && isLow ? 'border-orange-700' : ''}>
      <SectionTitle title="Court Hours" />
      {showAlert && isLow && (
        <div className="flex items-center gap-2 bg-orange-950 border border-orange-700
                        rounded-lg px-3 py-2 mb-3">
          <span className="text-orange-400 text-sm">⚠</span>
          <p className="text-orange-400 text-xs font-medium">
            Court hours low: {fmtHrs(remaining)} remaining (threshold: {threshold} hrs)
          </p>
        </div>
      )}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-800 rounded-lg p-3 text-center">
          <p className="text-gray-500 text-xs mb-1">Purchased</p>
          <p className="text-cyan-400 text-xl font-bold">{fmtHrs(purchased)}</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-3 text-center">
          <p className="text-gray-500 text-xs mb-1">Used</p>
          <p className="text-orange-400 text-xl font-bold">{fmtHrs(used)}</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-3 text-center">
          <p className="text-gray-500 text-xs mb-1">Remaining</p>
          <p className={`text-xl font-bold ${balColor(remaining)}`}>{fmtHrs(remaining)}</p>
        </div>
      </div>
    </Card>
  );
}

function TopUpModal({ player, onConfirm, onClose }) {
  const [amount, setAmount] = useState('');
  const [note, setNote]     = useState('');
  const [busy, setBusy]     = useState(false);
  const [err, setErr]       = useState('');

  const handleSubmit = async () => {
    const val = parseFloat(amount);
    if (!val || val <= 0) return setErr('Enter a valid positive amount');
    setBusy(true); setErr('');
    try {
      await onConfirm(player.id, val, note.trim());
      onClose();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-cyan-900 rounded-xl p-6 w-full max-w-sm flex flex-col gap-4">
        <div>
          <h2 className="text-white font-semibold text-lg">Top Up</h2>
          <p className="text-gray-400 text-sm">{player.name}</p>
        </div>
        <Field label="Amount ($)" type="number" value={amount}
               onChange={setAmount} placeholder="0.00" />
        <Field label="Note (optional)" value={note}
               onChange={setNote} placeholder="e.g. Cash received" />
        {err && <p className="text-red-400 text-xs">{err}</p>}
        <div className="flex gap-2 justify-end">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn onClick={handleSubmit} disabled={busy}>
            {busy ? 'Saving…' : 'Confirm Top Up'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

function FundSummaryCard({ fundBalance }) {
  return (
    <Card>
      <SectionTitle title="Fund Summary" />
      <div className="text-center py-3">
        <p className="text-gray-400 text-xs mb-1">Total Fund Available</p>
        <p className={`text-5xl font-bold tracking-tight ${balColor(fundBalance)}`}>
          {fmtAmt(fundBalance)}
        </p>
        <p className="text-gray-600 text-xs mt-2">Sum of all player balances · always live</p>
      </div>
    </Card>
  );
}

function PlayerBalancesList({ playerBalances, onTopUp }) {
  return (
    <Card>
      <SectionTitle title="Player Balances" />
      <div className="flex flex-col">
        {playerBalances.map((p, i) => (
          <div key={p.id}>
            <div className="flex items-center justify-between py-3">
              <div>
                <p className="text-white text-sm font-medium">{p.name}</p>
                <p className={`text-xs font-semibold ${balColor(p.balance)}`}>
                  {fmtAmt(p.balance)}
                </p>
              </div>
              <Btn size="sm" variant="ghost" onClick={() => onTopUp(p)}>+ Top Up</Btn>
            </div>
            {i < playerBalances.length - 1 && <Divider />}
          </div>
        ))}
        {playerBalances.length === 0 && (
          <p className="text-gray-500 text-sm text-center py-4">No players found</p>
        )}
      </div>
    </Card>
  );
}

function PendingSessionsSection({ pendingSessions, onApply }) {
  const [busy, setBusy] = useState(null);
  const [err, setErr]   = useState('');

  const handleApply = async (sessionId) => {
    setBusy(sessionId); setErr('');
    try { await onApply(sessionId); }
    catch (e) { setErr(e.message); }
    finally { setBusy(null); }
  };

  if (pendingSessions.length === 0) return null;

  return (
    <Card className="border-orange-900">
      <SectionTitle title="⚠ Pending Match Charges" />
      <p className="text-gray-400 text-xs mb-3">
        These sessions have not had match charges applied yet.
      </p>
      {err && <p className="text-red-400 text-xs mb-2">{err}</p>}
      <div className="flex flex-col">
        {pendingSessions.map((s, i) => (
          <div key={s.id}>
            <div className="flex items-center justify-between py-3">
              <div>
                <p className="text-white text-sm font-medium">{fmtDate(s.session_date)}</p>
                <p className="text-gray-500 text-xs mt-0.5">
                  {s.players_count} players · ${Number(s.per_person).toFixed(2)}/each
                  · Total ${Number(s.total_cost).toFixed(2)}
                </p>
              </div>
              <Btn size="sm" variant="danger"
                   disabled={busy === s.id}
                   onClick={() => handleApply(s.id)}>
                {busy === s.id ? 'Applying…' : 'Apply Charges'}
              </Btn>
            </div>
            {i < pendingSessions.length - 1 && <Divider />}
          </div>
        ))}
      </div>
    </Card>
  );
}

function MiscChargesSection({ miscCharges, onAdd }) {
  const [open, setOpen]   = useState(false);
  const [total, setTotal] = useState('');
  const [note, setNote]   = useState('');
  const [busy, setBusy]   = useState(false);
  const [err, setErr]     = useState('');

  const handleSubmit = async () => {
    const val = parseFloat(total);
    if (!val || val <= 0) return setErr('Enter a valid amount');
    if (!note.trim()) return setErr('Description is required');
    setBusy(true); setErr('');
    try {
      await onAdd(val, note.trim());
      setTotal(''); setNote(''); setOpen(false);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <SectionTitle title="Misc Charges" />
        <Btn size="sm" variant="ghost" onClick={() => setOpen(v => !v)}>
          {open ? 'Cancel' : '+ Add'}
        </Btn>
      </div>
      {open && (
        <div className="flex flex-col gap-3 mb-4 p-3 bg-gray-800 rounded-lg">
          <Field label="Total Amount ($)" type="number"
                 value={total} onChange={setTotal} placeholder="0.00" />
          <Field label="Description" value={note} onChange={setNote}
                 placeholder="e.g. Shuttlecock purchase" />
          {err && <p className="text-red-400 text-xs">{err}</p>}
          <Btn onClick={handleSubmit} disabled={busy}>
            {busy ? 'Applying…' : 'Apply to All Players'}
          </Btn>
        </div>
      )}
      <div className="flex flex-col">
        {miscCharges.map((mc, i) => (
          <div key={mc.id}>
            <div className="flex items-start justify-between py-3">
              <div>
                <p className="text-white text-sm">{mc.note || '—'}</p>
                <p className="text-gray-500 text-xs mt-0.5">
                  {fmtDate(mc.created_at)} · ${Number(mc.per_player_amount).toFixed(2)}/player
                </p>
              </div>
              <p className="text-orange-400 text-sm font-semibold">
                -${Number(mc.total_amount).toFixed(2)}
              </p>
            </div>
            {i < miscCharges.length - 1 && <Divider />}
          </div>
        ))}
        {miscCharges.length === 0 && !open && (
          <p className="text-gray-500 text-sm text-center py-2">No misc charges yet</p>
        )}
      </div>
    </Card>
  );
}

function CourtPaymentsSection({ courtPayments, onAdd }) {
  const [open, setOpen]     = useState(false);
  const [amount, setAmount] = useState('');
  const [hours, setHours]   = useState('');
  const [note, setNote]     = useState('');
  const [paidAt, setPaidAt] = useState('');
  const [busy, setBusy]     = useState(false);
  const [err, setErr]       = useState('');

  const handleSubmit = async () => {
    const val = parseFloat(amount);
    if (!val || val <= 0) return setErr('Enter a valid amount');
    if (!paidAt) return setErr('Date is required');
    setBusy(true); setErr('');
    try {
      await onAdd({ amount: val, hoursPurchased: parseFloat(hours) || 0, note: note.trim(), paidAt });
      setAmount(''); setHours(''); setNote(''); setPaidAt(''); setOpen(false);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <SectionTitle title="Court Payments" />
        <Btn size="sm" variant="ghost" onClick={() => setOpen(v => !v)}>
          {open ? 'Cancel' : '+ Add'}
        </Btn>
      </div>
      {open && (
        <div className="flex flex-col gap-3 mb-4 p-3 bg-gray-800 rounded-lg">
          <Field label="Amount ($)" type="number"
                 value={amount} onChange={setAmount} placeholder="0.00" />
          <Field label="Hours Purchased (optional)" type="number"
                 value={hours} onChange={setHours} placeholder="e.g. 10 — blank if none" />
          <Field label="Date Paid" type="date" value={paidAt} onChange={setPaidAt} />
          <Field label="Note (optional)" value={note} onChange={setNote}
                 placeholder="e.g. 5 courts, Saturday morning" />
          {err && <p className="text-red-400 text-xs">{err}</p>}
          <Btn onClick={handleSubmit} disabled={busy}>
            {busy ? 'Saving…' : 'Save Payment'}
          </Btn>
        </div>
      )}
      <div className="flex flex-col">
        {courtPayments.map((cp, i) => (
          <div key={cp.id}>
            <div className="flex items-start justify-between py-3">
              <div>
                <p className="text-white text-sm">{cp.note || '—'}</p>
                <p className="text-gray-500 text-xs mt-0.5">
                  {fmtDate(cp.paid_at)}
                  {Number(cp.hours_purchased) > 0 ? ` · ${fmtHrs(cp.hours_purchased)} added` : ''}
                </p>
              </div>
              <p className="text-red-400 text-sm font-semibold">
                -${Number(cp.amount).toFixed(2)}
              </p>
            </div>
            {i < courtPayments.length - 1 && <Divider />}
          </div>
        ))}
        {courtPayments.length === 0 && !open && (
          <p className="text-gray-500 text-sm text-center py-2">No court payments logged yet</p>
        )}
      </div>
    </Card>
  );
}

function PlayerFundView({ myBalance, fundBalance, myTransactions }) {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <SectionTitle title="My Balance" />
        <div className="text-center py-3">
          <p className={`text-5xl font-bold tracking-tight ${balColor(myBalance)}`}>
            {fmtAmt(myBalance)}
          </p>
          {myBalance < 0 && (
            <p className="text-red-400 text-xs mt-2">
              ⚠ Negative balance — please top up with your admin
            </p>
          )}
        </div>
      </Card>
      <Card>
        <SectionTitle title="Club Fund" />
        <div className="text-center py-2">
          <p className={`text-3xl font-bold ${balColor(fundBalance)}`}>
            {fmtAmt(fundBalance)}
          </p>
          <p className="text-gray-500 text-xs mt-1">Total available across all members</p>
        </div>
      </Card>
      <Card>
        <SectionTitle title="My Transactions" />
        <div className="flex flex-col">
          {myTransactions.map((t, i) => (
            <div key={t.id}>
              <div className="flex items-center justify-between py-3">
                <div>
                  <p className={`text-sm font-medium ${TX_COLOR[t.type]}`}>
                    {LABELS[t.type]}
                  </p>
                  <p className="text-gray-500 text-xs mt-0.5">
                    {fmtDate(t.created_at)}{t.note ? ` · ${t.note}` : ''}
                  </p>
                </div>
                <p className={`text-sm font-semibold
                  ${Number(t.amount) >= 0 ? 'text-cyan-400' : 'text-red-400'}`}>
                  {fmtSigned(t.amount)}
                </p>
              </div>
              {i < myTransactions.length - 1 && <Divider />}
            </div>
          ))}
          {myTransactions.length === 0 && (
            <p className="text-gray-500 text-sm text-center py-4">No transactions yet</p>
          )}
        </div>
      </Card>
    </div>
  );
}

export default function FeesTab() {
  const { currentUser } = useApp();
  const isAdmin = currentUser?.role === 'admin';

  const {
    fundBalance, playerBalances,
    myBalance, myTransactions,
    courtPayments, miscCharges, pendingSessions,
    courtHours, courtHoursAlertThreshold,
    loading, error,
    addTopUp, addMiscCharge, applyMatchCharges, addCourtPayment,
  } = useFunds(currentUser);

  const [topUpTarget, setTopUpTarget] = useState(null);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-cyan-400 text-sm animate-pulse">Loading fund data…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-red-400 text-sm">Error: {error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-24">
      {!isAdmin && (
        <CourtHoursCard
          courtHours={courtHours}
          threshold={courtHoursAlertThreshold}
          showAlert={false}
        />
      )}
      {isAdmin ? (
        <>
          <FundSummaryCard fundBalance={fundBalance} />
          <CourtHoursCard
            courtHours={courtHours}
            threshold={courtHoursAlertThreshold}
            showAlert={true}
          />
          <PendingSessionsSection
            pendingSessions={pendingSessions}
            onApply={applyMatchCharges}
          />
          <PlayerBalancesList
            playerBalances={playerBalances}
            onTopUp={setTopUpTarget}
          />
          <MiscChargesSection
            miscCharges={miscCharges}
            onAdd={addMiscCharge}
          />
          <CourtPaymentsSection
            courtPayments={courtPayments}
            onAdd={addCourtPayment}
          />
        </>
      ) : (
        <PlayerFundView
          myBalance={myBalance}
          fundBalance={fundBalance}
          myTransactions={myTransactions}
        />
      )}
      {topUpTarget && (
        <TopUpModal
          player={topUpTarget}
          onConfirm={addTopUp}
          onClose={() => setTopUpTarget(null)}
        />
      )}
    </div>
  );
}