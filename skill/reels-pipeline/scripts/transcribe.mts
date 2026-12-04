// Usage: node scripts/transcribe.mts <video> <out.json> [language=russian] [--cpu]
// Uses Whisper locally; word-level timestamps are relative to the source file.
import { registerMediabunnyServer } from "@mediabunny/server";
import {
  ALL_FORMATS,
  Conversion,
  FilePathSource,
  Input,
  NullTarget,
  Output,
  WavOutputFormat,
} from "mediabunny";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const [src, out, language = "russian"] = args.filter((arg) => arg !== "--cpu");
if (!src || !out) throw new Error("usage: transcribe.mts <video> <out.json> [language] [--cpu]");
const sampleRate = 16000; // Whisper expects mono 16 kHz PCM.

registerMediabunnyServer();

type WaveformChunk = {
  startFrame: number;
  waveform: Float32Array;
};
const chunks: WaveformChunk[] = [];

using input = new Input({
  formats: ALL_FORMATS,
  source: new FilePathSource(src),
});
const audioTrack = await input.getPrimaryAudioTrack();
if (audioTrack === null) {
  throw new Error("The media does not contain an audio track.");
}

const conversion = await Conversion.init({
  input,
  output: new Output({
    format: new WavOutputFormat(),
    target: new NullTarget(),
  }),
  video: { discard: true },
  audio: (track) => {
    if (track.id !== audioTrack.id) {
      return { discard: true };
    }

    return {
      codec: "pcm-f32",
      forceTranscode: true,
      numberOfChannels: 1,
      sampleFormat: "f32",
      sampleRate: sampleRate,
      process: (sample) => {
        const waveform = new Float32Array(
          sample.allocationSize({ format: "f32", planeIndex: 0 }) /
            Float32Array.BYTES_PER_ELEMENT,
        );
        sample.copyTo(waveform, { format: "f32", planeIndex: 0 });
        chunks.push({
          startFrame: Math.round(sample.timestamp * sampleRate),
          waveform,
        });
        return sample;
      },
    };
  },
});

if (!conversion.isValid) {
  throw new Error("The audio track cannot be decoded.");
}

await conversion.execute();

const waveformLength = chunks.reduce(
  (max, chunk) => Math.max(max, chunk.startFrame + chunk.waveform.length),
  0,
);
const channelWaveform = new Float32Array(waveformLength);
for (const chunk of chunks) {
  const destinationStart = Math.max(0, chunk.startFrame);
  const sourceStart = Math.max(0, -chunk.startFrame);
  const availableLength = Math.min(
    chunk.waveform.length - sourceStart,
    channelWaveform.length - destinationStart,
  );

  if (availableLength > 0) {
    channelWaveform.set(
      chunk.waveform.subarray(sourceStart, sourceStart + availableLength),
      destinationStart,
    );
  }
}

async function transcribeOnGpu() {
  const { canUseWhisperWebGpu, downloadWhisperModel, loadWhisperModel, toCaptions, transcribe } =
    await import("@remotion/whisper-webgpu");
  const support = await canUseWhisperWebGpu();
  if (!support.supported) throw new Error(`${support.detailedReason}. Re-run with --cpu.`);
  const model = "large-v3-turbo";
  await downloadWhisperModel({ model });
  await using modelHandle = await loadWhisperModel({ model });
  const transcription = await transcribe({ channelWaveform, model, language });
  void modelHandle; // kept alive through transcribe()
  return toCaptions({ whisperWebGpuOutput: transcription }).captions;
}

async function transcribeOnCpu() {
  const { pipeline } = await import("@huggingface/transformers");
  const recognize = await pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
    device: "cpu",
    dtype: "q8",
  });
  try {
    const result = await recognize(channelWaveform, {
      language,
      task: "transcribe",
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    const chunks: { text: string; timestamp: [number, number | null] }[] =
      (Array.isArray(result) ? result[0] : result)?.chunks ?? [];
    return chunks.map(({ text, timestamp: [start, end] }, index) => {
      const startMs = Math.round(start * 1000);
      const endMs = Math.round((end ?? chunks[index + 1]?.timestamp[0] ?? waveformLength / sampleRate) * 1000);
      return { text: index === 0 || text.startsWith(" ") ? text : ` ${text}`, startMs, endMs, timestampMs: startMs, confidence: null };
    });
  } finally {
    await recognize.dispose();
  }
}

const captions = args.includes("--cpu") ? await transcribeOnCpu() : await transcribeOnGpu();

await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(captions, null, 2));
console.log(`Wrote ${captions.length} captions to ${out}`);
