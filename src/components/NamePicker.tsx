import { useState, useEffect } from 'react';
import { Mail, ChevronRight, Check, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { makeInitials, THEMES, getSavedTheme, applyTheme, type ThemeId } from '../lib/constants';
import { supabase } from '../lib/supabase';

export default function NamePicker() {
  const { players, setMyName, setShowNamePicker, showNamePicker, myName, dataReady, loadPlayers } = useApp();
  const [step, setStep] = useState<'pick' | 'email'>('pick');
  const [selectedName, setSelectedName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeTheme, setActiveTheme] = useState<ThemeId>(getSavedTheme);

  const handleThemeChange = (id: ThemeId) => {
    setActiveTheme(id);
    applyTheme(id);
  };

  useEffect(() => {
    if (dataReady && !myName) setShowNamePicker(true);
  }, [dataReady, myName]);

  useEffect(() => {
    if (!showNamePicker) {
      setStep('pick');
      setSelectedName('');
      setEmail('');
    }
  }, [showNamePicker]);

  if (!showNamePicker) return null;

  const handleSelect = (name: string) => {
    const player = players.find(p => p.name === name);
    setSelectedName(name);
    setEmail(player?.email ?? '');
    setStep('email');
  };

  const handleConfirm = async () => {
    if (!selectedName) return;
    setSaving(true);
    const trimmed = email.trim().toLowerCase();
    if (trimmed) {
      await supabase.from('players').update({ email: trimmed }).eq('name', selectedName);
      await loadPlayers();
    }
    setMyName(selectedName);
    setShowNamePicker(false);
    setSaving(false);
  };

  const handleSkipEmail = () => {
    setMyName(selectedName);
    setShowNamePicker(false);
  };

  const selectedPlayer = players.find(p => p.name === selectedName);
  const emailValid = email.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      zIndex: 9999,
      background: 'rgba(0,0,0,0.97)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'flex-start',
      overflowY: 'auto',
      padding: '0 0 40px 0',
    }}>
      {/* Header */}
      <div style={{
        width: '100%',
        padding: '60px 24px 24px',
        textAlign: 'center',
        background: 'linear-gradient(180deg, #0a0a0a 0%, transparent 100%)',
        position: 'sticky',
        top: 0,
        zIndex: 1,
      }}>
        <div style={{ fontSize: 42, marginBottom: 12 }}>🏸</div>
        {step === 'pick' ? (
          <>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#f0f0f5', marginBottom: 8, letterSpacing: -0.5 }}>
              Welcome to Badminton Boys!
            </div>
            <div style={{ fontSize: 13, color: '#55556a' }}>Who are you? Pick your name to get started.</div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#f0f0f5', marginBottom: 6, letterSpacing: -0.5 }}>
              Hi, {selectedName}!
            </div>
            <div style={{ fontSize: 13, color: '#55556a', maxWidth: 280, margin: '0 auto' }}>
              Add your email to receive session stats and monthly summaries.
            </div>
          </>
        )}
      </div>

      <div style={{ width: '100%', maxWidth: 430, padding: '8px 16px' }}>
        {step === 'pick' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {players.map((p) => {
              const initials = makeInitials(p.name);
              return (
                <button
                  key={p.name}
                  onClick={() => handleSelect(p.name)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '14px 16px',
                    background: '#1e1e30',
                    border: '1px solid #252538',
                    borderRadius: 14,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    textAlign: 'left',
                  }}
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLButtonElement).style.border = '1px solid #e8745a';
                    (e.currentTarget as HTMLButtonElement).style.background = '#251e2a';
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLButtonElement).style.border = '1px solid #252538';
                    (e.currentTarget as HTMLButtonElement).style.background = '#1e1e30';
                  }}
                >
                  <div style={{
                    width: 44, height: 44, borderRadius: 12,
                    background: p.color.bg, color: p.color.fg,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 14, fontWeight: 700, flexShrink: 0,
                  }}>
                    {initials}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#f0f0f5' }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: '#55556a', marginTop: 2 }}>
                      {p.email ? `📧 ${p.email}` : 'Tap to continue'}
                    </div>
                  </div>
                  <ChevronRight size={16} color="#33334a" />
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Selected player card */}
            {selectedPlayer && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 14,
                padding: '14px 16px',
                background: '#1a2a1a',
                border: '1px solid #2a3a2a',
                borderRadius: 14,
              }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 12,
                  background: selectedPlayer.color.bg, color: selectedPlayer.color.fg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 14, fontWeight: 700, flexShrink: 0,
                }}>
                  {makeInitials(selectedPlayer.name)}
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#f0f0f5' }}>{selectedPlayer.name}</div>
                  <div style={{ fontSize: 11, color: '#3a7a3a' }}>Selected</div>
                </div>
              </div>
            )}

            {/* Email input */}
            <div>
              <label style={{ fontSize: 12, color: '#55556a', display: 'block', marginBottom: 8 }}>
                Email address (optional)
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={15} color="#55556a" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  style={{
                    width: '100%',
                    background: '#1e1e30',
                    border: `1px solid ${!emailValid ? '#7f1d1d' : '#252538'}`,
                    borderRadius: 12,
                    padding: '12px 14px 12px 40px',
                    fontSize: 14,
                    color: '#f0f0f5',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
              {!emailValid && (
                <div style={{ fontSize: 11, color: '#f87171', marginTop: 5 }}>Please enter a valid email address.</div>
              )}
              <div style={{ fontSize: 11, color: '#33334a', marginTop: 6 }}>
                You'll get session recap emails and a monthly stats summary.
              </div>
            </div>

            {/* Confirm button */}
            <button
              onClick={handleConfirm}
              disabled={saving || !emailValid}
              style={{
                width: '100%',
                padding: '14px',
                background: saving || !emailValid ? '#1e1e30' : '#16a34a',
                border: 'none',
                borderRadius: 14,
                color: saving || !emailValid ? '#55556a' : '#fff',
                fontSize: 15,
                fontWeight: 700,
                cursor: saving || !emailValid ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                transition: 'all 0.15s',
              }}
            >
              <Check size={16} />
              {saving ? 'Saving...' : email.trim() ? 'Save & Continue' : 'Continue without email'}
            </button>

            {/* Back */}
            <button
              onClick={() => setStep('pick')}
              style={{
                width: '100%',
                padding: '12px',
                background: 'transparent',
                border: '1px solid #252538',
                borderRadius: 14,
                color: '#55556a',
                fontSize: 14,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              }}
            >
              <ArrowLeft size={14} />
              Not me — go back
            </button>
          </div>
        )}
        {/* Theme section */}
        <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid #1e1e2e' }}>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#44445a', marginBottom: 12 }}>
            Theme
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {THEMES.map(theme => (
              <button
                key={theme.id}
                onClick={() => handleThemeChange(theme.id)}
                title={theme.label}
                style={{
                  flex: 1,
                  height: 52,
                  borderRadius: 12,
                  background: theme.swatchGradient,
                  border: activeTheme === theme.id
                    ? '2px solid #00e5ff'
                    : '1px solid rgba(255,255,255,0.08)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  padding: 0,
                  transition: 'all 0.2s ease',
                  boxShadow: activeTheme === theme.id ? '0 0 10px rgba(0,229,255,0.3)' : 'none',
                }}
              >
                <span style={{ fontSize: 16, lineHeight: 1 }}>{theme.emoji}</span>
                <span style={{ fontSize: 9, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: activeTheme === theme.id ? '#00e5ff' : '#44445a' }}>
                  {theme.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
