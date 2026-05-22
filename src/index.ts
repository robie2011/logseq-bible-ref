import "@logseq/libs";
import {
  hasAllBibleArgs,
  lookupBibleReferenceFromRef,
  parseBibleCommand,
  resolveBibleArgs,
} from "./bible";
import { clearBibleCache } from "./bibleCache";
import {
  buildBibleMacro,
  isBibleMacro,
  parseBibleMacroFromContent,
} from "./bibleMacro";
import { clearRenderedVerseCache, setupBibleRenderer } from "./bibleRenderer";
import { logInfo } from "./logger";
import { registerBibleSettings } from "./settings";

const SLASH_LABEL = "bible";

type BibleCommandSource = "slash" | "enter" | "palette" | "save";

type BlockRef = { uuid: string; content?: string | null };

const BIBLE_CMD_PREFIX = /^\/bible/i;

let bibleLookupInProgress = false;

async function getBlockText(block: BlockRef): Promise<string> {
  const editing = (await logseq.Editor.getEditingBlockContent()) ?? "";
  const blockContent = block.content ?? "";
  if (BIBLE_CMD_PREFIX.test(blockContent.trim())) return blockContent;
  if (BIBLE_CMD_PREFIX.test(editing.trim())) return editing;
  return editing || blockContent;
}

/** Replace `/bible …` with a `{{renderer :bible-ref, …}}` macro (verse loads on render). */
async function runBibleCommand(
  block: BlockRef,
  source: BibleCommandSource,
): Promise<void> {
  const text = await getBlockText(block);
  const args = parseBibleCommand(text);

  logInfo("incoming /bible command", {
    source,
    blockUuid: block.uuid,
    rawText: text,
    parsedArgs: args,
  });

  if (!args) return;

  if (!hasAllBibleArgs(args)) {
    logseq.UI.showMsg(
      "Type `/bible [translation|lang] book chapter verse [verseTo]` (e.g. `/bible John 3 16` or `/bible en John 3 16`), then press Enter.",
      "warning",
    );
    return;
  }

  try {
    const ref = resolveBibleArgs(args);
    const macro = buildBibleMacro(ref);
    logInfo("insert bible macro", { source, blockUuid: block.uuid, macro });

    bibleLookupInProgress = true;
    await logseq.Editor.updateBlock(block.uuid, macro);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Bible reference failed";
    logInfo("macro insert failed", {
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

function setupBibleSaveHook(): void {
  logseq.DB.onChanged(async ({ blocks, txMeta }) => {
    if (bibleLookupInProgress) return;
    if (txMeta?.["transact?"] === false) return;
    if (txMeta?.outlinerOp !== "save-block") return;

    for (const block of blocks) {
      if (!block?.uuid || !block.content) continue;
      if (isBibleMacro(block.content)) continue;

      const args = parseBibleCommand(block.content);
      if (!args || !hasAllBibleArgs(args)) continue;

      await runBibleCommand(
        { uuid: block.uuid, content: block.content },
        "save",
      );
      return;
    }
  });
}

function main(): void {
  registerBibleSettings();
  setupBibleRenderer();
  setupBibleSaveHook();

  logseq.Editor.registerSlashCommand(SLASH_LABEL, async (block) => {
    await runBibleCommand(block, "slash");
  });

  logseq.Editor.onInputSelectionEnd(async (e) => {
    const block = await logseq.Editor.getCurrentBlock();
    if (!block) return;

    const text = e.text?.trim() ? e.text : (block.content ?? "");
    if (isBibleMacro(text)) return;

    const args = parseBibleCommand(text);
    if (!args || !hasAllBibleArgs(args)) return;
    if (bibleLookupInProgress) return;

    await runBibleCommand({ uuid: block.uuid, content: text }, "enter");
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
      await runBibleCommand(block, "palette");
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
