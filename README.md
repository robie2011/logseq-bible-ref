# Logseq Bible Reference

Logseq plugin that handles the slash command **`/bible`** with three arguments (book, chapter, verse). It calls an async lookup function and replaces the block content with the result.

Current lookup is a **dummy** implementation that always returns `hello world`. Replace `lookupBibleReference` in [`src/bible.ts`](src/bible.ts) with your real API.

## Usage

In any block, type:

```text
/bible Genesis 1 1
```

Then either:

- Press **Enter** (detected via editor input hook), or
- Open the slash menu, choose **bible**, or
- Run command palette: **Bible: lookup reference in current block**

The block content becomes the lookup result (today: `hello world`).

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
| `src/index.ts` | Plugin entry: slash command, Enter hook, command palette |
| `src/bible.ts` | Parse `/bible` args and `lookupBibleReference()` |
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
