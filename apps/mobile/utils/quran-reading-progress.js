const READING_PROGRESS_VERSION = 1;
const QURAN_READING_PROGRESS_STORAGE_KEY = '@hifzroom/quran-reading-progress/v1';
function getQuranReadingProgressStorageKey(userId) {
  if (typeof userId !== 'string' || !userId.trim()) return null;
  return QURAN_READING_PROGRESS_STORAGE_KEY + '/' + encodeURIComponent(userId.trim());
}

function isValidReadingProgressRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.version !== READING_PROGRESS_VERSION) return false;
  if (!Number.isInteger(value.surahNumber) || value.surahNumber < 1 || value.surahNumber > 114) return false;
  if (!Number.isInteger(value.pageNumber) || value.pageNumber < 1 || value.pageNumber > 604) return false;
  if (typeof value.verseKey !== 'string') return false;

  const match = /^([1-9]\d{0,2}):([1-9]\d{0,2})$/.exec(value.verseKey);
  if (!match || Number(match[1]) !== value.surahNumber) return false;
  if (Number(match[2]) > 286) return false;

  if (typeof value.updatedAt !== 'string') return false;
  const timestamp = Date.parse(value.updatedAt);
  if (!Number.isFinite(timestamp)) return false;
  return new Date(timestamp).toISOString() === value.updatedAt;
}

function createReadingProgressRecord(location, now = new Date()) {
  if (!location || typeof location !== 'object') return null;
  const date = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(date.getTime())) return null;

  const record = {
    version: READING_PROGRESS_VERSION,
    surahNumber: location.surahNumber,
    pageNumber: location.pageNumber,
    verseKey: location.verseKey,
    updatedAt: date.toISOString(),
  };

  return isValidReadingProgressRecord(record) ? record : null;
}

function parseReadingProgressRecord(rawValue) {
  if (typeof rawValue !== 'string') return null;
  try {
    const value = JSON.parse(rawValue);
    if (!isValidReadingProgressRecord(value)) return null;
    return {
      version: value.version,
      surahNumber: value.surahNumber,
      pageNumber: value.pageNumber,
      verseKey: value.verseKey,
      updatedAt: value.updatedAt,
    };
  } catch {
    return null;
  }
}

module.exports = {
  QURAN_READING_PROGRESS_STORAGE_KEY,
  getQuranReadingProgressStorageKey,
  createReadingProgressRecord,
  parseReadingProgressRecord,
};
