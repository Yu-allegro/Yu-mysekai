import { lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { MapView } from './views/MapView';

const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);
const TalksView = lazy(() =>
  import('./views/TalksView').then((m) => ({ default: m.TalksView })),
);
const FixturesView = lazy(() =>
  import('./views/FixturesView').then((m) => ({ default: m.FixturesView })),
);
const SyncView = lazy(() =>
  import('./views/SyncView').then((m) => ({ default: m.SyncView })),
);

function ViewFallback() {
  return (
    <div className="h-full w-full flex items-center justify-center px-6">
      <div className="lg-card rounded-3xl px-6 py-4 text-sm font-medium text-[var(--lg-titanium)]">
        正在切换视图…
      </div>
    </div>
  );
}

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
      return (
        <Suspense fallback={<ViewFallback />}>
          <div key="talks" className="h-full w-full lg-view-enter"><TalksView /></div>
        </Suspense>
      );
    case 'fixtures':
      return (
        <Suspense fallback={<ViewFallback />}>
          <div key="fixtures" className="h-full w-full lg-view-enter"><FixturesView /></div>
        </Suspense>
      );
    case 'sync':
      return (
        <Suspense fallback={<ViewFallback />}>
          <div key="sync" className="h-full w-full lg-view-enter"><SyncView /></div>
        </Suspense>
      );
  }
}

function LazyOnboarding() {
  const { onboardingOpen } = useApp();
  if (!onboardingOpen) return null;
  return (
    <Suspense fallback={null}>
      <OnboardingModal />
    </Suspense>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell>
        <MainContent />
      </AppShell>
      <LazyOnboarding />
    </AppProvider>
  );
}

export default App;
