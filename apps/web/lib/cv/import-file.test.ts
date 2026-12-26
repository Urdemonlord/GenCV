import { describe, expect, it } from 'vitest';
import { isCvImportTooLarge, MAX_CV_IMPORT_BYTES } from './import-file';

describe('isCvImportTooLarge', () => {
  it('menerima file sampai tepat 2 MB', () => {
    expect(isCvImportTooLarge({ size: 0 })).toBe(false);
    expect(isCvImportTooLarge({ size: MAX_CV_IMPORT_BYTES })).toBe(false);
  });

  it('menolak file di atas 2 MB sebelum dibaca', () => {
    expect(isCvImportTooLarge({ size: MAX_CV_IMPORT_BYTES + 1 })).toBe(true);
  });
});
