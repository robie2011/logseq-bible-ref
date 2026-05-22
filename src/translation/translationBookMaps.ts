import deLuther1912 from "../../data/translations/de-luther1912.books.json";
import enKjv from "../../data/translations/en-kjv.books.json";
import { BibleServiceError } from "../bibleErrors";

export type TranslationBookMap = Record<string, string>;

const MAPS: Record<string, TranslationBookMap> = {
  "en-kjv": enKjv as TranslationBookMap,
  "de-luther1912": deLuther1912 as TranslationBookMap,
};

export const SUPPORTED_TRANSLATIONS = Object.keys(MAPS);

const FULL_TRANSLATION_RE = /^[a-z]{2,3}-[a-z0-9-]+$/;

export function isFullTranslationId(value: string): boolean {
  const id = value.trim().toLowerCase();
  return FULL_TRANSLATION_RE.test(id) && id in MAPS;
}

/** Map settings enum label back to translation id. */
export function translationIdFromChoice(choice: string): string {
  const match = choice.match(/^([a-z]{2,3}-[a-z0-9-]+)/);
  return match?.[1] ?? choice.trim().toLowerCase();
}

/** USFM id → wldeh/bible-api `books/{name}` folder for this translation. */
export function getApiBookName(
  translation: string,
  usfmBookId: string,
): string {
  const version = translation.trim().toLowerCase();
  const map = MAPS[version];
  if (!map) {
    throw new BibleServiceError(
      `Unsupported translation: ${translation}. Supported: ${SUPPORTED_TRANSLATIONS.join(", ")}`,
    );
  }

  const usfm = usfmBookId.trim().toUpperCase();
  const apiName = map[usfm];
  if (!apiName) {
    throw new BibleServiceError(
      `Book ${usfm} is not available for translation ${translation}`,
    );
  }
  return apiName;
}
