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
      <div className="h-full w-full flex items-center justify-center px-6">
        <div className="lg-card rounded-3xl px-6 py-4 text-sm font-medium text-[var(--lg-titanium)]">
          正在加载地图资料与上次同步数据…
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6">
        <div className="lg-card rounded-3xl p-6 max-w-md bg-[var(--lg-ember-wash)] text-[var(--lg-ember)] text-sm font-semibold">
          数据加载失败：{loadError}
        </div>
      </div>
    );
  }

  switch (navTab) {
    case 'map':
      return <div key="map" className="h-full w-full lg-view-enter"><MapView /></div>;
    case 'talks':
      return <div key="talks" className="h-full w-full lg-view-enter"><TalksView /></div>;
    case 'fixtures':
      return <div key="fixtures" className="h-full w-full lg-view-enter"><FixturesView /></div>;
    case 'sync':
      return <div key="sync" className="h-full w-full lg-view-enter"><SyncView /></div>;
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
