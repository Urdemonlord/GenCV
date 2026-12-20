'use client';

import { useEffect, useState } from 'react';
import type { ApplicationStatus } from './applications';
import {
  loadTracking,
  syncTracking,
  TRACKING_EVENT,
  updateTracking,
} from './job-sync';

/**
 * Lacak lamaran di perangkat ini, sinkron ke akun bila sudah masuk.
 * Keluar akun tidak menghapus data lokal.
 */
export function useApplications(): {
  applications: Map<string, ApplicationStatus>;
  setStatus: (jobUrl: string, status: ApplicationStatus | '') => void;
} {
  const [applications, setApplications] = useState<
    Map<string, ApplicationStatus>
  >(new Map());

  useEffect(() => {
    const refresh = () => {
      const map = new Map<string, ApplicationStatus>();
      for (const entry of loadTracking()) {
        if (entry.status) map.set(entry.jobUrl, entry.status);
      }
      setApplications(map);
    };
    refresh();
    void syncTracking();
    window.addEventListener(TRACKING_EVENT, refresh);
    return () => window.removeEventListener(TRACKING_EVENT, refresh);
  }, []);

  const setStatus = (jobUrl: string, status: ApplicationStatus | '') => {
    updateTracking(jobUrl, { status: status === '' ? null : status });
  };

  return { applications, setStatus };
}
