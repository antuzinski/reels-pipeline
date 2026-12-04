// Builds a cut list (segments to keep) from word-level captions.
// Remove retakes / off-topic words from the captions JSON first: the time holes they leave become cuts.
// Pauses longer than --gap are cut too; each segment keeps up to --pad of air around speech.
// --min marks segments for review without filling the gaps between them.
//
// Usage: node scripts/make-cuts.mjs <words.json> <segments.json> [--gap 450] [--pad 120] [--min 500] [--from ms] [--to ms]
// Output: [{ "fromMs": 24280, "toMs": 27120 }, ...] — times relative to the source file.
import { readFileSync, writeFileSync } from "node:fs";

const [src, out, ...rest] = process.argv.slice(2);
const opt = { gap: 450, pad: 120, min: 500, from: 0, to: Infinity };
for (let i = 0; i < rest.length; i += 2) {
  const name = rest[i].slice(2);
  const value = Number(rest[i + 1]);
  if (!rest[i].startsWith("--") || !Object.hasOwn(opt, name) || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`invalid cut option: ${rest[i]} ${rest[i + 1] ?? ""}`);
  }
  opt[name] = value;
}
if (opt.to <= opt.from) throw new Error("--to must be greater than --from");

const words = JSON.parse(readFileSync(src, "utf8"))
  .filter((w) => w.text.trim() && w.startMs >= opt.from && w.endMs <= opt.to)
  .sort((a, b) => a.startMs - b.startMs);
if (!words.length) throw new Error("no words in range");

const segments = [];
let start = words[0].startMs;
let end = words[0].endMs;
for (const w of words.slice(1)) {
  if (w.startMs - end > opt.gap) {
    segments.push({ fromMs: start, toMs: end });
    start = w.startMs;
  }
  end = Math.max(end, w.endMs);
}
segments.push({ fromMs: start, toMs: end });

// Keep gaps even when the requested padding is larger than half the threshold.
const innerPad = Math.min(opt.pad, Math.floor(opt.gap / 2));
const keptSegments = segments.map((segment, index) => ({
  fromMs: Math.max(opt.from, Math.floor(segment.fromMs) - (index === 0 ? opt.pad : innerPad)),
  toMs: Math.min(opt.to, Math.ceil(segment.toMs) + (index === segments.length - 1 ? opt.pad : innerPad)),
}));

writeFileSync(out, JSON.stringify(keptSegments, null, 2) + "\n");
const kept = keptSegments.reduce((sum, segment) => sum + segment.toMs - segment.fromMs, 0);
const span = keptSegments.at(-1).toMs - keptSegments[0].fromMs;
const short = keptSegments.filter((segment) => segment.toMs - segment.fromMs < opt.min).length;
console.log(`${keptSegments.length} segments, ${(kept / 1000).toFixed(1)} s kept of ${(span / 1000).toFixed(1)} s (${((1 - kept / span) * 100).toFixed(0)}% cut)`);
if (short) console.log(`Review ${short} segment(s) shorter than ${opt.min} ms.`);
