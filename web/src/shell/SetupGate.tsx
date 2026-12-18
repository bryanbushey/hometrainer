import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSetupStatus } from '@/lib/hooks';

/**
 * Sends the user to /setup until Strava credentials are saved and the account
 * is connected. If the status call itself fails we let the page render, so a
 * broken setup route never locks people out of their data.
 */
export function SetupGate({ children }: { children: ReactNode }) {
  const status = useSetupStatus();
  const location = useLocation();
  if (status.isPending) return null;
  if (status.data && (!status.data.hasCredentials || !status.data.connected)) {
    return <Navigate to="/setup" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}
