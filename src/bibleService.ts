import {
  chapterCacheKey,
  getCachedChapter,
  setCachedChapter,
} from "./bibleCache";
import { logInfo } from "./logger";

const BIBLE_API_BASE =
  "https://cdn.jsdelivr.net/gh/wldeh/bible-api/bibles";

export const DEFAULT_TRANSLATION = "en-kjv";

interface ChapterVerse {
  book: string;
  chapter: string;
  verse: string;
  text: string;
}

interface ChapterResponse {
  data: ChapterVerse[];
}

export class BibleServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BibleServiceError";
  }
}

/** Map common book names / abbreviations to wldeh/bible-api slugs. */
const BOOK_ALIASES: Record<string, string> = {
  gen: "genesis",
  ex: "exodus",
  exod: "exodus",
  lev: "leviticus",
  num: "numbers",
  deut: "deuteronomy",
  josh: "joshua",
  judg: "judges",
  rut: "ruth",
  "1sam": "1samuel",
  "2sam": "2samuel",
  "1kgs": "1kings",
  "2kgs": "2kings",
  "1kin": "1kings",
  "2kin": "2kings",
  "1chr": "1chronicles",
  "2chr": "2chronicles",
  "1cor": "1corinthians",
  "2cor": "2corinthians",
  "1thess": "1thessalonians",
  "2thess": "2thessalonians",
  "1tim": "1timothy",
  "2tim": "2timothy",
  "1pet": "1peter",
  "2pet": "2peter",
  ps: "psalms",
  psa: "psalms",
  psalm: "psalms",
  prov: "proverbs",
  eccl: "ecclesiastes",
  song: "songofsolomon",
  songs: "songofsolomon",
  canticles: "songofsolomon",
  isa: "isaiah",
  jer: "jeremiah",
  lam: "lamentations",
  ezek: "ezekiel",
  dan: "daniel",
  hos: "hosea",
  joel: "joel",
  amos: "amos",
  obad: "obadiah",
  jon: "jonah",
  mic: "micah",
  nah: "nahum",
  hab: "habakkuk",
  zeph: "zephaniah",
  hag: "haggai",
  zech: "zechariah",
  mal: "malachi",
  matt: "matthew",
  mat: "matthew",
  mk: "mark",
  mar: "mark",
  lk: "luke",
  luk: "luke",
  jn: "john",
  joh: "john",
  acts: "acts",
  rom: "romans",
  gal: "galatians",
  eph: "ephesians",
  phil: "philippians",
  col: "colossians",
  phlm: "philemon",
  heb: "hebrews",
  jas: "james",
  jude: "jude",
  rev: "revelation",
};

export function toBookSlug(book: string): string {
  const compact = book.trim().toLowerCase().replace(/\s+/g, "");
  if (BOOK_ALIASES[compact]) return BOOK_ALIASES[compact];
  if (/^\d/.test(compact)) return compact;
  return compact;
}

export function normalizeTranslation(translation: string): string {
  return translation.trim().toLowerCase();
}

function chapterUrl(
  translation: string,
  book: string,
  chapter: number,
): string {
  const version = normalizeTranslation(translation);
  const bookSlug = toBookSlug(book);
  return `${BIBLE_API_BASE}/${version}/books/${bookSlug}/chapters/${chapter}.json`;
}

async function fetchChapterFromApi(
  translation: string,
  book: string,
  chapter: number,
): Promise<ChapterVerse[]> {
  const url = chapterUrl(translation, book, chapter);
  logInfo("bible API request", { translation, book, chapter, url });
  const response = await fetch(url);
  if (!response.ok) {
    logInfo("bible API request failed", {
      translation,
      book,
      chapter,
      url,
      status: response.status,
    });
    throw new BibleServiceError(
      `Bible API error (${response.status}): ${translation} ${book} ${chapter}`,
    );
  }

  const body = (await response.json()) as ChapterResponse;
  if (!body.data?.length) {
    throw new BibleServiceError(
      `No verses found for ${book} ${chapter} (${translation})`,
    );
  }

  logInfo("bible API response", {
    translation,
    book,
    chapter,
    verseCount: body.data.length,
  });
  return body.data;
}

async function fetchChapter(
  translation: string,
  book: string,
  chapter: number,
): Promise<ChapterVerse[]> {
  const cacheKey = chapterCacheKey(
    translation,
    toBookSlug(book),
    chapter,
  );
  const cached = await getCachedChapter(cacheKey);
  if (cached) return cached.data;

  const data = await fetchChapterFromApi(translation, book, chapter);
  await setCachedChapter(cacheKey, data);
  return data;
}

/** Deduplicate chapter payload (API may repeat verses). */
function uniqueVersesByNumber(verses: ChapterVerse[]): Map<number, ChapterVerse> {
  const byVerse = new Map<number, ChapterVerse>();
  for (const row of verses) {
    const n = Number.parseInt(row.verse, 10);
    if (!Number.isFinite(n) || byVerse.has(n)) continue;
    byVerse.set(n, row);
  }
  return byVerse;
}


type FormatData = {
  book: string,
  chapter: number,
  translation: string,
  from: number,
  to: number,
  byVerse: Map<number, ChapterVerse>,
}

function formatStyle1(data: FormatData): string {
  const { book, chapter, translation, from, to, byVerse } = data;
  const lines: string[] = [];
  for (let v = from; v <= to; v++) {
    const row = byVerse.get(v);
    if (!row) {
      throw new BibleServiceError(
        `Verse ${v} not found in ${book} ${chapter} (${translation})`,
      );
    }
    lines.push(formatVerseLine(row));
  }

  return lines.join("\n");

  function formatVerseLine(row: ChapterVerse): string {
    const ref = `${row.book} ${row.chapter}:${row.verse}`;
    return `**${ref}** ${row.text.trim()}`;
  }
}


function formatStyle2(data: FormatData): string {
  const { book, chapter, translation, from, to, byVerse } = data;
  const lines: string[] = [];
  for (let v = from; v <= to; v++) {
    const row = byVerse.get(v);
    if (!row) {
      throw new BibleServiceError(
        `Verse ${v} not found in ${book} ${chapter} (${translation})`,
      );
    }
    lines.push(formatVerseLine(row));
  }

  return lines.join("\n");

  function formatVerseLine(row: ChapterVerse): string {
    const ref = `${row.verse}`;
    return `${ref} ${row.text.trim()}`;
  }
}

/**
 * Fetch one or more verses from [wldeh/bible-api](https://github.com/wldeh/bible-api).
 *
 * @param translation - Bible version id (e.g. `en-kjv`, `en-asv`)
 * @param book - Book name or slug (e.g. `Genesis`, `john`)
 * @param chapter - Chapter number
 * @param verseFrom - First verse (inclusive)
 * @param verseTo - Last verse (inclusive); defaults to `verseFrom`
 */
export async function getBibleVerse(
  translation: string,
  book: string,
  chapter: number,
  verseFrom: number,
  verseTo?: number,
): Promise<string> {
  const from = Math.floor(verseFrom);
  const to = Math.floor(verseTo ?? verseFrom);
  if (!Number.isFinite(from) || from < 1) {
    throw new BibleServiceError(`Invalid verseFrom: ${verseFrom}`);
  }
  if (!Number.isFinite(to) || to < from) {
    throw new BibleServiceError(`Invalid verseTo: ${verseTo}`);
  }
  if (!Number.isFinite(chapter) || chapter < 1) {
    throw new BibleServiceError(`Invalid chapter: ${chapter}`);
  }

  logInfo("getBibleVerse", {
    translation,
    book,
    bookSlug: toBookSlug(book),
    chapter,
    verseFrom: from,
    verseTo: to,
  });

  const chapterVerses = await fetchChapter(translation, book, chapter);
  const byVerse = uniqueVersesByNumber(chapterVerses);
  const data: FormatData = { book, chapter, translation, from, to, byVerse };
  return formatStyle2(data);
}
