# APP-MAP — Ayo Kerja / GenCV

Dibuat: 19 Desember 2026
Checkout: `~/workspace/gencv-sandbox`
Catatan jujur: checkout ini adalah GenCV pembuat CV (commit git terakhir Oktober 2026, file tersentuh Desember). Feed lowongan Ayo Kerja tidak ada sebagai layar di checkout ini; jangan petakan dari ingatan. Header/nav landing: `apps/web/app/components/landing/site-header.tsx`.

| Layar/Route | Seksi/tombol utama | File pemilik |
|---|---|---|
| `/` Beranda | Hero, Features, TemplatesShowcase, HowItWorks, FAQ, FinalCta, Mulai gratis | `apps/web/app/page.tsx` |
| `/templates` Template | Template CV ramah ATS, galeri template | `apps/web/app/templates/page.tsx` |
| `/artikel` Artikel | Artikel & panduan CV | `apps/web/app/artikel/page.tsx` |
| `/artikel/[slug]` | Isi artikel, Artikel lain, Susun CV-nya sekarang | `apps/web/app/artikel/[slug]/page.tsx` |
| `/dashboard` CV saya | Daftar CV, panel sinkron | `apps/web/app/dashboard/page.tsx` |
| `/editor` Editor CV | Form seksi CV, pratinjau PDF, analisis, AI assistant, export | `apps/web/app/editor/page.tsx` |
| `/masuk` Masuk | Form masuk/daftar | `apps/web/app/masuk/page.tsx` |
| `/builder` | Redirect ke `/editor` (legacy) | `apps/web/app/builder/page.tsx` |
| `/result` | Redirect ke `/editor` (legacy) | `apps/web/app/result/page.tsx` |
| `/privasi` | Kebijakan privasi | `apps/web/app/privasi/page.tsx` |
| `/syarat` | Syarat dan ketentuan | `apps/web/app/syarat/page.tsx` |
| Route tak dikenal | Halaman 404 | `apps/web/app/not-found.tsx` |

Seksi editor: `apps/web/app/editor/_components/editor-shell.tsx`, panel analisis `apps/web/app/editor/_components/analysis-panel.tsx`, pratinjau `apps/web/app/editor/_components/preview-panel.tsx`, menu export `apps/web/app/editor/_components/export-menu.tsx`. Seksi form di `apps/web/app/editor/_components/sections/personal.tsx`, `apps/web/app/editor/_components/sections/summary.tsx`, `apps/web/app/editor/_components/sections/experience.tsx`, `apps/web/app/editor/_components/sections/education.tsx`, `apps/web/app/editor/_components/sections/skills.tsx`, `apps/web/app/editor/_components/sections/projects.tsx`, `apps/web/app/editor/_components/sections/extras.tsx`, `apps/web/app/editor/_components/sections/setup.tsx`, `apps/web/app/editor/_components/sections/job-match.tsx`, `apps/web/app/editor/_components/sections/ai-assistant.tsx`. Landing: `apps/web/app/components/landing/hero.tsx`, `apps/web/app/components/landing/features.tsx`, `apps/web/app/components/landing/sections.tsx`.

## Backend/API

| Route API | File pemilik |
|---|---|
| `POST /api/ai` | `apps/web/app/api/ai/route.ts` |
| `GET/POST /api/sync` | `apps/web/app/api/sync/route.ts` |
| `/api/auth/[...all]` (Better Auth) | `apps/web/app/api/auth/[...all]/route.ts` |
| `GET /feed.xml` | `apps/web/app/feed.xml/route.ts` |

Aturan: agent yang mengubah UI wajib memperbarui peta ini di perubahan yang sama.
