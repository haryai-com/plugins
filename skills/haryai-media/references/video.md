# Video

Read the model list first (`haryai.mjs models --kind video`): it gives each video model's resolutions, lengths and price per second.

## Ways to spend less on a clip

Which of these saves money depends on the job (SKILL.md, step 3); none is a rule.

- **A still first.** A still costs cents and a clip much more. When the look of a person, product or scene isn't settled, make the first frame as an image in the clip's ratio, get a yes on it, then make the video with `--first <that image>` (`--last` works the same way). When the look is already settled, skip it.
- **Draft mode.** On a model that has it, `--draft` makes a 480p draft of the real model at the 480p price, and `--final <task id>` turns the one the user picks into the 1080p final. Unlike a cheaper model, the draft shows the model's own look. It doesn't make the final cheaper; it makes the takes the user rejects cheaper, so it's worth it when a shot may take several tries.
- **A cheaper draft.** The cheaper video model at a low resolution shows motion and timing for a fraction of the price. It's worth it when those are in doubt; it won't show how the full model renders the look, so it doesn't replace a final.
- **Shorter clips.** Price is per second: make the length the use needs, and chain short clips (below) rather than redo a long one.
- **The right resolution.** 720p fits most screens and posts; 1080p only when the use needs it.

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
