# APP-MAP: Ayo Kerja

Diperbarui: 28 Desember 2026, filter jangkauan remote di /lowongan (dari mana saja lawan satu negara, klasifikasi di `apps/web/app/lowongan/job-filters.ts`). Sebelumnya 28 Desember 2026, halaman error sendiri (`apps/web/app/error.tsx`, `apps/web/app/global-error.tsx`) dan guard chunk basi sesudah deploy (`apps/web/app/components/chunk-guard.tsx`). Sebelumnya 28 Desember 2026, form langganan label terlihat, hierarki email, focus ring, error jaringan jujur. Sebelumnya 23 Desember 2026, kepercayaan dan angka feed live, gaji menonjol, filter Tanpa pengalaman dan Tanpa ijazah, alert harian atau mingguan dengan kata kunci dan kota.
Tujuan: agent langsung membuka file pemilik layar, tanpa menebak dari nama folder.
Aturan: agent yang mengubah, menambah, atau menghapus layar UI wajib memperbarui peta ini pada commit yang sama, supaya peta tidak basi.

## Layar

| Layar/Route                   | Isi utama                                                                           | File pemilik                                  |
| ----------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------- |
| `/` Beranda                   | Hero, fitur, template, cara kerja, FAQ, Mulai gratis                                | `apps/web/app/page.tsx`                       |
| `/lowongan` Jelajahi Lowongan | Feed, kepercayaan angka live, filter syarat, kartu gaji, form kabar harian/mingguan | `apps/web/app/lowongan/page.tsx`              |
| `/lowongan/remote`            | Lowongan remote saja                                                                | `apps/web/app/lowongan/remote/page.tsx`       |
| `/lowongan/[id]`              | Detail satu lowongan, bisa dibagikan, kecocokan CV terbaru                          | `apps/web/app/lowongan/[id]/page.tsx`         |
| `/kabar`                      | Sepuluh terbaru, saringan `?kata=` dan `?kota=`, tujuan email mingguan/harian       | `apps/web/app/kabar/page.tsx`                 |
| `/editor` Editor CV           | Form seksi CV, pratinjau, analisis, skor kecocokan, export                          | `apps/web/app/editor/page.tsx`                |
| `/dashboard` CV saya          | Daftar CV, panel sinkron                                                            | `apps/web/app/dashboard/page.tsx`             |
| `/profil` Profil              | Akun, sesi, keluar                                                                  | `apps/web/app/profil/page.tsx`                |
| `/lamaran` Lamaran saya       | Antrean kandidat scan dan tracking, khusus akun pemilik, noindex                    | `apps/web/app/lamaran/page.tsx`               |
| `/masuk` Masuk dan daftar     | Form masuk, mode daftar lewat `?mode=daftar`, tidak ada route daftar terpisah       | `apps/web/app/masuk/page.tsx`                 |
| `/lupa-password`              | Minta tautan atur ulang password                                                    | `apps/web/app/lupa-password/page.tsx`         |
| `/atur-ulang-password`        | Atur password baru dari tautan email                                                | `apps/web/app/atur-ulang-password/page.tsx`   |
| `/berhenti-berlangganan`      | Konfirmasi berhenti kabar lowongan dari tautan email                                | `apps/web/app/berhenti-berlangganan/page.tsx` |
| `/career-intelligence`        | Halaman intelijen karier, noindex                                                   | `apps/web/app/career-intelligence/page.tsx`   |
| `/templates` Template         | Galeri template CV                                                                  | `apps/web/app/templates/page.tsx`             |
| `/artikel` Artikel            | Daftar artikel dan panduan                                                          | `apps/web/app/artikel/page.tsx`               |
| `/artikel/[slug]`             | Isi artikel                                                                         | `apps/web/app/artikel/[slug]/page.tsx`        |
| `/kredit` Kredit              | Beli kredit AI                                                                      | `apps/web/app/kredit/page.tsx`                |
| `/privasi`                    | Kebijakan privasi                                                                   | `apps/web/app/privasi/page.tsx`               |
| `/syarat`                     | Syarat dan ketentuan                                                                | `apps/web/app/syarat/page.tsx`                |
| `/builder`                    | Redirect legacy ke `/editor`                                                        | `apps/web/app/builder/page.tsx`               |
| `/result`                     | Redirect legacy ke `/editor`                                                        | `apps/web/app/result/page.tsx`                |
| Route tak dikenal             | Halaman 404                                                                         | `apps/web/app/not-found.tsx`                  |

## Komponen pemilik per area

- Kerangka global, header, footer, beacon kunjungan: `apps/web/app/layout.tsx`, `apps/web/app/components/landing/site-header.tsx`, `apps/web/app/components/view-beacon.tsx`.
- Beranda: `apps/web/app/components/landing/hero.tsx`, `apps/web/app/components/landing/features.tsx`, `apps/web/app/components/landing/sections.tsx`, `apps/web/app/components/landing/page-hero.tsx`.
- Lowongan: daftar `apps/web/app/lowongan/job-list.tsx`, kartu `apps/web/app/lowongan/job-card.tsx`, filter `apps/web/app/lowongan/job-filters.ts`, ambil feed `apps/web/app/lowongan/use-job-feed.ts`, skor `apps/web/app/lowongan/use-job-scores.ts`, simpan `apps/web/app/lowongan/use-saved-jobs.ts`, seksi kepercayaan `apps/web/app/lowongan/job-trust.tsx`, form langganan `apps/web/app/lowongan/subscribe-form.tsx`, data awal server `apps/web/app/lowongan/initial-feed.ts`, status lamaran `apps/web/app/lowongan/applications.ts`, `apps/web/app/lowongan/use-applications.ts`, sinkron akun `apps/web/app/lowongan/job-sync.ts`, kecocokan detail `apps/web/app/lowongan/[id]/detail-match.tsx`.
- Editor: shell `apps/web/app/editor/_components/editor-shell.tsx`, panel analisis `apps/web/app/editor/_components/analysis-panel.tsx`, pratinjau `apps/web/app/editor/_components/preview-panel.tsx`, menu export `apps/web/app/editor/_components/export-menu.tsx`, status simpan `apps/web/app/editor/_components/save-status.tsx`.
- Dashboard: daftar CV `apps/web/app/dashboard/cv-list.tsx`, panel sinkron `apps/web/app/dashboard/sync-panel.tsx`.
- Profil: `apps/web/app/profil/profil-akun.tsx`. Masuk: `apps/web/app/masuk/auth-form.tsx`. Lupa password: `apps/web/app/lupa-password/lupa-password-form.tsx`. Atur ulang: `apps/web/app/atur-ulang-password/atur-ulang-password-form.tsx`.

## API

| Route API                                                                                     | Fungsi                                                                        | File pemilik                                             |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------- |
| `/api/auth/[...all]`                                                                          | Better Auth: masuk, daftar, reset password                                    | `apps/web/app/api/auth/[...all]/route.ts`                |
| `GET/POST /api/sync`                                                                          | Sinkronisasi CV akun                                                          | `apps/web/app/api/sync/route.ts`                         |
| `POST /api/applications`                                                                      | Sinkron status lamaran dan bookmark akun                                      | `apps/web/app/api/applications/route.ts`                 |
| `POST /api/subscribe`                                                                         | Langganan kabar lowongan, double opt-in                                       | `apps/web/app/api/subscribe/route.ts`                    |
| `GET/POST /api/subscribe/confirm`                                                             | Konfirmasi langganan dari email                                               | `apps/web/app/api/subscribe/confirm/route.ts`            |
| `POST /api/subscribe/unsubscribe`                                                             | Berhenti berlangganan                                                         | `apps/web/app/api/subscribe/unsubscribe/route.ts`        |
| `POST /api/subscribe/digest`                                                                  | Digest mingguan default, harian lewat body frequency daily, Bearer, idempoten | `apps/web/app/api/subscribe/digest/route.ts`             |
| `POST /api/stats/view`                                                                        | Beacon kunjungan, tanpa IP tersimpan                                          | `apps/web/app/api/stats/view/route.ts`                   |
| `GET /api/stats`                                                                              | Angka pemakaian, Bearer token stats                                           | `apps/web/app/api/stats/route.ts`                        |
| `POST /api/ai`                                                                                | Asisten AI editor                                                             | `apps/web/app/api/ai/route.ts`                           |
| `/api/credits`, `/api/credits/checkout`, `/api/credits/payments/[id]`, `/api/credits/webhook` | Kredit AI dan pembayaran                                                      | `apps/web/app/api/credits/route.ts` dan folder yang sama |
| `GET /feed.xml`                                                                               | RSS artikel                                                                   | `apps/web/app/feed.xml/route.ts`                         |
| `POST /api/mcp`                                                                               | MCP read-only publik: search_jobs, get_job, job_stats, match_cv               | `apps/web/app/api/mcp/route.ts`                          |
| `GET/POST/PATCH /api/lamaran`                                                                 | Antrean dan tracking pemilik, sesi pemilik atau Bearer LAMARAN_TOKEN          | `apps/web/app/api/lamaran/route.ts`                      |

## Logika pemilik

- Langganan, frekuensi mingguan atau harian, kata kunci dan kota alert, dan digest idempoten per periode: `apps/web/lib/subscribe.ts`, migrasi `apps/web/lib/sync/migrations/0008_subscriber_frequency_city.sql` (baris lama default mingguan). Status lamaran sinkron: `apps/web/lib/job-tracking.ts`, server `apps/web/lib/job-tracking-server.ts`.
- Angka pemakaian: `apps/web/lib/stats.ts`. Antrean lamaran pemilik: `apps/web/lib/lamaran.ts`, UI `apps/web/app/lamaran/lamaran-client.tsx`, migrasi `apps/web/lib/sync/migrations/0009_lamaran_queue.sql`.
- Auth, email IRIS, skema database: `apps/web/lib/sync/auth.ts`, `apps/web/lib/sync/email.ts`, `apps/web/lib/sync/schema.ts`.
- CV dan skor kecocokan: folder `apps/web/lib/cv/`.
- SEO dan domain dari env: `apps/web/lib/seo.ts`.
