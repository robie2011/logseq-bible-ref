import {
  getBookDisplayName,
  getTranslationLang,
  resolveBookId,
} from "./bookIds";
import { BibleServiceError } from "./bibleErrors";
import { logInfo } from "./logger";
import { wldehTranslationService } from "./translation/wldehTranslationService";

export const DEFAULT_TRANSLATION = "en-kjv";

export { BibleServiceError };

/** Resolve any book input to USFM id; throws if unknown. */
export function resolveBookUsfmId(book: string): string {
  const usfm = resolveBookId(book);
  if (!usfm) {
    throw new BibleServiceError(`Unknown book: ${book}`);
  }
  return usfm;
}

export function normalizeTranslation(translation: string): string {
  return translation.trim().toLowerCase();
}

function formatVerses(
  bookLabel: string,
  chapter: number,
  verseTexts: string[],
  verseFrom: number,
): string {
  const lines: string[] = [];
  let v = verseFrom;
  for (const text of verseTexts) {
    lines.push(`${v} ${text}`);
    v++;
  }
  return lines.join("\n");
}

/**
 * Fetch one or more verses via the wldeh translation service.
 *
 * @param translation - e.g. `en-kjv`, `de-luther1912`
 * @param book - name, alias, or USFM id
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

  const bookUsfm = resolveBookUsfmId(book);
  const lang = getTranslationLang(translation);
  const bookLabel = getBookDisplayName(bookUsfm, lang);

  logInfo("getBibleVerse", {
    translation,
    bookUsfm,
    bookLabel,
    chapter,
    verseFrom: from,
    verseTo: to,
  });

  const verseTexts = await wldehTranslationService.resolve(
    translation,
    bookUsfm,
    chapter,
    from,
    to,
  );

  return formatVerses(bookLabel, chapter, verseTexts, from);
}
