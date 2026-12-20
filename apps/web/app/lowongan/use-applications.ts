'use client';

import { useEffect, useState } from 'react';
import {
  APPLICATIONS_KEY,
  parseApplications,
  serializeApplications,
  type ApplicationStatus,
} from './applications';

/**
 * Lacak lamaran di perangkat ini, sama seperti Tersimpan dan CV.
 * Tidak butuh login. Keluar akun tidak menghapusnya.
 */
export function useApplications(): {
  applications: Map<string, ApplicationStatus>;
  setStatus: (jobUrl: string, status: ApplicationStatus | '') => void;
} {
  const [applications, setApplications] = useState<
    Map<string, ApplicationStatus>
  >(new Map());

  useEffect(() => {
    try {
      setApplications(
        parseApplications(localStorage.getItem(APPLICATIONS_KEY)),
      );
    } catch {
      setApplications(new Map());
    }
  }, []);

  const setStatus = (jobUrl: string, status: ApplicationStatus | '') => {
    setApplications((prev) => {
      const next = new Map(prev);
      if (status === '') next.delete(jobUrl);
      else next.set(jobUrl, status);
      try {
        localStorage.setItem(APPLICATIONS_KEY, serializeApplications(next));
      } catch {
        // Penyimpanan penuh: status tetap berubah di sesi ini.
      }
      return next;
    });
  };

  return { applications, setStatus };
}
