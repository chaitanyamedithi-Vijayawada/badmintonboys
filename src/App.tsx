import { useState, useCallback, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import BottomNav from './components/BottomNav';
import Toast from './components/Toast';
import NamePicker from './components/NamePicker';
import ContentSkeleton from './components/ContentSkeleton';
import PullToRefresh from './components/PullToRefresh';
import SplashScreen from './components/SplashScreen';
import HomeTab from './tabs/HomeTab';
import PlayersTab from './tabs/PlayersTab';
import FeesTab from './tabs/FeesTab';
import AdminTab from './tabs/AdminTab';
import HistoryTab from './tabs/HistoryTab';
import MatchTab from './tabs/MatchTab';
import { getSavedTheme, applyTheme } from './lib/constants';

function TabContent() {
  const { activeTab, dataReady } = useApp();

  if (!dataReady) return <ContentSkeleton />;

  return (
    <>
      {activeTab === 'sessions' && <HomeTab />}
      {activeTab === 'players' && <PlayersTab />}
      {activeTab === 'fees' && <FeesTab />}
      {activeTab === 'history' && <HistoryTab />}
      {activeTab === 'admin' && <AdminTab />}
      {activeTab === 'match' && <MatchTab />}
    </>
  );
}

function AppInner() {
  const { activeTab, showNamePicker, refreshTab, fontSize } = useApp();
  const [splashDone, setSplashDone] = useState(false);
  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontSize}%`;
  }, [fontSize]);

  useEffect(() => {
    const savedTheme = getSavedTheme();
    applyTheme(savedTheme);
  }, []);

  return (
    <>
      {!splashDone && <SplashScreen onDone={handleSplashDone} />}
      
      {/* 1. This acts as your locked mobile background layer */}
      <div 
        className="fixed top-0 left-0 w-full h-[100dvh] -z-10 transition-all duration-500"
        style={{ background: 'var(--bg-gradient)' }}
      />

      {/* 2. Your main app wrapper */}
      <div className="min-h-screen w-full flex justify-center items-center transition-all duration-500">
        <div
          /* 👇 Changed bg-slate-950/20 to bg-slate-950/80 for a much darker glass effect */
          className="app-shell text-slate-100 flex flex-col h-screen w-full max-w-[480px] mx-auto relative overflow-hidden bg-slate-100/5 backdrop-blur-md transition-all duration-300"
          style={{
            overflowX: 'hidden',
            touchAction: 'pan-y',
            borderColor: 'var(--card-border)'
          }}
        >
          <Header showAdmins={activeTab === 'sessions' || activeTab === 'match'} />
          <PullToRefresh onRefresh={refreshTab}>
            <TabContent />
            <div className="h-2" />
          </PullToRefresh>
          <BottomNav />
          <Toast />
          {showNamePicker && <NamePicker />}
        </div>
      </div>
    </>
  );
}

export default function App() {
  return <AppProvider><AppInner /></AppProvider>;
}