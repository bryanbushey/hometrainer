import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './shell/AppShell';
import { SetupGate } from './shell/SetupGate';
import TodayPage from './pages/Today';

// Other pages load on first visit to keep the first paint small.
const TrainingPage = lazy(() => import('./pages/Training'));
const FitnessPage = lazy(() => import('./pages/Fitness'));
const PlanPage = lazy(() => import('./pages/Plan'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const SetupPage = lazy(() => import('./pages/Setup'));

/**
 * Every page lives in its own folder under src/pages and default-exports one
 * component. Owners (docs/PLAN.md section 3) edit only inside their folder.
 */
export default function App() {
  return (
    <Suspense fallback={null}>
    <Routes>
      {/* First-run wizard: full screen, no rail. */}
      <Route path="/setup" element={<SetupPage />} />
      <Route
        element={
          <SetupGate>
            <AppShell />
          </SetupGate>
        }
      >
        <Route index element={<Navigate to="/today" replace />} />
        <Route path="/today" element={<TodayPage />} />
        <Route path="/training/*" element={<TrainingPage />} />
        <Route path="/fitness/*" element={<FitnessPage />} />
        <Route path="/plan/*" element={<PlanPage />} />
        <Route path="/settings/*" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
