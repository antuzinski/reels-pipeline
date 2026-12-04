# Render a synthetic Reel

In the Remotion project, copy `examples/smoke/entry.tsx` into `src/reels-smoke.tsx`. Set up the components and local fonts from the install guide. The fixture uses two short segments, Cyrillic captions, and a generated clip.

```sh
ffmpeg -f lavfi -i color=blue:s=360x640:r=30 -f lavfi -i sine=frequency=440:sample_rate=48000 -t 2 -c:v libx264 -pix_fmt yuv420p -c:a aac public/reels-smoke.mp4
npx remotion render src/reels-smoke.tsx ReelsSmoke out/reels-smoke.mp4
ffprobe -v error -show_entries stream=codec_type,width,height -show_entries format=duration out/reels-smoke.mp4
```

Expect a 1080×1920 video stream, an audio stream, and approximately 1.2 seconds of output. Review the two captioned segments. Rendering this fixture needs no Google Fonts connection, Whisper download or user footage.
