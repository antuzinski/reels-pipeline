import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../skill/reels-pipeline/scripts/make-cuts.mjs", import.meta.url));

function makeCuts(t, timings, ...options) {
  const directory = mkdtempSync(join(tmpdir(), "reels-cuts-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const input = join(directory, "words.json");
  const output = join(directory, "segments.json");
  writeFileSync(input, JSON.stringify(timings.map(([startMs, endMs]) => ({ text: "word", startMs, endMs }))));
  execFileSync(process.execPath, [script, input, output, ...options]);
  return JSON.parse(readFileSync(output, "utf8"));
}

test("a short phrase does not bring back a removed pause", (t) => {
  assert.deepEqual(makeCuts(t, [[100, 250], [2600, 3300]]), [
    { fromMs: 0, toMs: 370 },
    { fromMs: 2480, toMs: 3420 },
  ]);
});

test("padding respects explicit trim bounds", (t) => {
  assert.deepEqual(makeCuts(t, [[1000, 1500]], "--from", "1000", "--to", "1500"), [
    { fromMs: 1000, toMs: 1500 },
  ]);
});

test("oversized padding does not overlap adjacent segments", (t) => {
  assert.deepEqual(makeCuts(t, [[100, 250], [451, 600]], "--gap", "200", "--pad", "500"), [
    { fromMs: 0, toMs: 350 },
    { fromMs: 351, toMs: 1100 },
  ]);
});
