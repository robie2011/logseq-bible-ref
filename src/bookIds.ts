import bookIdsData from "../data/bookIds.json";
import { BibleServiceError } from "./bibleErrors";

export type BookNameEntry = { lang: string; name: string };
export type BookIdsMap = Record<string, BookNameEntry[]>;

const BOOK_IDS = bookIdsData as BookIdsMap;

const nameToUsfm = new Map<string, string>();

function normalizeBookKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\./g, "")
    .replace(/\s+/g, "")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
}

function buildNameIndex(): void {
  for (const [usfm, names] of Object.entries(BOOK_IDS)) {
    const upper = usfm.toUpperCase();
    nameToUsfm.set(normalizeBookKey(upper), upper);
    for (const { name } of names) {
      nameToUsfm.set(normalizeBookKey(name), upper);
    }
  }
}

buildNameIndex();

export function isUsfmBookId(value: string): boolean {
  return value.trim().toUpperCase() in BOOK_IDS;
}

/**
 * Resolve user input (name, alias, or USFM id) to a USFM book id.
 * @returns USFM id or null if unknown
 */
export function resolveBookId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (isUsfmBookId(upper)) return upper;

  return nameToUsfm.get(normalizeBookKey(trimmed)) ?? null;
}

/** @throws BibleServiceError if unknown */
export function resolveBookUsfmId(input: string): string {
  const usfm = resolveBookId(input);
  if (!usfm) {
    throw new BibleServiceError(`Unknown book: ${input}`);
  }
  return usfm;
}

/** Display label from bookIds.json (en/de names), not API folder names. */
export function getBookDisplayName(usfmId: string, lang: string): string {
  const upper = usfmId.trim().toUpperCase();
  const names = BOOK_IDS[upper];
  if (!names?.length) return usfmId;

  const inLang = names.find((n) => n.lang === lang);
  if (inLang) return inLang.name;

  const inEnglish = names.find((n) => n.lang === "en");
  return inEnglish?.name ?? names[0].name;
}

export function getTranslationLang(translation: string): string {
  const match = translation.trim().toLowerCase().match(/^([a-z]{2,3})-/);
  return match?.[1] ?? "en";
}

export function getAllBookIds(): string[] {
  return Object.keys(BOOK_IDS);
}
