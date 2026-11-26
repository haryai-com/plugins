---
name: haryai
description: Picks the cheapest model that fits a job, quotes it and asks before spending, then makes it through HaryAI (one key for image, video and chat models, below their official prices). Use when the user or the project needs an image or a video (an app icon, a favicon, a social share card, a hero or product image, an illustration, a poster, a product demo or ad clip), wants an existing image edited, has a large batch of text work worth sending to a cheaper model (translating or summarising many files, tagging or extracting from data), or is writing code that calls an AI model API.
---

# HaryAI

This skill makes images and videos, and runs chat models, through HaryAI. Like a card that picks the best rate for each purchase, it chooses the cheapest model that does the job well, shows the price and what it saves against the official price, and spends nothing until the user says yes.

`scripts/haryai.mjs` does the work. It needs Node 18 or later and the key in `HARYAI_KEY`. If the key is missing, tell the user to get one on https://haryai.com/en/dashboard and set it in the environment; never ask them to paste it into the chat.

## 1. Read what's on sale

```sh
node <this skill>/scripts/haryai.mjs models [--kind image|video|chat]
```

It prints every model with its id, what it's best for, sizes or resolutions and its price. Models change: always read this list, never assume a model name from memory.

## 2. Choose the model

- Match the job to "best for", then take the cheapest model that fits at the size or length the job needs. Don't pay for 4K, 1080p or a stronger model the result won't use.
- Text in the image (a share card, a poster, a logo, UI) needs a model whose "best for" mentions readable text. Photoreal people or products: the one that mentions photoreal. Editing an existing image: the one that mentions editing.
- Video: draft on the cheaper, lower-resolution model first when the look isn't settled; make the final cut on the full model. A model with a note about fewer content limits is only for when the normal one refuses (for example a real person's face), since it costs more.
- Say the choice in one line, the way a rewards card would: what you'll use, why it fits, what it costs, what it saves.

## 3. Quote and ask

```sh
node <this skill>/scripts/haryai.mjs quote image --model <id> --size 2K --n 1 [--refs 1]
node <this skill>/scripts/haryai.mjs quote video --model <id> --seconds 5 --resolution 720p
node <this skill>/scripts/haryai.mjs quote chat  --model <id> --input-tokens 500000 --output-tokens 100000
```

Each prints one line: the job, about how much on HaryAI, the official price and the saving. For several items, quote each and add them up.

Then ask before running, and always put the cheaper way next to it when there is one (a smaller size, a draft on the cheaper model first, fewer variants), with its price. In Claude Code use the AskUserQuestion tool: the quote in the question, options "Go", the cheaper way and "Cancel". Elsewhere, show both prices and wait for a yes in text. Ask once per batch, not once per file. If the user says something like "don't ask under 10 cents", follow that for the rest of the session.

To check a request without spending, add `--dry-run`: it prints the quote and the exact request and sends nothing.

## 4. Make it

```sh
node <this skill>/scripts/haryai.mjs image --model <id> --prompt "..." --size 2K --aspect 16:9 [--n 2] [--ref photo.png] --out path/to/file.png
node <this skill>/scripts/haryai.mjs video --model <id> --prompt "..." --seconds 5 --resolution 720p --ratio 16:9 [--audio] [--first frame.png] [--last frame.png] [--ref image.png] --out path/to/dir
```

- `--ref` passes reference images (a photo to keep a person or product, or the image to edit). Each may add to the price; the quote counts them.
- A video is a task: the script waits for it and saves the mp4. If it stops, resume with `video --task <id>` instead of submitting again.
- A failed request isn't charged, and a failed video task (moderation included) is refunded: change the prompt or the image and try again. "Balance too low" means the user needs to top up on https://haryai.com/en/dashboard.

## 5. Finish the job

- Save files where the project needs them, under clear names, and open or show them.
- Report what was made, the files and the cost from the quote with the saving.
- For project assets (icons, favicons, share cards, hero and product images, illustrations), read `references/assets.md` first: sizes, which job needs which kind of model, and how to cut and place the files.
- For video, read `references/video.md` first: settle the look on a still, write the prompt, chain clips.

## Chat models: batches and code

- A batch of text work (hundreds of files to translate, summarise, tag or extract from): quote it with `quote chat` from a token estimate (about 4 characters per token in English, 1.5 per token in Chinese), ask, then write a short script that sends the items to the cheapest chat model that fits, a few at a time, saving each result as it arrives so a stop can resume.
- Code that calls a model: HaryAI speaks the OpenAI and Anthropic formats. The base URL is the catalog's `apiBase` (`/v1` for OpenAI clients), the key comes from `HARYAI_KEY`, and the model id comes from `models`. Read the docs the catalog lists (`haryai.mjs models --json` or https://haryai.com/models.json) before writing the call.
