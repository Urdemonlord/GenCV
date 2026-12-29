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
  const [locationFilter, setLocationFilterState] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [experienceFilter, setExperienceFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [salaryFilter, setSalaryFilter] = useState('');
  const [requirementFilter, setRequirementFilter] = useState('');
  const [remoteScopeFilter, setRemoteScopeFilterState] = useState('');
  const [tab, setTabState] = useState<Tab>(initialTab);
  const [sort, setSort] = useState<Sort>('relevant');
  const [view, setView] = useState<View>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Kombinasi mustahil tidak boleh diam-diam kosong: Onsite bertabrakan
  // dengan jangkauan remote dan tab Remote, jangkauan remote hanya masuk
  // akal untuk Cara Kerja Remote. Pilihan terakhir yang menang, filter
  // yang bertabrakan disesuaikan otomatis dan terlihat di tombolnya.
  const setLocationFilter = (value: string) => {
    setLocationFilterState(value);
    if (value === 'onsite') {
      setRemoteScopeFilterState('');
      if (tab === 'remote') setTabState('all');
    }
  };
  const setRemoteScopeFilter = (value: string) => {
    setRemoteScopeFilterState(value);
    if (value) setLocationFilterState('remote');
  };
  const setTab = (value: Tab) => {
    setTabState(value);
    if (value === 'remote' && locationFilter === 'onsite') {
      setLocationFilterState('remote');
    }
  };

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
    setLocationFilterState('');
    setTypeFilter('');
    setExperienceFilter('');
    setSourceFilter('');
    setSalaryFilter('');
    setRequirementFilter('');
    setRemoteScopeFilterState('');
    setTabState(initialTab);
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
