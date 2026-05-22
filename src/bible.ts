import { resolveBookUsfmId } from "./bookIds";
import {
  BibleServiceError,
  DEFAULT_TRANSLATION,
  getBibleVerse,
  normalizeTranslation,
} from "./bibleService";
import { getBookDisplayName, getTranslationLang } from "./bookIds";
import { logInfo } from "./logger";

/** Parsed arguments from `/bible ...`. */
export interface BibleArgs {
  arg1: string;
  arg2: string;
  arg3: string;
  arg4?: string;
}

const BIBLE_COMMAND_RE =
  /^\/bible(?:\s+(\S+))?(?:\s+(\S+))?(?:\s+(\S+))?(?:\s+(\S+))?/i;

const TRANSLATION_RE = /^[a-z]{2,3}-[a-z0-9-]+$/i;

/**
 * Parse `/bible [translation] book chapter verse [verseTo]` from block text.
 * Returns null if the line does not start with `/bible`.
 */
export function parseBibleCommand(text: string): BibleArgs | null {
  const match = text.trim().match(BIBLE_COMMAND_RE);
  if (!match) return null;

  const [, arg1 = "", arg2 = "", arg3 = "", arg4 = ""] = match;
  return { arg1, arg2, arg3, arg4: arg4 || undefined };
}

function looksLikeTranslation(value: string): boolean {
  return TRANSLATION_RE.test(value.trim());
}

export interface ResolvedReference {
  translation: string;
  /** USFM book id (e.g. `JHN`, `GEN`). */
  book: string;
  chapter: number;
  verseFrom: number;
  verseTo: number;
}

/** Parse verse token `16` or `16-18`. */
export function parseVerseRange(
  verseToken: string,
  verseToToken?: string,
): { verseFrom: number; verseTo: number } {
  const rangeMatch = verseToken.trim().match(/^(\d+)\s*-\s*(\d+)$/);
  if (rangeMatch) {
    return {
      verseFrom: Number.parseInt(rangeMatch[1], 10),
      verseTo: Number.parseInt(rangeMatch[2], 10),
    };
  }

  const verseFrom = Number.parseInt(verseToken, 10);
  if (!Number.isFinite(verseFrom)) {
    throw new BibleServiceError(`Invalid verse: ${verseToken}`);
  }

  if (verseToToken) {
    const verseTo = Number.parseInt(verseToToken, 10);
    if (!Number.isFinite(verseTo)) {
      throw new BibleServiceError(`Invalid verseTo: ${verseToToken}`);
    }
    return { verseFrom, verseTo };
  }

  return { verseFrom, verseTo: verseFrom };
}

export function resolveBibleArgs(args: BibleArgs): ResolvedReference {
  const tokens = [args.arg1, args.arg2, args.arg3, args.arg4].filter(Boolean);

  let translation = DEFAULT_TRANSLATION;
  let offset = 0;
  if (tokens[0] && looksLikeTranslation(tokens[0])) {
    translation = normalizeTranslation(tokens[0]);
    offset = 1;
  }

  const book = tokens[offset];
  const chapterToken = tokens[offset + 1];
  const verseToken = tokens[offset + 2];
  const verseToToken = tokens[offset + 3];

  if (!book || !chapterToken || !verseToken) {
    throw new BibleServiceError(
      "Usage: /bible [translation] book chapter verse [verseTo]",
    );
  }

  const chapter = Number.parseInt(chapterToken, 10);
  const { verseFrom, verseTo } = parseVerseRange(verseToken, verseToToken);
  const bookUsfm = resolveBookUsfmId(book);

  return { translation, book: bookUsfm, chapter, verseFrom, verseTo };
}

/** Whether required reference parts are present. */
export function hasAllBibleArgs(args: BibleArgs): boolean {
  try {
    resolveBibleArgs(args);
    return true;
  } catch {
    return false;
  }
}

export async function lookupBibleReferenceFromRef(
  ref: ResolvedReference,
): Promise<string> {
  logInfo("resolved bible reference", {
    translation: ref.translation,
    bookUsfm: ref.book,
    bookLabel: getBookDisplayName(ref.book, getTranslationLang(ref.translation)),
    chapter: ref.chapter,
    verseFrom: ref.verseFrom,
    verseTo: ref.verseTo,
  });
  return getBibleVerse(
    ref.translation,
    ref.book,
    ref.chapter,
    ref.verseFrom,
    ref.verseTo,
  );
}

export async function lookupBibleReference(args: BibleArgs): Promise<string> {
  return lookupBibleReferenceFromRef(resolveBibleArgs(args));
}
