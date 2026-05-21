import "@logseq/libs";
import {
  hasAllBibleArgs,
  lookupBibleReference,
  parseBibleCommand,
} from "./bible";
import { logInfo } from "./logger";

const SLASH_LABEL = "bible";

type BibleCommandSource = "slash" | "enter" | "palette";

type BlockRef = { uuid: string; content?: string | null };

async function getBlockText(block: BlockRef): Promise<string> {
  const editing = await logseq.Editor.getEditingBlockContent();
  if (editing != null && editing !== "") return editing;
  return block.content ?? "";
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

function main(): void {
  logseq.Editor.registerSlashCommand(SLASH_LABEL, async (block) => {
    await runBibleCommand(block, "slash");
  });

  // Run when the user finishes typing `/bible arg1 arg2 arg3` and presses Enter.
  logseq.Editor.onInputSelectionEnd(async () => {
    const block = await logseq.Editor.getCurrentBlock();
    if (!block) return;

    const args = parseBibleCommand(block.content ?? "");
    if (!args || !hasAllBibleArgs(args)) return;

    await runBibleCommand(block, "enter");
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
}

logseq.ready(main).catch(console.error);
