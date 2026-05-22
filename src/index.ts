import "@logseq/libs";
import {
  hasAllBibleArgs,
  lookupBibleReference,
  parseBibleCommand,
} from "./bible";
import { clearBibleCache } from "./bibleCache";
import { logInfo } from "./logger";

const SLASH_LABEL = "bible";

type BibleCommandSource = "slash" | "enter" | "palette" | "save";

type BlockRef = { uuid: string; content?: string | null };

const BIBLE_CMD_PREFIX = /^\/bible/i;

let bibleLookupInProgress = false;

async function getBlockText(block: BlockRef): Promise<string> {
  const editing = (await logseq.Editor.getEditingBlockContent()) ?? "";
  const blockContent = block.content ?? "";
  // After Enter, focus moves to a new block — use saved content on the command block.
  if (BIBLE_CMD_PREFIX.test(blockContent.trim())) return blockContent;
  if (BIBLE_CMD_PREFIX.test(editing.trim())) return editing;
  return editing || blockContent;
}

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
      "Type `/bible [translation] book chapter verse [verseTo]` (e.g. `/bible John 3 16` or `/bible Genesis 1 1 3`), then press Enter.",
      "warning",
    );
    return;
  }

  try {
    const result = await lookupBibleReference(args);
    logInfo("lookup succeeded", {
      source,
      blockUuid: block.uuid,
      resultLength: result.length,
    });
    await logseq.Editor.updateBlock(block.uuid, result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Bible lookup failed";
    logInfo("lookup failed", { source, blockUuid: block.uuid, error: message });
    logseq.UI.showMsg(message, "error");
  }
}

function setupBibleSaveHook(): void {
  logseq.DB.onChanged(async ({ blocks, txMeta }) => {
    if (bibleLookupInProgress) return;
    if (txMeta?.["transact?"] === false) return;
    if (txMeta?.outlinerOp !== "save-block") return;

    for (const block of blocks) {
      if (!block?.uuid || !block.content) continue;

      const args = parseBibleCommand(block.content);
      if (!args || !hasAllBibleArgs(args)) continue;

      bibleLookupInProgress = true;
      try {
        await runBibleCommand(
          { uuid: block.uuid, content: block.content },
          "save",
        );
      } finally {
        setTimeout(() => {
          bibleLookupInProgress = false;
        }, 200);
      }
      return;
    }
  });
}

function main(): void {
  setupBibleSaveHook();

  logseq.Editor.registerSlashCommand(SLASH_LABEL, async (block) => {
    await runBibleCommand(block, "slash");
  });

  // Fallback when the user selects the command text (selection-end hook).
  logseq.Editor.onInputSelectionEnd(async (e) => {
    const block = await logseq.Editor.getCurrentBlock();
    if (!block) return;

    const text = e.text?.trim() ? e.text : (block.content ?? "");
    const args = parseBibleCommand(text);
    if (!args || !hasAllBibleArgs(args)) return;
    if (bibleLookupInProgress) return;

    await runBibleCommand({ uuid: block.uuid, content: text }, "enter");
  });

  logseq.App.registerCommandPalette(
    {
      key: "bible-ref/lookup",
      label: "Bible: lookup reference in current block",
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
      key: "bible-ref/clear-cache",
      label: "Bible: clear verse cache",
    },
    async () => {
      const removed = await clearBibleCache();
      logseq.UI.showMsg(
        `Cleared ${removed} cached chapter(s).`,
        "success",
      );
    },
  );
}

logseq.ready(main).catch(console.error);
