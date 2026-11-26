# Video

Read the model list first (`haryai.mjs models --kind video`): it gives each video model's resolutions, lengths and price per second.

## Settle the look on a still first

A still costs cents and a clip costs much more. When the look matters (a person, a product, a set scene), make the first frame as an image in the clip's ratio, show it, ask "use this frame / try again / skip", then make the video with `--first <that image>`. A last frame works the same way with `--last`.

## Cheapest path to a good clip

1. Draft on the cheaper video model at its lowest resolution and the shortest length that shows the idea.
2. Show it and ask before the final cut.
3. Make the final on the full model at the resolution the user needs (720p for most screens, 1080p only when asked).

Lengths run from the catalog's minimum to its maximum seconds. Phones: `--ratio 9:16`.

## Writing the prompt

- Subject, action, setting, camera, light, style, in plain sentences. One clear action per clip.
- Spoken lines go in quotes and need `--audio`; they're spoken with lip sync.
- Several shots in one clip: number them ("Shot 1: … Shot 2: …").
- With `--first` (and `--last`), describe only what happens next, not the image itself.
- With `--ref`, say "the woman from the reference image" and write the new scene. Use either frames or references in one task, not both.
- Don't ask the model to write on-screen text; add captions afterwards.

## Clips that continue

To make clip 2 start where clip 1 ends, take clip 1's last frame and use it as clip 2's first:

```sh
ffmpeg -sseof -0.1 -i clip1.mp4 -frames:v 1 -update 1 clip1-last.png
```

## After

Tell the user the file path and open it (`open` on macOS, `xdg-open` on Linux, `start` on Windows). The download link lasts 24 hours; the script has already saved the file.
