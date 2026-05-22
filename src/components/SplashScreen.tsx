import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onDone: () => void;
}

export default function SplashScreen({ onDone }: SplashScreenProps) {
  const [phase, setPhase] = useState<'enter' | 'hold' | 'exit'>('enter');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('hold'), 400);
    const t2 = setTimeout(() => setPhase('exit'), 2200);
    const t3 = setTimeout(onDone, 2900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onDone]);

  return (
    <div
      className="splash-root"
      style={{ opacity: phase === 'exit' ? 0 : 1 }}
    >
      {/* Court lines background */}
      <div className="splash-court">
        <div className="splash-court-line splash-line-outer" />
        <div className="splash-court-line splash-line-inner" />
        <div className="splash-court-net" />
        <div className="splash-court-service-l" />
        <div className="splash-court-service-r" />
      </div>

      {/* Particles */}
      {[...Array(12)].map((_, i) => (
        <div
          key={i}
          className="splash-particle"
          style={{
            '--angle': `${i * 30}deg`,
            '--dist': `${60 + (i % 3) * 30}px`,
            '--delay': `${0.4 + (i % 4) * 0.12}s`,
            '--size': `${3 + (i % 3) * 2}px`,
            '--color': i % 3 === 0 ? '#34d399' : i % 3 === 1 ? '#22d3ee' : '#a3e635',
          } as React.CSSProperties}
        />
      ))}

      {/* Center content */}
      <div className="splash-center">
        {/* Shuttlecock */}
        <div
          className="splash-shuttle-wrap"
          style={{ animationPlayState: phase === 'enter' ? 'running' : 'paused' }}
        >
          <span className="splash-shuttle">🏸</span>
          <div className="splash-shuttle-ring" />
        </div>

        {/* Title */}
        <div
          className="splash-title-wrap"
          style={{ opacity: phase === 'enter' ? 0 : 1 }}
        >
          <h1 className="splash-title">
            <span className="splash-title-badminton">Badminton</span>
            <span className="splash-title-boys">Boys</span>
          </h1>
          <p className="splash-subtitle">Langley Badminton Club</p>
        </div>

        {/* Loading bar */}
        <div className="splash-bar-track">
          <div
            className="splash-bar-fill"
            style={{
              width: phase === 'enter' ? '0%' : phase === 'hold' ? '70%' : '100%',
            }}
          />
        </div>
      </div>

      {/* Bottom tagline */}
      <div
        className="splash-tagline"
        style={{ opacity: phase === 'enter' ? 0 : 1 }}
      >
        Let's play!
      </div>
    </div>
  );
}
