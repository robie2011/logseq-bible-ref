import {
  getBookDisplayName,
  getTranslationLang,
  resolveBookUsfmId,
} from "./bookIds";
import { BibleServiceError } from "./bibleErrors";
import { logDebug } from "./logger";
import { wldehTranslationService } from "./translation/wldehTranslationService";

export { BibleServiceError };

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

  logDebug("getBibleVerse", {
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
