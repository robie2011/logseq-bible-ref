import { lookupBibleReferenceFromRef } from "./bible";
import type { ResolvedReference } from "./bible";
import {
  assertResolvedReference,
  BIBLE_RENDERER,
  buildBibleCommandLine,
  formatReferenceLabel,
  parseBibleMacroArguments,
  parseBibleMacroFromContent,
  referenceCacheKey,
} from "./bibleMacro";
import { logDebug } from "./logger";

const renderedVerseCache = new Map<string, string>();
const pendingVerseRenders = new Map<string, Promise<string>>();
/** Ignore stale async renders after slot/content changes. */
const slotRenderGeneration = new Map<string, number>();

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Minimal markdown: `**ref**` lines → HTML paragraphs. */
function verseTextToHtml(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const html = escapeHtml(line).replace(
        /\*\*(.+?)\*\*/g,
        "<strong>$1</strong>",
      );
      return `<p class="bible-ref-verse">${html}</p>`;
    })
    .join("");
}

function uiKey(blockUuid: string): string {
  return `bible-ref-${blockUuid}`;
}

function loadingTemplate(ref: ResolvedReference, blockUuid: string): string {
  const label = formatReferenceLabel(ref);
  return `
<div class="bible-ref" data-block-uuid="${escapeHtml(blockUuid)}">
  <div class="bible-ref-header">
    <span class="bible-ref-label">${escapeHtml(label)}</span>
    <button type="button" class="bible-ref-edit" data-on-click="bibleRefEdit" data-uuid="${escapeHtml(blockUuid)}">Edit</button>
  </div>
  <div class="bible-ref-body bible-ref-loading">Loading…</div>
</div>`;
}

function contentTemplate(
  ref: ResolvedReference,
  blockUuid: string,
  bodyHtml: string,
  isError = false,
): string {
  const label = formatReferenceLabel(ref);
  const bodyClass = isError ? "bible-ref-body bible-ref-error" : "bible-ref-body";
  return `
<div class="bible-ref" data-block-uuid="${escapeHtml(blockUuid)}">
  <div class="bible-ref-header">
    <span class="bible-ref-label">${escapeHtml(label)}</span>
    <button type="button" class="bible-ref-edit" data-on-click="bibleRefEdit" data-uuid="${escapeHtml(blockUuid)}">Edit</button>
  </div>
  <div class="${bodyClass}">${bodyHtml}</div>
</div>`;
}

async function fetchRenderedVerse(ref: ResolvedReference): Promise<string> {
  const key = referenceCacheKey(ref);
  const cached = renderedVerseCache.get(key);
  if (cached) {
    logDebug("render cache hit", { key });
    return cached;
  }

  let pending = pendingVerseRenders.get(key);
  if (!pending) {
    pending = lookupBibleReferenceFromRef(ref).then((text) => {
      renderedVerseCache.set(key, text);
      return text;
    });
    pendingVerseRenders.set(key, pending);
    pending.finally(() => pendingVerseRenders.delete(key));
  }

  return pending;
}

function slotUi(
  key: string,
  slot: string,
  blockUuid: string,
  generation: number,
  template: string,
): void {
  if (slotRenderGeneration.get(blockUuid) !== generation) return;
  logseq.provideUI({
    key,
    slot,
    replace: true,
    template,
  });
}

async function renderBibleSlot(
  slot: string,
  blockUuid: string,
  ref: ResolvedReference,
): Promise<void> {
  const key = uiKey(blockUuid);
  const generation = (slotRenderGeneration.get(blockUuid) ?? 0) + 1;
  slotRenderGeneration.set(blockUuid, generation);

  slotUi(key, slot, blockUuid, generation, loadingTemplate(ref, blockUuid));

  try {
    const text = await fetchRenderedVerse(ref);
    slotUi(
      key,
      slot,
      blockUuid,
      generation,
      contentTemplate(ref, blockUuid, verseTextToHtml(text)),
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load verse";
    logDebug("render failed", { blockUuid, error: message });
    slotUi(
      key,
      slot,
      blockUuid,
      generation,
      contentTemplate(ref, blockUuid, escapeHtml(message), true),
    );
  }
}

export function setupBibleRenderer(): void {
  logseq.beforeunload(async () => {
    slotRenderGeneration.clear();
    renderedVerseCache.clear();
    pendingVerseRenders.clear();
  });

  logseq.provideStyle(`
    .bible-ref {
      margin: 0em 0;
      padding: 0em 0.6em;
      border-left: 3px solid var(--ls-quaternary-background-color, #597ef7);
      border-radius: 4px;
      background: var(--ls-secondary-background-color, rgba(0,0,0,.04));
    }
    .bible-ref-header {
      display: flex;
      align-items: center;
      gap: 0.0em;
      margin-bottom: 0em;
      font-size: 0.85em;
      opacity: 0.85;
      padding: 0; margin: 0;
    }
    .bible-ref-label { flex: 1; }
    .bible-ref-edit {
      font-size: 0.8em;
      padding: 0.1em 0.45em;
      cursor: pointer;
      border: 1px solid var(--ls-border-color, #ccc);
      border-radius: 3px;
      background: var(--ls-primary-background-color, #fff);
    }
    .bible-ref-body { line-height: 1.5; }
    .bible-ref-verse { margin: 0.35em 0; }
    .bible-ref-loading { font-style: italic; opacity: 0.7; }
    .bible-ref-error { color: var(--ls-error-color, #c92a2a); }
  `);

  logseq.provideModel({
    async bibleRefEdit({ dataset }: { dataset: { uuid?: string } }) {
      const uuid = dataset?.uuid;
      if (!uuid) return;

      const block = await logseq.Editor.getBlock(uuid);
      if (!block?.content) {
        logseq.UI.showMsg("Block not found.", "warning");
        return;
      }

      const ref = parseBibleMacroFromContent(block.content);
      if (!ref) {
        logseq.UI.showMsg("Not a bible-ref block.", "warning");
        return;
      }

      await logseq.Editor.updateBlock(uuid, buildBibleCommandLine(ref));
      await logseq.Editor.editBlock(uuid);
    },
  });

  logseq.App.onMacroRendererSlotted(({ slot, payload }) => {
    const [type, ...rest] = payload.arguments ?? [];
    if (type !== BIBLE_RENDERER) return;

    const ref = assertResolvedReference(parseBibleMacroArguments([type, ...rest]));
    const blockUuid = payload.uuid;

    logDebug("macro render slot", {
      blockUuid,
      ref: referenceCacheKey(ref),
    });

    void renderBibleSlot(slot, blockUuid, ref);
  });
}

/** Drop rendered-verse cache (chapter cache is separate). */
export function clearRenderedVerseCache(): void {
  renderedVerseCache.clear();
}
