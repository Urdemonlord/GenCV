import { normalizeCV } from './normalize';
import { emptyCV, newId, type CV } from './model';
import { toTemplateId, type TemplateId } from './templates';

/**
 * Several CVs per device (typically one per job application), kept in localStorage:
 * an index of summaries plus one entry per document.
 */

export interface CvSummary {
  id: string;
  title: string;
  name: string;
  headline: string;
  template: TemplateId;
  hasJobDescription: boolean;
  updatedAt: number;
}

const INDEX_KEY = 'gencv:documents';
const docKey = (id: string) => `gencv:doc:${id}`;
const LEGACY_DATA_KEY = 'cv-data';
const LEGACY_SAVED_AT_KEY = 'cv-data-saved-at';

function summarize(id: string, cv: CV, updatedAt: number): CvSummary {
  return {
    id,
    title: cv.title.trim(),
    name: cv.personalInfo.fullName.trim(),
    headline: cv.personalInfo.headline.trim(),
    template: cv.settings.template,
    hasJobDescription: cv.jobDescription.trim() !== '',
    updatedAt,
  };
}

/**
 * Satu entri indeks yang sah, atau null. Indeks adalah data tersimpan lama:
 * bentuknya bisa dari versi lama, tulisan yang terputus, atau suntingan
 * tangan. Entri yang tidak sah dibuang, bukan dibiarkan meledak di sort
 * listDocuments dan menjatuhkan halaman yang membacanya (/lowongan,
 * /dashboard) jadi "Application error".
 */
function parseSummary(entry: unknown): CvSummary | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const e = entry as Record<string, unknown>;
  if (typeof e.id !== 'string' || e.id === '') return null;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    id: e.id,
    title: text(e.title),
    name: text(e.name),
    headline: text(e.headline),
    template: toTemplateId(e.template),
    hasJobDescription: e.hasJobDescription === true,
    updatedAt:
      typeof e.updatedAt === 'number' && Number.isFinite(e.updatedAt)
        ? e.updatedAt
        : 0,
  };
}

function readIndex(storage: Storage): CvSummary[] | null {
  const raw = storage.getItem(INDEX_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(parseSummary).filter((s): s is CvSummary => s !== null);
  } catch {
    return [];
  }
}

function writeIndex(storage: Storage, index: CvSummary[]) {
  storage.setItem(INDEX_KEY, JSON.stringify(index));
}

/** Moves the single pre-dashboard draft into the document store, once. */
function migrateLegacy(storage: Storage): CvSummary[] {
  const index: CvSummary[] = [];
  const legacy = storage.getItem(LEGACY_DATA_KEY);
  if (legacy) {
    try {
      const cv = normalizeCV(JSON.parse(legacy));
      const id = newId('cv');
      const updatedAt =
        Number(storage.getItem(LEGACY_SAVED_AT_KEY)) || Date.now();
      storage.setItem(docKey(id), JSON.stringify(cv));
      index.push(summarize(id, cv, updatedAt));
    } catch {
      // Unreadable legacy draft: leave it in place rather than lose it.
      return index;
    }
  }
  writeIndex(storage, index);
  // Only drop the old keys once the copy and the index are written.
  storage.removeItem(LEGACY_DATA_KEY);
  storage.removeItem(LEGACY_SAVED_AT_KEY);
  return index;
}

export function listDocuments(storage: Storage = localStorage): CvSummary[] {
  const index = readIndex(storage) ?? migrateLegacy(storage);
  return [...index].sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * localStorage has no transactions: each setItem is synchronous and atomic for
 * one key only (WHATWG HTML Standard, Web Storage API), and a write over quota
 * throws QuotaExceededError. A document plus its index entry can therefore never
 * be one atomic write the way the server's conditional UPDATE inside a
 * transaction is (apps/web/lib/billing/server.ts). What this module does instead
 * is a single apply path with a snapshot: the previous bytes of both keys are
 * read first, and if any step throws, both keys are restored to those bytes and
 * the error is rethrown, so a failed save or delete leaves the previous state
 * intact. That covers every failure the code can observe (a throwing setItem).
 * It does NOT cover a tab or browser crash between the two synchronous writes:
 * then the document may be written while the index is not (an orphan, invisible
 * until a later write), or removed while the index still lists it. The second
 * case is already reconciled one layer up, not here: readLocalRecords in
 * lib/sync/local.ts treats a summary whose body is missing as not-live and
 * keeps its tombstone, so an interrupted delete cannot resurrect the document
 * from the server. Filtering bodyless summaries out of listDocuments itself
 * would break that contract (lib/sync/local.test.ts, "keeps the tombstone when
 * a summary has no body to read"). A crash-proof store would need IndexedDB
 * transactions, not localStorage.
 */
interface DocumentSnapshot {
  docRaw: string | null;
  indexRaw: string | null;
}

function snapshotDocument(storage: Storage, id: string): DocumentSnapshot {
  return {
    docRaw: storage.getItem(docKey(id)),
    indexRaw: storage.getItem(INDEX_KEY),
  };
}

function restoreDocument(
  storage: Storage,
  id: string,
  snapshot: DocumentSnapshot,
) {
  // Best effort: restoring can itself throw (the quota is still full), but the
  // original error is the one the caller must see, so a failed restore never
  // masks it.
  try {
    if (snapshot.docRaw === null) storage.removeItem(docKey(id));
    else storage.setItem(docKey(id), snapshot.docRaw);
  } catch {
    // Keep the original error.
  }
  try {
    if (snapshot.indexRaw === null) storage.removeItem(INDEX_KEY);
    else storage.setItem(INDEX_KEY, snapshot.indexRaw);
  } catch {
    // Keep the original error.
  }
}

/** Runs a document-plus-index write as one apply step: snapshot both keys, run the mutation, and on any failure restore both keys and rethrow. */
function applyDocumentChange(storage: Storage, id: string, mutate: () => void) {
  const snapshot = snapshotDocument(storage, id);
  try {
    mutate();
  } catch (error) {
    restoreDocument(storage, id, snapshot);
    throw error;
  }
}

export function loadDocument(
  id: string,
  storage: Storage = localStorage,
): CV | null {
  const raw = storage.getItem(docKey(id));
  if (raw === null) return null;
  try {
    return normalizeCV(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Writes a document. `updatedAt` defaults to now, but callers that apply a *remote* edit
 * must pass the remote timestamp: stamping a downloaded document with the local clock would
 * make it look newer than the server on the next round, so it would be uploaded back every
 * time and the two sides would never converge.
 */
export function saveDocument(
  id: string,
  cv: CV,
  storage: Storage = localStorage,
  updatedAt = Date.now(),
): number {
  // Read the index before taking the snapshot: on a first run this migrates the
  // legacy draft, and the snapshot must be of the post-migration state, or a
  // rollback would drop the migrated document from the index.
  const index = listDocuments(storage).filter((doc) => doc.id !== id);
  const next = [summarize(id, cv, updatedAt), ...index];
  applyDocumentChange(storage, id, () => {
    storage.setItem(docKey(id), JSON.stringify(cv));
    writeIndex(storage, next);
  });
  return updatedAt;
}

export function createDocument(
  cv: CV = emptyCV(),
  storage: Storage = localStorage,
): string {
  const id = newId('cv');
  saveDocument(id, cv, storage);
  return id;
}

/** A copy to tailor for another job: same content, without the previous job ad. */
export function duplicateDocument(
  id: string,
  storage: Storage = localStorage,
): string | null {
  const cv = loadDocument(id, storage);
  if (!cv) return null;
  const title = cv.title.trim() || cv.personalInfo.headline.trim() || 'CV';
  return createDocument(
    { ...cv, title: `${title} (salinan)`, jobDescription: '' },
    storage,
  );
}

export function deleteDocument(id: string, storage: Storage = localStorage) {
  const index = listDocuments(storage).filter((doc) => doc.id !== id);
  applyDocumentChange(storage, id, () => {
    storage.removeItem(docKey(id));
    writeIndex(storage, index);
  });
}
