import type { IAsyncStorage } from "@logseq/libs/dist/modules/LSPlugin.Storage";
import { logInfo } from "./logger";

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

function getGraphStorage(): IAsyncStorage {
  if (!graphStorage) {
    graphStorage = logseq.Assets.makeSandboxStorage();
  }
  return graphStorage;
}

/** Stable key for a whole chapter (shared by all verse ranges in that chapter). */
export function chapterCacheKey(
  translation: string,
  bookSlug: string,
  chapter: number,
): string {
  const version = translation.trim().toLowerCase();
  return `${version}/${bookSlug}/${chapter}`;
}

function chapterStoragePath(cacheKey: string): string {
  return `chapters/${cacheKey}.json`;
}

async function readChapterFromGraph(
  cacheKey: string,
): Promise<CachedChapter | null> {
  try {
    const raw = await getGraphStorage().getItem(chapterStoragePath(cacheKey));
    if (!raw || typeof raw !== "string") return null;
    const parsed = JSON.parse(raw) as CachedChapter;
    if (!parsed?.data?.length) return null;
    return parsed;
  } catch (err) {
    logInfo("graph cache read failed", { cacheKey, err });
    return null;
  }
}

async function writeChapterToGraph(
  cacheKey: string,
  entry: CachedChapter,
): Promise<void> {
  try {
    await getGraphStorage().setItem(
      chapterStoragePath(cacheKey),
      JSON.stringify(entry),
    );
    logInfo("graph cache stored", {
      cacheKey,
      verseCount: entry.data.length,
    });
  } catch (err) {
    logInfo("graph cache write failed", { cacheKey, err });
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
    logInfo("cache hit (memory)", { cacheKey });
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
    logInfo("cache hit (graph)", { cacheKey, verseCount: fromGraph.data.length });
    return fromGraph;
  }

  logInfo("cache miss", { cacheKey });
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
  const storage = getGraphStorage();
  const keys = await storage.allKeys();
  const chapterKeys = keys.filter((k) => k.startsWith("chapters/"));
  await Promise.all(chapterKeys.map((k) => storage.removeItem(k)));
  logInfo("cache cleared", { removedFiles: chapterKeys.length });
  return chapterKeys.length;
}
