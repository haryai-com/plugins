# HaryAI plugins for Claude Code and Codex

The `haryai` plugin lets Claude Code or Codex make images and videos, and run chat models, through [HaryAI](https://haryai.com/en?utm_source=github&utm_medium=readme&utm_campaign=plugins), where one API key covers image, video and chat models below their official prices.

It works like a rewards card that picks the best rate for each purchase. For every job it reads the models on sale, picks the cheapest one that does the job well, shows the price and what it saves against the official price, and spends nothing until you say yes.

## What it does

- **Project assets.** App icons and favicons, social share cards (Open Graph), hero and product images, illustrations and posters. It generates one master image per asset and cuts it locally into every size the project needs. Then it puts the files where the framework expects them (Next.js, Vite, Astro, iOS, Android, Chrome extensions).
- **Image edits.** It changes an existing image from a description, or keeps a person or a product from a reference photo.
- **Video.** It settles the look on a cheap still first, drafts on the cheaper video model, and makes the final cut only when you approve it.
- **Cheaper text work.** It quotes and runs large batches (translating, summarising, tagging many files) on a cheaper chat model.
- **Code that calls a model.** It writes code against HaryAI's OpenAI- and Anthropic-compatible API.

The plugin names no model. It reads the live list from [haryai.com/models.json](https://haryai.com/models.json), so new models and price changes reach it without an update.

## Install

Claude Code:

```
/plugin marketplace add haryai-com/plugins
/plugin install haryai@haryai
```

Codex:

```sh
codex plugin marketplace add haryai-com/plugins
codex plugin add haryai@haryai
```

Then set your key. You can get one on your [HaryAI account page](https://haryai.com/en/dashboard?utm_source=github&utm_medium=readme&utm_campaign=plugins); a verified new account comes with a small balance to try it.

```sh
export HARYAI_KEY=...
```

It needs Node 18 or later and has no other dependencies. To resize images it uses `sips` (macOS), ImageMagick or ffmpeg, whichever is installed.

## Use

Ask in plain words, for example:

- "This project needs an app icon with favicons and a share card for the home page."
- "Make a product photo of this mug on a marble counter" (with the mug's photo attached).
- "For the landing page hero, a 5 second clip of a barista pouring latte art."
- "Translate every file in docs/ into Japanese with a cheaper model. How much would it cost?"

The agent replies with its choice and a quote, for example *"Nano Banana 2.1 for both, 1K icon and 2K card: about $0.042 on HaryAI, $0.084 at the official price"*. It waits for your yes, then makes the files and places them.

## Develop without spending

`dev/mock-gateway.mjs` is a fake HaryAI gateway. Images come back as solid-colour PNGs of the requested size, and video tasks run through to a tiny mp4. It records every request in `dev/mock.log`.

```sh
node dev/mock-gateway.mjs
export HARYAI_BASE_URL=http://localhost:8787 HARYAI_KEY=mock HARYAI_POLL_SECONDS=1
claude --plugin-dir ./plugins/haryai     # or install it in Codex as above
```

Add `--dry-run` to any `haryai.mjs image` or `video` command to print the quote and the exact request without sending it.

## Layout

```
.claude-plugin/marketplace.json        Claude Code marketplace
.agents/plugins/marketplace.json       Codex marketplace
plugins/haryai/
  .claude-plugin/plugin.json           Claude Code manifest
  .codex-plugin/plugin.json            Codex manifest
  skills/haryai/SKILL.md               choose, quote, ask, make
  skills/haryai/scripts/haryai.mjs     models, quote, image, video
  skills/haryai/references/assets.md   sizes, kinds of model, where files go
  skills/haryai/references/video.md    stills first, prompts, chaining clips
dev/mock-gateway.mjs                   fake gateway for testing
```

## License

MIT. Run by JustOG, Inc. Questions: support@haryai.com
