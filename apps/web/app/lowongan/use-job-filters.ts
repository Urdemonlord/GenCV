'use client';

import { useEffect, useState } from 'react';
import {
  PAGE_SIZE,
  type JobFilters,
  type JobListVariant,
  type Sort,
  type Tab,
  type View,
} from './job-list-types';

/** Semua state filter/tab/sort/view + limit. Satu tempat, satu level. */
export function useJobFilters(variant: JobListVariant): JobFilters {
  const initialTab: Tab = variant === 'remote' ? 'remote' : 'all';
  const [query, setQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [experienceFilter, setExperienceFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [salaryFilter, setSalaryFilter] = useState('');
  const [requirementFilter, setRequirementFilter] = useState('');
  const [remoteScopeFilter, setRemoteScopeFilter] = useState('');
  const [tab, setTab] = useState<Tab>(initialTab);
  const [sort, setSort] = useState<Sort>('relevant');
  const [view, setView] = useState<View>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  useEffect(() => {
    // Search box hero Beranda mengarahkan ke sini dengan ?q=: isi pencarian
    // dari URL sekali saat mount (window.location, bukan useSearchParams,
    // supaya tidak butuh Suspense boundary saat prerender).
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) setQuery(q);
  }, []);

  // Ganti filter/tab/sort/view kembali menampilkan halaman pertama.
  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [
    query,
    locationFilter,
    typeFilter,
    experienceFilter,
    sourceFilter,
    salaryFilter,
    requirementFilter,
    remoteScopeFilter,
    tab,
    sort,
    view,
  ]);

  const resetFilters = () => {
    setQuery('');
    setLocationFilter('');
    setTypeFilter('');
    setExperienceFilter('');
    setSourceFilter('');
    setSalaryFilter('');
    setRequirementFilter('');
    setRemoteScopeFilter('');
    setTab(initialTab);
    setSort('relevant');
    setView('all');
    setLimit(PAGE_SIZE);
  };

  const filtersActive =
    query !== '' ||
    locationFilter !== '' ||
    typeFilter !== '' ||
    experienceFilter !== '' ||
    sourceFilter !== '' ||
    salaryFilter !== '' ||
    requirementFilter !== '' ||
    remoteScopeFilter !== '' ||
    tab !== initialTab ||
    sort !== 'relevant';

  return {
    query,
    setQuery,
    locationFilter,
    setLocationFilter,
    typeFilter,
    setTypeFilter,
    experienceFilter,
    setExperienceFilter,
    sourceFilter,
    setSourceFilter,
    salaryFilter,
    setSalaryFilter,
    requirementFilter,
    setRequirementFilter,
    remoteScopeFilter,
    setRemoteScopeFilter,
    tab,
    setTab,
    sort,
    setSort,
    view,
    setView,
    limit,
    setLimit,
    initialTab,
    resetFilters,
    filtersActive,
  };
}
