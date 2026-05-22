import type { IAsyncStorage } from "@logseq/libs/dist/modules/LSPlugin.Storage";
import { BibleServiceError } from "./bibleErrors";
import { logDebug } from "./logger";

export interface CachedChapter {
  fetchedAt: number;
  data: Array<{
    book: string;
    chapter: string;
    verse: string;
    text: string;
  }>;
}

const memoryChapters = new Map<string, CachedChapter>();
const pendingChapterFetches = new Map<string, Promise<CachedChapter | null>>();

let graphStorage: IAsyncStorage | null = null;

/** Drop sandbox client (e.g. on graph switch / plugin reload). */
export function resetGraphStorageClient(): void {
  graphStorage = null;
}

async function ensureGraphStorage(): Promise<IAsyncStorage | null> {
  if (graphStorage) return graphStorage;

  try {
    const graph = await logseq.App.getCurrentGraph();
    const root = graph?.path || graph?.url;
    if (!graph || typeof root !== "string" || !root.trim()) {
      return null;
    }
    graphStorage = logseq.Assets.makeSandboxStorage();
    return graphStorage;
  } catch (err) {
    logDebug("graph storage unavailable", { err });
    return null;
  }
}

/** Stable key for a whole chapter (shared by all verse ranges in that chapter). */
export function chapterCacheKey(
  translation: string,
  bookSlug: string,
  chapter: number,
): string {
  const version = translation.trim().toLowerCase();
  const book = bookSlug.trim();
  if (!version || !book) {
    throw new BibleServiceError("Invalid chapter cache key");
  }
  if (!Number.isFinite(chapter) || chapter < 1) {
    throw new BibleServiceError(`Invalid chapter: ${chapter}`);
  }
  return `${version}/${book}/${chapter}`;
}

function chapterStoragePath(cacheKey: string): string {
  const safe = cacheKey.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!safe) {
    throw new BibleServiceError("Invalid chapter cache path");
  }
  return `chapters/${safe}.json`;
}

async function readChapterFromGraph(
  cacheKey: string,
): Promise<CachedChapter | null> {
  const storage = await ensureGraphStorage();
  if (!storage) return null;

  try {
    const raw = await storage.getItem(chapterStoragePath(cacheKey));
    if (!raw || typeof raw !== "string") return null;
    const parsed = JSON.parse(raw) as CachedChapter;
    if (!parsed?.data?.length) return null;
    return parsed;
  } catch (err) {
    logDebug("graph cache read failed", { cacheKey, err });
    return null;
  }
}

async function writeChapterToGraph(
  cacheKey: string,
  entry: CachedChapter,
): Promise<void> {
  const storage = await ensureGraphStorage();
  if (!storage) return;

  try {
    await storage.setItem(
      chapterStoragePath(cacheKey),
      JSON.stringify(entry),
    );
    logDebug("graph cache stored", {
      cacheKey,
      verseCount: entry.data.length,
    });
  } catch (err) {
    logDebug("graph cache write failed", { cacheKey, err });
  }
}

/**
 * Load a cached chapter: memory first, then graph assets (syncs with graph/git).
 */
export async function getCachedChapter(
  cacheKey: string,
): Promise<CachedChapter | null> {
  const inMemory = memoryChapters.get(cacheKey);
  if (inMemory) {
    logDebug("cache hit (memory)", { cacheKey });
    return inMemory;
  }

  let pending = pendingChapterFetches.get(cacheKey);
  if (!pending) {
    pending = readChapterFromGraph(cacheKey);
    pendingChapterFetches.set(cacheKey, pending);
    pending.finally(() => pendingChapterFetches.delete(cacheKey));
  }

  const fromGraph = await pending;
  if (fromGraph) {
    memoryChapters.set(cacheKey, fromGraph);
    logDebug("cache hit (graph)", { cacheKey, verseCount: fromGraph.data.length });
    return fromGraph;
  }

  logDebug("cache miss", { cacheKey });
  return null;
}

/** Persist chapter to memory and graph asset storage. */
export async function setCachedChapter(
  cacheKey: string,
  data: CachedChapter["data"],
): Promise<void> {
  const entry: CachedChapter = { fetchedAt: Date.now(), data };
  memoryChapters.set(cacheKey, entry);
  await writeChapterToGraph(cacheKey, entry);
}

/** Clear all cached chapters (memory + graph storage files). */
export async function clearBibleCache(): Promise<number> {
  memoryChapters.clear();

  const storage = await ensureGraphStorage();
  if (!storage) return 0;

  try {
    const keys = await storage.allKeys();
    const chapterKeys = keys.filter((k) => k.startsWith("chapters/"));
    await Promise.all(chapterKeys.map((k) => storage.removeItem(k)));
    logDebug("cache cleared", { removedFiles: chapterKeys.length });
    return chapterKeys.length;
  } catch (err) {
    logDebug("cache clear failed", { err });
    return 0;
  }
}
