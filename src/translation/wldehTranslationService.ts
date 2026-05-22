import {
  chapterCacheKey,
  getCachedChapter,
  setCachedChapter,
} from "../bibleCache";
import { BibleServiceError } from "../bibleErrors";
import { logDebug } from "../logger";
import type { TranslationService } from "./types";
import { getApiBookName } from "./translationBookMaps";

const BIBLE_API_BASE =
  "https://cdn.jsdelivr.net/gh/wldeh/bible-api/bibles";

interface ChapterVerse {
  book: string;
  chapter: string;
  verse: string;
  text: string;
}

interface ChapterResponse {
  data: ChapterVerse[];
}

function normalizeTranslation(translation: string): string {
  return translation.trim().toLowerCase();
}

function chapterUrl(
  translation: string,
  apiBookName: string,
  chapter: number,
): string {
  const version = normalizeTranslation(translation);
  const encodedBook = encodeURIComponent(apiBookName);
  return `${BIBLE_API_BASE}/${version}/books/${encodedBook}/chapters/${chapter}.json`;
}

function uniqueVersesByNumber(
  verses: ChapterVerse[],
): Map<number, ChapterVerse> {
  const byVerse = new Map<number, ChapterVerse>();
  for (const row of verses) {
    const n = Number.parseInt(row.verse, 10);
    if (!Number.isFinite(n) || byVerse.has(n)) continue;
    byVerse.set(n, row);
  }
  return byVerse;
}

async function fetchChapterFromApi(
  translation: string,
  apiBookName: string,
  chapter: number,
): Promise<ChapterVerse[]> {
  const url = chapterUrl(translation, apiBookName, chapter);
  logDebug("bible API request", { translation, apiBookName, chapter, url });

  const response = await fetch(url);
  if (!response.ok) {
    throw new BibleServiceError(
      `Bible API error (${response.status}): ${translation} ${apiBookName} ${chapter}`,
    );
  }

  const body = (await response.json()) as ChapterResponse;
  if (!body.data?.length) {
    throw new BibleServiceError(
      `No verses found for ${apiBookName} ${chapter} (${translation})`,
    );
  }

  logDebug("bible API response", {
    translation,
    apiBookName,
    chapter,
    verseCount: body.data.length,
  });
  return body.data;
}

async function loadChapter(
  translation: string,
  usfmBookId: string,
  chapter: number,
): Promise<ChapterVerse[]> {
  const apiBookName = getApiBookName(translation, usfmBookId);
  const cacheKey = chapterCacheKey(translation, apiBookName, chapter);
  const cached = await getCachedChapter(cacheKey);
  if (cached) return cached.data;

  const data = await fetchChapterFromApi(translation, apiBookName, chapter);
  await setCachedChapter(cacheKey, data);
  return data;
}

export type WldehTranslationService = TranslationService;

export function createWldehTranslationService(): WldehTranslationService {
  return {
    async resolve(
      translation: string,
      usfmBookId: string,
      chapter: number,
      verseFrom: number,
      verseTo: number,
    ): Promise<string[]> {
      const from = Math.floor(verseFrom);
      const to = Math.floor(verseTo);
      if (!Number.isFinite(from) || from < 1) {
        throw new BibleServiceError(`Invalid verseFrom: ${verseFrom}`);
      }
      if (!Number.isFinite(to) || to < from) {
        throw new BibleServiceError(`Invalid verseTo: ${verseTo}`);
      }
      if (!Number.isFinite(chapter) || chapter < 1) {
        throw new BibleServiceError(`Invalid chapter: ${chapter}`);
      }

      const usfm = usfmBookId.trim().toUpperCase();
      const chapterVerses = await loadChapter(translation, usfm, chapter);
      const byVerse = uniqueVersesByNumber(chapterVerses);

      const texts: string[] = [];
      for (let v = from; v <= to; v++) {
        const row = byVerse.get(v);
        if (!row) {
          throw new BibleServiceError(
            `Verse ${v} not found in ${usfm} ${chapter} (${translation})`,
          );
        }
        texts.push(row.text.trim());
      }
      return texts;
    },
  };
}

/** Default singleton used by the plugin. */
export const wldehTranslationService = createWldehTranslationService();
