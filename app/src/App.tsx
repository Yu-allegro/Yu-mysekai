import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { OnboardingModal } from './components/OnboardingModal';
import { MapView } from './views/MapView';
import { TalksView } from './views/TalksView';
import { FixturesView } from './views/FixturesView';
import { SyncView } from './views/SyncView';

function MainContent() {
  const { navTab, loading, loadError } = useApp();

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center text-sm text-[var(--md-on-surface-variant)]">
        正在加载烤森静态数据与本地缓存…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6">
        <div className="rounded-3xl p-6 max-w-md bg-[var(--md-danger-container)] text-[var(--md-danger)] text-sm font-semibold">
          数据加载失败：{loadError}
        </div>
      </div>
    );
  }

  switch (navTab) {
    case 'map':
      return <MapView />;
    case 'talks':
      return <TalksView />;
    case 'fixtures':
      return <FixturesView />;
    case 'sync':
      return <SyncView />;
  }
}

export function App() {
  return (
    <AppProvider>
      <AppShell>
        <MainContent />
      </AppShell>
      <OnboardingModal />
    </AppProvider>
  );
}

export default App;
