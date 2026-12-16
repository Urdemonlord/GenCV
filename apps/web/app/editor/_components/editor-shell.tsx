'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gauge,
  LayoutGrid,
  Pencil,
  X,
} from 'lucide-react';
import { Button, NavItem, Select, Skeleton, Tabs } from '@/components/ds';
import { cn } from '@/lib/cn';
import { analyzeCv } from '@/lib/cv/analysis/analyze';
import { useCvDocument } from '@/lib/cv/use-cv-document';
import { ExportMenu } from './export-menu';
import { SaveStatus } from './save-status';
import { PreviewPanel, type PreviewTab } from './preview-panel';
import { EDITOR_SECTIONS } from './sections';

export function EditorShell({
  id,
  jobNotice,
  syncConfigured,
}: {
  id: string;
  jobNotice?: { title: string; url: string };
  syncConfigured: boolean;
}) {
  const { cv, update, status, ready, savedAt, saveError } = useCvDocument(id);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form');
  const [now, setNow] = useState(() => Date.now());
  const [previewTab, setPreviewTab] = useState<PreviewTab>('preview');
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  // Analysis is cheap but runs on every keystroke; let typing win.
  const deferredCv = useDeferredValue(cv);
  const analysis = useMemo(() => analyzeCv(deferredCv), [deferredCv]);
  const jobMatchIndex = EDITOR_SECTIONS.findIndex((s) => s.id === 'job-match');

  const openAnalysis = () => {
    setPreviewTab('analysis');
    setMobileView('preview');
  };
  const openJobMatch = () => {
    goTo(jobMatchIndex);
    setMobileView('form');
  };
  const section = EDITOR_SECTIONS[sectionIndex];
  const Section = section.component;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const goTo = (index: number) => {
    setSectionIndex(index);
    document.getElementById('editor-form')?.scrollTo({ top: 0 });
  };

  if (status === 'missing') {
    return (
      <div className="grid h-dvh place-items-center px-4">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-bold">CV tidak ditemukan</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            CV ini mungkin sudah dihapus, atau disimpan di perangkat/browser
            lain. Data CV hanya tersimpan di perangkat tempat kamu membuatnya.
          </p>
          <Button asChild variant="primary" className="mt-6">
            <Link href="/dashboard">Ke daftar CV saya</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-x-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-primary/15 bg-brand-accent px-4 py-2.5">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-bold"
          aria-label="Ayo Kerja beranda"
        >
          {/* Logo yang sama dengan header situs (dipotong dari elemen-desain.png). */}
          <Image
            src="/ayo-kerja-logo.png"
            alt=""
            width={744}
            height={178}
            className="h-[26px] w-auto"
          />
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard">
            <LayoutGrid aria-hidden="true" />
            <span className="hidden md:inline">CV saya</span>
            <span className="sr-only md:hidden">CV saya</span>
          </Link>
        </Button>

        <div className="hidden min-w-0 items-center gap-2 border-l border-primary/20 pl-3 sm:flex">
          <label htmlFor="cv-title" className="sr-only">
            Nama dokumen
          </label>
          <input
            id="cv-title"
            value={cv.title}
            placeholder="CV Saya"
            onChange={(e) => update((p) => ({ ...p, title: e.target.value }))}
            className="w-48 min-w-0 truncate rounded-md bg-transparent px-1 py-0.5 text-sm font-bold text-foreground placeholder:text-foreground hover:bg-white/60"
          />
          <Pencil
            className="size-3.5 shrink-0 text-foreground-soft"
            aria-hidden="true"
          />
        </div>

        {/* Status simpan/sinkron selalu terlihat, termasuk di HP. */}
        <SaveStatus
          docId={id}
          ready={ready}
          savedAt={savedAt}
          saveError={saveError}
          now={now}
          syncConfigured={syncConfigured}
        />

        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Tabs
            className="lg:hidden"
            label="Tampilan"
            value={mobileView}
            onChange={setMobileView}
            tabs={[
              { value: 'form', label: 'Form' },
              { value: 'preview', label: 'Pratinjau' },
            ]}
          />
          {ready && (
            <Button
              variant="outline"
              size="sm"
              onClick={openAnalysis}
              aria-label={`Analisis ATS, skor ${analysis.overall} dari 100`}
            >
              <Gauge aria-hidden="true" />
              <span className="hidden sm:inline">Analisis ATS</span>
              <span className="rounded bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                {analysis.overall}
              </span>
            </Button>
          )}
          <ExportMenu
            cv={cv}
            update={update}
            docId={id}
            onOpenJobMatch={openJobMatch}
          />
        </div>
      </header>

      {jobNotice && ready && !cv.jobDescription.trim() && !noticeDismissed && (
        <div
          className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-3"
          role="status"
        >
          <p className="min-w-0 flex-1 text-sm text-foreground">
            CV ini dibuat dari lowongan <strong>{jobNotice.title}</strong>.
            Deskripsi lowongan tidak dibawa feed, jadi Job Match belum bisa
            menghitung skor — buka lowongan aslinya, salin deskripsinya, lalu
            tempel di Job Match. Ayo Kerja tidak mengarang deskripsi.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={openJobMatch}>
              Buka Job Match
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={jobNotice.url} target="_blank" rel="noreferrer">
                Lihat lowongan
              </a>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setNoticeDismissed(true)}
              aria-label="Tutup pemberitahuan"
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Bagian CV"
          className="hidden w-60 shrink-0 overflow-y-auto border-r border-border p-3 lg:block"
        >
          {(['cv', 'tools'] as const).map((group) => (
            <div key={group} className="mb-4">
              <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group === 'cv' ? 'Editor CV' : 'Alat'}
              </p>
              <ul className="space-y-0.5">
                {EDITOR_SECTIONS.map((item, index) => {
                  if (item.group !== group) return null;
                  const complete = ready && item.isComplete(cv);
                  return (
                    <li key={item.id}>
                      <NavItem
                        icon={<item.icon />}
                        active={index === sectionIndex}
                        onClick={() => goTo(index)}
                        trailing={
                          complete ? (
                            <Check
                              className="size-4 text-success"
                              aria-label="lengkap"
                            />
                          ) : item.optional ? (
                            <span className="text-[10px] text-muted-foreground">
                              opsional
                            </span>
                          ) : null
                        }
                      >
                        {item.label}
                      </NavItem>
                    </li>
                  );
                })}
                {group === 'tools' && (
                  <li>
                    <NavItem
                      icon={<Gauge />}
                      onClick={openAnalysis}
                      trailing={
                        <span className="text-xs font-semibold text-foreground">
                          {analysis.overall}
                        </span>
                      }
                    >
                      Analisis ATS
                    </NavItem>
                  </li>
                )}
              </ul>
            </div>
          ))}
        </nav>

        <main
          id="editor-form"
          className={cn(
            'min-w-0 flex-1 overflow-y-auto',
            mobileView === 'preview' && 'hidden lg:block',
          )}
        >
          <div className="mx-auto max-w-2xl p-4 sm:p-6">
            <div className="mb-5 lg:hidden">
              <label htmlFor="section-picker" className="sr-only">
                Pilih bagian
              </label>
              <Select
                id="section-picker"
                value={sectionIndex}
                onChange={(e) => goTo(Number(e.target.value))}
              >
                {EDITOR_SECTIONS.map((item, index) => (
                  <option key={item.id} value={index}>
                    {index + 1}. {item.label}
                  </option>
                ))}
              </Select>
            </div>

            {ready ? (
              <Section
                cv={cv}
                update={update}
                onGoToSection={(sectionId) => {
                  const index = EDITOR_SECTIONS.findIndex(
                    (s) => s.id === sectionId,
                  );
                  if (index >= 0) goTo(index);
                }}
              />
            ) : (
              <div className="space-y-4" role="status">
                <span className="sr-only">Memuat CV…</span>
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-40" />
                <Skeleton className="h-40" />
              </div>
            )}

            <div className="mt-8 flex justify-between gap-3 border-t border-border pt-5">
              <Button
                variant="outline"
                disabled={sectionIndex === 0}
                onClick={() => goTo(sectionIndex - 1)}
              >
                <ArrowLeft aria-hidden="true" />
                Sebelumnya
              </Button>
              {sectionIndex < EDITOR_SECTIONS.length - 1 ? (
                <Button
                  variant="primary"
                  onClick={() => goTo(sectionIndex + 1)}
                >
                  Selanjutnya
                  <ArrowRight aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  variant="primary"
                  className="lg:hidden"
                  onClick={() => setMobileView('preview')}
                >
                  Lihat pratinjau
                </Button>
              )}
            </div>
          </div>
        </main>

        <aside
          aria-label="Pratinjau CV"
          className={cn(
            'w-full shrink-0 border-l border-border bg-surface/40 lg:block lg:w-[440px] xl:w-[520px]',
            mobileView === 'form' && 'hidden',
          )}
        >
          {ready && (
            <PreviewPanel
              cv={cv}
              update={update}
              analysis={analysis}
              tab={previewTab}
              onTabChange={setPreviewTab}
              onOpenJobMatch={openJobMatch}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
