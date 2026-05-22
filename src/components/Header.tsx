import { useApp } from '../context/AppContext';
import { makeInitials } from '../lib/constants';

export default function Header({ showAdmins = false }: { showAdmins?: boolean }) {
  const { settings, myName, setMyName, setShowNamePicker, players } = useApp();

  const currentPlayer = players.find(p => p.name === myName);
  const initials = myName ? makeInitials(myName) : '?';

  const handleSwitchPlayer = () => {
    localStorage.removeItem('lb_name');
    setMyName('');
    setShowNamePicker(true);
  };

  return (
    <div className="px-4 pt-10 pb-3 sticky top-0 z-50 backdrop-blur-xl" style={{ background: 'transparent' }}>
      {/* Main header card */}
      <div
        className="rounded-2xl px-4 py-3 border flex items-center justify-between mb-2"
        style={{
          background: 'rgba(15, 23, 42, 0.7)',
          borderColor: 'rgba(34, 211, 238, 0.15)',
          boxShadow: '0 4px 24px rgba(0,0,0,0.3)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div className="app-name-animated flex items-center gap-2">
          <img src="/icon-48.png" alt="" className="w-6 h-6 rounded-md flex-shrink-0" />
          <span className="text-xl font-black tracking-[0.15em] uppercase bg-gradient-to-r from-cyan-400 via-teal-300 to-sky-400 bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(34,211,238,0.2)]">
            Badminton Boys
          </span>
        </div>
        <button
          onClick={handleSwitchPlayer}
          className="flex items-center gap-1.5 bg-slate-900/40 border border-slate-800/80 rounded-xl px-2.5 py-1 hover:border-cyan-500/50 transition-colors backdrop-blur-md"
          title="Switch player"
        >
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-black flex-shrink-0 shadow-inner"
            style={{
              background: currentPlayer?.color?.bg || '#1e293b',
              color: currentPlayer?.color?.fg || '#94a3b8',
            }}
          >
            {initials}
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 hidden sm:inline">Switch</span>
        </button>
      </div>

      {showAdmins && <AdminPills settings={settings} />}
    </div>
  );
}

function AdminPills({ settings }: { settings: Record<string, string> }) {
  const admin1 = settings.admin1 || 'Eswar';
  const admin2 = settings.admin2 || 'Arun';
  const av1 = admin1.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
  const av2 = admin2.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="flex gap-2">
      {/* ADMIN 1 CARD */}
      <div
        className="flex-1 flex items-center gap-2.5 rounded-2xl p-3 border backdrop-blur-md transition-all duration-300 hover:scale-[1.02]"
        style={{
          background: 'rgba(15, 23, 42, 0.7)',
          borderColor: 'rgba(52, 211, 153, 0.25)',
          boxShadow: '0 2px 12px rgba(52,211,153,0.05)',
        }}
      >
        <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-400 text-xs font-black tracking-wider border border-emerald-500/25 flex-shrink-0">
          {av1}
        </div>
        <div>
          <div className="text-xs font-bold text-slate-200 tracking-wide">{admin1}</div>
          <div className="text-[9px] text-emerald-400 font-extrabold tracking-[0.15em] uppercase mt-0.5">Admin</div>
        </div>
      </div>

      {/* ADMIN 2 CARD */}
      <div
        className="flex-1 flex items-center gap-2.5 rounded-2xl p-3 border backdrop-blur-md transition-all duration-300 hover:scale-[1.02]"
        style={{
          background: 'rgba(15, 23, 42, 0.7)',
          borderColor: 'rgba(56, 189, 248, 0.25)',
          boxShadow: '0 2px 12px rgba(56,189,248,0.05)',
        }}
      >
        <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-cyan-500/10 text-cyan-400 text-xs font-black tracking-wider border border-cyan-500/25 flex-shrink-0">
          {av2}
        </div>
        <div>
          <div className="text-xs font-bold text-slate-200 tracking-wide">{admin2}</div>
          <div className="text-[9px] text-cyan-400 font-extrabold tracking-[0.15em] uppercase mt-0.5">Admin</div>
        </div>
      </div>
    </div>
  );
}