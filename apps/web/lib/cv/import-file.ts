export const MAX_CV_IMPORT_BYTES = 2 * 1024 * 1024;

export function isCvImportTooLarge(file: { size: number }): boolean {
  return file.size > MAX_CV_IMPORT_BYTES;
}
