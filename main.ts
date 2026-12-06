// 6 December 2026 world news, one image — make.fun entry.
// Node 22, standard library only, no network. Places the verified
// entry.png beside this file into the output directory, byte for byte,
// and refuses anything that is not a whole 1024x1024 PNG under 1 MiB.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_BYTES = 1048576;
const SIDE = 1024;

function reject(reason: string): never {
  throw new Error(`entry.png rejected: ${reason}`);
}

// CRC-32 (IEEE) table, built once: used to verify every chunk's checksum,
// so a corrupted chunk cannot pass as a whole PNG.
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table.push(c >>> 0);
  }
  return table;
})();

function chunkCrc(buf: Buffer, start: number, length: number): number {
  let crc = 0xffffffff;
  for (let i = start; i < start + length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Walk every PNG chunk: the file must start with the PNG signature, its
// first chunk must be IHDR carrying 1024x1024, no chunk may run past the
// end of the file, and the last chunk must be IEND with nothing after it.
function inspectPng(buf: Buffer): void {
  if (buf.length > MAX_BYTES) {
    reject(`is ${buf.length} bytes, over the 1 MiB cap`);
  }
  if (buf.length < 8) {
    reject("is too short to be a PNG file");
  }
  for (let i = 0; i < PNG_MAGIC.length; i++) {
    if (buf[i] !== PNG_MAGIC[i]) {
      reject("does not start with the PNG signature");
    }
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let first = true;
  let closed = false;
  while (offset + 8 <= buf.length) {
    const chunkLen = buf.readUInt32BE(offset);
    const chunkType = buf.toString("ascii", offset + 4, offset + 8);
    if (offset + 12 + chunkLen > buf.length) {
      reject(`chunk ${chunkType} runs past the end of the file`);
    }
    const storedCrc = buf.readUInt32BE(offset + 8 + chunkLen);
    const actualCrc = chunkCrc(buf, offset + 4, 4 + chunkLen);
    if (storedCrc !== actualCrc) {
      reject(`chunk ${chunkType} fails its checksum`);
    }
    if (first) {
      if (chunkType !== "IHDR") {
        reject("first chunk is not IHDR");
      }
      if (chunkLen !== 13) {
        reject("IHDR chunk has the wrong length");
      }
      width = buf.readUInt32BE(offset + 8);
      height = buf.readUInt32BE(offset + 12);
      first = false;
    }
    if (chunkType === "IEND") {
      if (chunkLen !== 0) {
        reject("IEND chunk carries data");
      }
      closed = true;
      offset += 12;
      break;
    }
    offset += 12 + chunkLen;
  }
  if (first) {
    reject("has no chunks at all");
  }
  if (!closed) {
    reject("has no IEND chunk");
  }
  if (offset !== buf.length) {
    reject("has bytes after the IEND chunk");
  }
  if (width !== SIDE || height !== SIDE) {
    reject(`is ${width}x${height}, expected 1024x1024`);
  }
}

const folder = dirname(fileURLToPath(import.meta.url));
const source = join(folder, "entry.png");
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const target = join(outDir, "entry.png");

const bytes = readFileSync(source);
inspectPng(bytes);

mkdirSync(outDir, { recursive: true });
writeFileSync(target, bytes);

// Confirm the copy is identical, byte for byte.
const written = readFileSync(target);
if (!written.equals(bytes)) {
  reject("output copy differs from entry.png");
}
const digest = createHash("sha256").update(bytes).digest("hex");
console.log(`wrote ${target} (${bytes.length} bytes, 1024x1024, sha256 ${digest})`);
