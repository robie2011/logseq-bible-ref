/** Fetches verse text for a resolved USFM reference from a specific translation. */
export type TranslationService = {
  resolve(
    translation: string,
    usfmBookId: string,
    chapter: number,
    verseFrom: number,
    verseTo: number,
  ): Promise<string[]>;
};
