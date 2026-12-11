export type QuranReadingProgress = {
  version: 1;
  surahNumber: number;
  pageNumber: number;
  verseKey: string;
  updatedAt: string;
};

export const QURAN_READING_PROGRESS_STORAGE_KEY: string;

export function createReadingProgressRecord(
  location: { surahNumber: number; pageNumber: number; verseKey: string },
  now?: Date | string | number,
): QuranReadingProgress | null;

export function parseReadingProgressRecord(rawValue: string | null): QuranReadingProgress | null;
