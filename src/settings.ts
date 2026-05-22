import type { SettingSchemaDesc } from "@logseq/libs/dist/LSPlugin.user";
import { BibleServiceError } from "./bibleErrors";
import {
  isFullTranslationId,
  SUPPORTED_TRANSLATIONS,
  translationIdFromChoice,
} from "./translation/translationBookMaps";

export const FALLBACK_DEFAULT_TRANSLATION = "en-kjv";

const FALLBACK_LANG_MAP: Record<string, string> = {
  en: "en-kjv",
  de: "de-luther1912",
};

/** Two-letter ISO-style language codes offered in settings. */
export const LANG_CODES = ["en", "de"] as const;

export type LangCode = (typeof LANG_CODES)[number];

export interface BiblePluginSettings {
  defaultTranslation: string;
  langEn: string;
  langDe: string;
}

function settingKeyLang(lang: LangCode): keyof BiblePluginSettings {
  return lang === "en" ? "langEn" : "langDe";
}

function readTranslationSetting(
  raw: unknown,
  fallback: string,
): string {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  const id = translationIdFromChoice(raw);
  return isFullTranslationId(id) ? id : fallback;
}

export function getBiblePluginSettings(): BiblePluginSettings {
  const s = (logseq.settings ?? {}) as Record<string, unknown>;
  return {
    defaultTranslation: readTranslationSetting(
      s.defaultTranslation,
      FALLBACK_DEFAULT_TRANSLATION,
    ),
    langEn: readTranslationSetting(s.langEn, FALLBACK_LANG_MAP.en),
    langDe: readTranslationSetting(s.langDe, FALLBACK_LANG_MAP.de),
  };
}

export function getDefaultTranslation(): string {
  const { defaultTranslation } = getBiblePluginSettings();
  if (!isFullTranslationId(defaultTranslation)) {
    return FALLBACK_DEFAULT_TRANSLATION;
  }
  return defaultTranslation;
}

function getLangTranslation(lang: string): string {
  const code = lang.trim().toLowerCase();
  if (code !== "en" && code !== "de") {
    return getDefaultTranslation();
  }
  const settings = getBiblePluginSettings();
  const mapped = settings[settingKeyLang(code)];
  if (isFullTranslationId(mapped)) return mapped;
  return FALLBACK_LANG_MAP[code] ?? getDefaultTranslation();
}

const LANG_CODE_RE = /^[a-z]{2}$/;

/** True if token is a two-letter language code (e.g. `en`, `de`). */
export function isLangCode(token: string): boolean {
  return LANG_CODE_RE.test(token.trim().toLowerCase());
}

/**
 * If token is a full translation id or a two-letter lang code, return the resolved translation id.
 * Otherwise null (token is a book name).
 */
export function parseTranslationToken(token: string): string | null {
  const normalized = token.trim().toLowerCase();
  if (!normalized) return null;

  if (isFullTranslationId(normalized)) return normalized;
  if (isLangCode(normalized)) return getLangTranslation(normalized);
  return null;
}

export function assertSupportedTranslation(translation: string): string {
  if (!isFullTranslationId(translation)) {
    throw new BibleServiceError(
      `Unsupported translation: ${translation}. Supported: ${SUPPORTED_TRANSLATIONS.join(", ")}`,
    );
  }
  return translation;
}

function translationSelect(
  key: keyof BiblePluginSettings,
  title: string,
  description: string,
  defaultValue: string,
): SettingSchemaDesc {
  return {
    key,
    type: "enum",
    title,
    description,
    enumChoices: [...SUPPORTED_TRANSLATIONS],
    enumPicker: "select",
    default: defaultValue,
  } as SettingSchemaDesc;
}

export const bibleSettingsSchema: SettingSchemaDesc[] = [
  {
    key: "headingGeneral",
    type: "heading",
    title: "Bible Reference",
    default: "",
    description: "",
  },
  translationSelect(
    "defaultTranslation",
    "Default translation",
    "Used when /bible has no translation (e.g. /bible John 3 16).",
    FALLBACK_DEFAULT_TRANSLATION,
  ),
  {
    key: "headingLangMap",
    type: "heading",
    title: "Language code → translation",
    default: "",
    description:
      "When you use a two-letter code after /bible (e.g. /bible en John 3 16).",
  },
  translationSelect(
    "langEn",
    "English (en)",
    "Translation for /bible en …",
    FALLBACK_LANG_MAP.en,
  ),
  translationSelect(
    "langDe",
    "German (de)",
    "Translation for /bible de …",
    FALLBACK_LANG_MAP.de,
  ),
];

/** Token to show in `/bible` when translation differs from default (prefers lang code if mapped). */
export function translationArgForCommand(translation: string): string | null {
  if (translation === getDefaultTranslation()) return null;

  const settings = getBiblePluginSettings();
  if (translation === settings.langEn) return "en";
  if (translation === settings.langDe) return "de";
  return translation;
}

export function registerBibleSettings(): void {
  logseq.useSettingsSchema(bibleSettingsSchema);
}
