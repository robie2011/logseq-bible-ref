# Logseq Bible Reference

Logseq plugin that handles the slash command **`/bible`** and fetches verses from the [wldeh/bible-api](https://github.com/wldeh/bible-api) CDN. The block stores a **`{{renderer :bible-ref, …}}` macro**; the verse is loaded when the block is rendered (with caching).

## Usage

In any block, type:

```text
/bible Genesis 1 1
/bible John 3 16
/bible John 3 16 18
/bible en-asv Psalm 23 1
```

Optional translation as the first argument:

- Full id: `en-kjv`, `de-luther1912` ([wldeh/bible-api](https://github.com/wldeh/bible-api) folder names in `data/translations/`)
- Two-letter language code: `en`, `de` (mapped in plugin settings)

If omitted, the **default translation** from plugin settings is used (`en-kjv` unless changed).

Use a range with `verse-verse` (`3 16-18`) or a fourth argument (`3 16 18`).

### Plugin settings

**Plugins → Logseq Bible Reference → Settings** (or the plugin gear icon):

| Setting | Purpose |
|---------|---------|
| **Default translation** | Used for `/bible John 3 16` (no translation token) |
| **English (en)** / **German (de)** | Maps `/bible en …` and `/bible de …` to a full translation id |

All translation fields use a dropdown of supported translations.

Then finish the line (conversion waits until you commit the block):

- Press **Enter**, or
- Click outside the block (blur / lose focus)

The `/bible` line is then replaced with a macro. While you are still typing, nothing is converted.

You can also open the slash menu and choose **bible** (inserts `/bible `), or run command palette: **Bible: insert macro from /bible line** (manual).

The block content becomes a macro, for example:

```text
{{renderer :bible-ref, en-kjv, john, 3, 16, 16}}
```

When rendered, the plugin shows **Loading…**, then the verse(s). Use **Edit** on the widget (or re-run `/bible …`) to change the reference.

### Command palette

| Command | Action |
|---------|--------|
| **Bible: insert macro from /bible line** | Convert `/bible …` in the current block to a macro |
| **Bible: bake verse into block (plain text)** | Replace macro with full verse text (for export) |
| **Bible: clear verse cache** | Clear chapter + render caches |

### Export note

Plain markdown export may still show `{{renderer :bible-ref, …}}` unless you **bake** the block first.

## Caching

Lookups cache **whole chapters** (not single verses), so `John 3:16` and `John 3:17` share one fetch.

| Layer | Location | Shared across |
|-------|----------|----------------|
| **Memory** | Plugin session | Same Logseq window until reload |
| **Graph assets** | `{graph}/assets/storages/logseq-bible-ref/chapters/…` | Other devices/clients that sync the same graph (Git, Logseq Sync, etc.) |

On a cache hit you will see `[logseq-bible-ref] cache hit (memory)` or `cache hit (graph)` in the console; misses call the CDN API once, then write to both layers.

To force a refresh: command palette → **Bible: clear verse cache**.

Plugin-only storage (`logseq.FileStorage`) is **not** used, because it stays on one machine and does not travel with the graph.

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ (20 recommended)
- [Logseq](https://logseq.com/) desktop app with **Developer mode** enabled

### Install dependencies

```bash
npm install
```

### Run the develop version in Logseq

1. Start the Vite dev server (enables hot reload):

   ```bash
   npm run dev
   ```

2. In Logseq: **Settings → Advanced → Developer mode** → enable.
3. **Plugins** → **Load unpacked plugin** → select this project folder (`logseq-bible-ref`, the directory that contains `package.json`).
4. Reload the plugin after code changes (or rely on HMR from `vite-plugin-logseq`).

For a production-like local test without the dev server:

```bash
npm run build
```

Then **Load unpacked plugin** again (Logseq reads `dist/index.html` from `package.json` → `logseq.main`).

### Project layout

| Path | Purpose |
|------|---------|
| `src/index.ts` | Slash command, Enter/blur commit hooks, command palette |
| `src/bibleRenderer.ts` | `onMacroRendererSlotted` UI (loading / verse / error) |
| `src/bibleMacro.ts` | Build / parse `{{renderer :bible-ref, …}}` |
| `src/bible.ts` | Parse `/bible` args and lookup helpers |
| `src/bibleService.ts` | `getBibleVerse()` — HTTP client for bible-api |
| `src/bibleCache.ts` | Chapter cache (memory + graph assets) |
| `data/bookIds.json` | USFM book IDs with English/German display names |
| `data/translations/*.books.json` | USFM → API folder name per translation |
| `src/bookIds.ts` | Resolve user input → USFM id only |
| `src/translation/wldehTranslationService.ts` | Fetch verses from wldeh/bible-api CDN |
| `package.json` | npm metadata and `logseq` plugin manifest |
| `dist/` | Build output (gitignored) |

## Publish to the Logseq plugin marketplace

Marketplace listing is managed in [logseq/marketplace](https://github.com/logseq/marketplace). Your plugin repo must ship **GitHub releases with a zip asset** (not only “Source code”).

### 1. Prepare the repository

- Clear **README** (this file): what the plugin does and how to use it.
- Add at least one **screenshot or GIF** showing the plugin in Logseq.
- Keep `@logseq/libs` reasonably up to date.
- Ensure [`.github/workflows/publish.yml`](.github/workflows/publish.yml) exists (builds on release and uploads `logseq-bible-ref.zip`).

### 2. Create a GitHub release

```bash
git tag v0.1.0
git push origin v0.1.0
```

On GitHub: **Releases → Draft a new release** → choose tag `v0.1.0` → **Publish release**.

The workflow will:

1. `npm ci` and `npm run build`
2. Zip `package.json`, `icon.svg`, and `dist/`
3. Attach `logseq-bible-ref.zip` to the release

Wait until the Action finishes and the zip appears on the release page.

### 3. Submit to the marketplace

1. Fork [logseq/marketplace](https://github.com/logseq/marketplace).
2. Create `packages/logseq-bible-ref/manifest.json`:

   ```json
   {
     "title": "Bible Reference",
     "description": "Slash command /bible with book, chapter, and verse lookup.",
     "author": "Your Name",
     "repo": "YOUR_GITHUB_USER/logseq-bible-ref",
     "icon": "",
     "effect": false
   }
   ```

   Set `repo` to `owner/repo` for this plugin’s GitHub repository.

3. Open a pull request to [logseq/marketplace](https://github.com/logseq/marketplace).

After merge, users can install the plugin from **Logseq → Marketplace**.

### Manual zip (optional)

If you need a zip without GitHub Actions:

```bash
npm run build
mkdir -p release && cp package.json icon.svg release/ && cp -r dist release/
cd release && zip -r ../logseq-bible-ref.zip .
```

## License

MIT
