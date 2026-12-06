// Sum up 6 December's world news in one image — make.fun entry.
// Node 22, stdlib only, no network. Copies the verified entry.png beside
// this file into the output directory, byte-for-byte, every run.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "entry.png");
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const target = join(outDir, "entry.png");

const buf = readFileSync(src);

// Refuse to run unless the source is a whole PNG, 1024x1024, <= 1 MiB.
// Also verify the first chunk is IHDR and the file ends with the IEND
// chunk, so a truncated or mislabelled file cannot pass as the entry image.
const IEND = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e ||
    buf[3] !== 0x47 || buf[4] !== 0x0d || buf[5] !== 0x0a || buf[6] !== 0x1a ||
    buf[7] !== 0x0a || buf[12] !== 0x49 || buf[13] !== 0x48 || buf[14] !== 0x44 ||
    buf[15] !== 0x52 || !buf.subarray(buf.length - 8).equals(IEND)) {
  throw new Error("entry.png is not a whole PNG file");
}
if (buf.length > 1048576) {
  throw new Error(`entry.png is ${buf.length} bytes, over the 1 MiB cap`);
}
const width = buf.readUInt32BE(16);
const height = buf.readUInt32BE(20);
if (width !== 1024 || height !== 1024) {
  throw new Error(`entry.png is ${width}x${height}, expected 1024x1024`);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(target, buf);

// Verify the copy byte-for-byte.
const copy = readFileSync(target);
if (!copy.equals(buf)) {
  throw new Error("output copy differs from entry.png");
}
const sha = createHash("sha256").update(buf).digest("hex");
console.log(`wrote ${target} (${buf.length} bytes, 1024x1024, sha256 ${sha})`);
