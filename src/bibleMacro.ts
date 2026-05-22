import { getBookDisplayName, getTranslationLang } from "./bookIds";
import { resolveBookUsfmId } from "./bookIds";
import { BibleServiceError } from "./bibleService";
import { getDefaultTranslation, translationArgForCommand } from "./settings";
import type { ResolvedReference } from "./bible";
import { parseVerseRange } from "./bible";

export const BIBLE_RENDERER = ":bible-ref";

const MACRO_CONTENT_RE =
  /\{\{renderer\s+:bible-ref\s*,([^}]+)\}\}/i;

/** Build `{{renderer :bible-ref, …}}` (book arg is USFM id, e.g. `JHN`). */
export function buildBibleMacro(ref: ResolvedReference): string {
  return `{{renderer ${BIBLE_RENDERER}, ${ref.translation}, ${ref.book}, ${ref.chapter}, ${ref.verseFrom}, ${ref.verseTo}}}`;
}

export function isBibleMacro(content: string): boolean {
  return MACRO_CONTENT_RE.test(content.trim());
}

/** Cache / dedupe key for a resolved reference. */
export function referenceCacheKey(ref: ResolvedReference): string {
  return `${ref.translation}/${ref.book}/${ref.chapter}/${ref.verseFrom}-${ref.verseTo}`;
}

export function formatReferenceLabel(ref: ResolvedReference): string {
  const lang = getTranslationLang(ref.translation);
  const bookLabel = getBookDisplayName(ref.book, lang);
  const verse =
    ref.verseFrom === ref.verseTo
      ? `${ref.verseFrom}`
      : `${ref.verseFrom}–${ref.verseTo}`;
  return `${bookLabel} ${ref.chapter}:${verse} (${ref.translation})`;
}

/**
 * Parse macro arguments: `:bible-ref, translation, bookUsfm, chapter, verseFrom, verseTo`
 */
export function parseBibleMacroArguments(
  args: string[],
): ResolvedReference | null {
  const [type, translation, bookToken, chapterToken, verseFromToken, verseToToken] =
    args;

  if (type !== BIBLE_RENDERER) return null;
  if (!bookToken || !chapterToken || !verseFromToken) return null;

  try {
    const bookUsfm = resolveBookUsfmId(bookToken);
    const chapter = Number.parseInt(chapterToken, 10);
    const { verseFrom, verseTo } = parseVerseRange(
      verseFromToken,
      verseToToken,
    );

    return {
      translation: (translation || getDefaultTranslation()).trim().toLowerCase(),
      book: bookUsfm,
      chapter,
      verseFrom,
      verseTo,
    };
  } catch {
    return null;
  }
}

/** Turn `/bible …` command back into an editable line. */
export function buildBibleCommandLine(ref: ResolvedReference): string {
  const lang = getTranslationLang(ref.translation);
  const bookLabel = getBookDisplayName(ref.book, lang);
  const parts = ["/bible"];
  const translationArg = translationArgForCommand(ref.translation);
  if (translationArg) {
    parts.push(translationArg);
  }
  parts.push(bookLabel, String(ref.chapter), String(ref.verseFrom));
  if (ref.verseTo !== ref.verseFrom) {
    parts.push(String(ref.verseTo));
  }
  return parts.join(" ");
}

export function parseBibleMacroFromContent(
  content: string,
): ResolvedReference | null {
  const match = content.trim().match(MACRO_CONTENT_RE);
  if (!match) return null;

  const parts = match[1].split(",").map((s) => s.trim());
  return parseBibleMacroArguments([BIBLE_RENDERER, ...parts]);
}

export function assertResolvedReference(
  ref: ResolvedReference | null,
): ResolvedReference {
  if (!ref) {
    throw new BibleServiceError("Invalid bible-ref macro arguments");
  }
  return ref;
}
