import "@logseq/libs";
import {
  hasAllBibleArgs,
  lookupBibleReferenceFromRef,
  parseBibleCommand,
  resolveBibleArgs,
} from "./bible";
import { clearBibleCache, resetGraphStorageClient } from "./bibleCache";
import {
  buildBibleMacro,
  isBibleMacro,
  parseBibleMacroFromContent,
} from "./bibleMacro";
import { clearRenderedVerseCache, setupBibleRenderer } from "./bibleRenderer";
import { logDebug } from "./logger";
import { registerBibleSettings } from "./settings";

const SLASH_LABEL = "bible";

type BibleCommandSource = "enter" | "blur" | "save" | "palette";

type BlockRef = { uuid: string; content?: string | null };

const BIBLE_CMD_PREFIX = /^\/bible/i;

let bibleLookupInProgress = false;

function blockUuidFromTextarea(el: HTMLTextAreaElement): string | null {
  const host = el.closest("[data-uuid]") as HTMLElement | null;
  return host?.dataset?.uuid ?? null;
}

/** Replace `/bible …` with a `{{renderer :bible-ref, …}}` macro (verse loads on render). */
async function runBibleCommand(
  block: BlockRef,
  source: BibleCommandSource,
  options?: { warnIfIncomplete?: boolean },
): Promise<void> {
  const text = (block.content ?? "").trim();
  const args = parseBibleCommand(text);

  logDebug("incoming /bible command", {
    source,
    blockUuid: block.uuid,
    rawText: text,
    parsedArgs: args,
  });

  if (!args) return;

  if (!hasAllBibleArgs(args)) {
    if (options?.warnIfIncomplete) {
      logseq.UI.showMsg(
        "Type `/bible [translation|lang] book chapter verse [verseTo]` (e.g. `/bible John 3 16` or `/bible en John 3 16`), then press Enter.",
        "warning",
      );
    }
    return;
  }

  try {
    const ref = resolveBibleArgs(args);
    const macro = buildBibleMacro(ref);
    logDebug("insert bible macro", { source, blockUuid: block.uuid, macro });

    bibleLookupInProgress = true;
    await logseq.Editor.updateBlock(block.uuid, macro);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Bible reference failed";
    logDebug("macro insert failed", {
      source,
      blockUuid: block.uuid,
      error: message,
    });
    logseq.UI.showMsg(message, "error");
  } finally {
    setTimeout(() => {
      bibleLookupInProgress = false;
    }, 200);
  }
}

/** Try to convert a saved `/bible` line (Enter, blur, or save-block). */
async function tryCommitBibleMacro(
  blockUuid: string,
  content: string,
  source: Exclude<BibleCommandSource, "palette">,
): Promise<void> {
  if (bibleLookupInProgress) return;
  if (!content.trim() || isBibleMacro(content)) return;
  if (!parseBibleCommand(content)) return;

  await runBibleCommand({ uuid: blockUuid, content }, source);
}

/** Replace macro with plain verse text (export / bake). */
async function bakeBibleBlock(blockUuid: string): Promise<void> {
  const block = await logseq.Editor.getBlock(blockUuid);
  if (!block?.content) {
    logseq.UI.showMsg("Block not found.", "warning");
    return;
  }

  const ref = parseBibleMacroFromContent(block.content);
  if (!ref) {
    logseq.UI.showMsg("Current block is not a bible-ref macro.", "warning");
    return;
  }

  try {
    const text = await lookupBibleReferenceFromRef(ref);
    bibleLookupInProgress = true;
    await logseq.Editor.updateBlock(blockUuid, text);
    logseq.UI.showMsg("Verse baked into block.", "success");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bake failed";
    logseq.UI.showMsg(message, "error");
  } finally {
    setTimeout(() => {
      bibleLookupInProgress = false;
    }, 200);
  }
}

function scheduleCommit(
  blockUuid: string,
  content: string,
  source: Exclude<BibleCommandSource, "palette">,
): void {
  setTimeout(() => {
    void tryCommitBibleMacro(blockUuid, content, source);
  }, 50);
}

/** Convert `/bible` only when the block is committed (Enter or leave block). */
function setupBibleCommitHooks(): void {
  logseq.DB.onChanged(async ({ blocks, txMeta }) => {
    if (bibleLookupInProgress) return;
    if (txMeta?.["transact?"] === false) return;
    if (txMeta?.outlinerOp !== "save-block") return;

    for (const block of blocks) {
      if (!block?.uuid || !block.content) continue;
      await tryCommitBibleMacro(block.uuid, block.content, "save");
    }
  });

  const doc = parent.document;

  doc.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;

      void (async () => {
        const block = await logseq.Editor.getCurrentBlock();
        if (!block?.uuid) return;

        const content =
          (await logseq.Editor.getEditingBlockContent()) ??
          block.content ??
          "";
        if (!BIBLE_CMD_PREFIX.test(content.trim())) return;

        scheduleCommit(block.uuid, content, "enter");
      })();
    },
    false,
  );

  doc.addEventListener(
    "focusout",
    (event) => {
      const el = event.target;
      if (!(el instanceof HTMLTextAreaElement)) return;

      const uuid = blockUuidFromTextarea(el);
      const content = el.value;
      if (!uuid || !BIBLE_CMD_PREFIX.test(content.trim())) return;

      scheduleCommit(uuid, content, "blur");
    },
    true,
  );
}

function main(): void {
  registerBibleSettings();
  setupBibleRenderer();
  setupBibleCommitHooks();

  logseq.App.onCurrentGraphChanged(() => {
    resetGraphStorageClient();
  });

  logseq.App.onGraphAfterIndexed(() => {
    resetGraphStorageClient();
  });

  logseq.Editor.registerSlashCommand(SLASH_LABEL, async () => {
    await logseq.Editor.insertAtEditingCursor("/bible ");
  });

  logseq.App.registerCommandPalette(
    {
      key: "bible-ref/insert-macro",
      label: "Bible: insert macro from /bible line",
    },
    async () => {
      const block = await logseq.Editor.getCurrentBlock();
      if (!block) {
        logseq.UI.showMsg("Edit a block first.", "warning");
        return;
      }
      const content =
        (await logseq.Editor.getEditingBlockContent()) ??
        block.content ??
        "";
      await runBibleCommand(
        { uuid: block.uuid, content },
        "palette",
        { warnIfIncomplete: true },
      );
    },
  );

  logseq.App.registerCommandPalette(
    {
      key: "bible-ref/bake",
      label: "Bible: bake verse into block (plain text)",
    },
    async () => {
      const block = await logseq.Editor.getCurrentBlock();
      if (!block) {
        logseq.UI.showMsg("Edit a block first.", "warning");
        return;
      }
      await bakeBibleBlock(block.uuid);
    },
  );

  logseq.App.registerCommandPalette(
    {
      key: "bible-ref/clear-cache",
      label: "Bible: clear verse cache",
    },
    async () => {
      const removed = await clearBibleCache();
      clearRenderedVerseCache();
      logseq.UI.showMsg(
        `Cleared ${removed} cached chapter(s).`,
        "success",
      );
    },
  );
}

logseq.ready(main).catch(console.error);
