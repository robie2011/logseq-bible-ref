import "@logseq/libs";
import {
  hasAllBibleArgs,
  lookupBibleReference,
  parseBibleCommand,
} from "./bible";

const SLASH_LABEL = "bible";

type BlockRef = { uuid: string; content?: string | null };

async function getBlockText(block: BlockRef): Promise<string> {
  const editing = await logseq.Editor.getEditingBlockContent();
  if (editing != null && editing !== "") return editing;
  return block.content ?? "";
}

async function runBibleCommand(block: BlockRef): Promise<void> {
  const text = await getBlockText(block);
  const args = parseBibleCommand(text);
  if (!args) return;

  if (!hasAllBibleArgs(args)) {
    logseq.UI.showMsg(
      "Type `/bible book chapter verse` (three arguments), then press Enter or pick the slash command again.",
      "warning",
    );
    return;
  }

  const result = await lookupBibleReference(args);
  await logseq.Editor.updateBlock(block.uuid, result);
}

function main(): void {
  logseq.Editor.registerSlashCommand(SLASH_LABEL, async (block) => {
    await runBibleCommand(block);
  });

  // Run when the user finishes typing `/bible arg1 arg2 arg3` and presses Enter.
  logseq.Editor.onInputSelectionEnd(async () => {
    const block = await logseq.Editor.getCurrentBlock();
    if (!block) return;

    const args = parseBibleCommand(block.content ?? "");
    if (!args || !hasAllBibleArgs(args)) return;

    await runBibleCommand(block);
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
      await runBibleCommand(block);
    },
  );
}

logseq.ready(main).catch(console.error);
