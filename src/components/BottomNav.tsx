import { Home, Swords, Users, DollarSign, Clock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TabId } from '../types';

interface NavItemConfig {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  glowColor: string;
  activeColor: string;
  secondaryColor: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'sessions',
    label: 'Home',
    icon: Home,
    glowColor: 'shadow-[0_0_12px_rgba(34,211,238,0.3)]',
    activeColor: 'text-cyan-400',
    secondaryColor: 'text-cyan-600',
  },
  {
    id: 'match',
    label: 'Match',
    icon: Swords,
    glowColor: 'shadow-[0_0_12px_rgba(163,230,53,0.3)]',
    activeColor: 'text-lime-400',
    secondaryColor: 'text-lime-600',
  },
  {
    id: 'players',
    label: 'Players',
    icon: Users,
    glowColor: 'shadow-[0_0_12px_rgba(244,114,182,0.3)]',
    activeColor: 'text-pink-400',
    secondaryColor: 'text-pink-600',
  },
  {
    id: 'fees',
    label: 'Fees',
    icon: DollarSign,
    glowColor: 'shadow-[0_0_12px_rgba(52,211,153,0.3)]',
    activeColor: 'text-emerald-400',
    secondaryColor: 'text-emerald-600',
  },
  {
    id: 'history',
    label: 'History',
    icon: Clock,
    glowColor: 'shadow-[0_0_12px_rgba(251,191,36,0.25)]',
    activeColor: 'text-amber-400',
    secondaryColor: 'text-amber-600',
  },
  {
    id: 'admin',
    label: 'Admin',
    icon: ShieldCheck,
    glowColor: 'shadow-[0_0_12px_rgba(251,113,133,0.3)]',
    activeColor: 'text-rose-400',
    secondaryColor: 'text-rose-600',
  },
];

export default function BottomNav() {
  const { activeTab, setActiveTab } = useApp();

  return (
    <div className="sticky bottom-0 z-50" style={{
      background: "var(--nav-bg)",
      backdropFilter: 'blur(16px)',
      borderTop: '1px solid var(--nav-border)',
      boxShadow: '0 -4px 24px rgba(0,0,0,0.5)',
    }}>
      <div className="flex">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 flex flex-col items-center gap-1 py-3 px-0.5 border-none bg-transparent cursor-pointer transition-all duration-300 relative ${
                isActive ? item.activeColor : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] rounded-full bg-current"
                  style={{ boxShadow: '0 0 8px currentColor' }}
                />
              )}
              <span
                className={`relative rounded-xl p-1.5 transition-all duration-300 ${
                  isActive ? `${item.glowColor} bg-white/[0.06]` : ''
                }`}
              >
                <Icon
                  size={26}
                  strokeWidth={isActive ? 2.4 : 1.8}
                  className="transition-all duration-300"
                />
                {isActive && (
                  <Icon
                    size={26}
                    strokeWidth={1}
                    className={`absolute inset-1.5 ${item.secondaryColor} opacity-60 blur-[3px] transition-all duration-300`}
                  />
                )}
              </span>
              <span className={`font-display text-[11px] font-semibold leading-tight tracking-[0.12em] uppercase transition-all duration-300 ${
                isActive ? 'opacity-100' : 'text-cyan-400 opacity-60'
              }`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
