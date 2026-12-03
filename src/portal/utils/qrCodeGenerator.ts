import { BoxLabelItem } from '../services/boxLabelPdfService';

/**
 * Pure TypeScript ISO-18004 QR Code matrix generator (Byte Mode, ECC Level L, Versions 1-6).
 * Produces crisp boolean[][] module grids suitable for SVG preview and jsPDF vector rects.
 */

interface QrVersionSpec {
  version: number;
  size: number;
  maxBytes: number;
  blocks: number;
  dataPerBlock: number;
  eccPerBlock: number;
  alignCenter: number | null;
}

const QR_VERSION_SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, maxBytes: 17, blocks: 1, dataPerBlock: 19, eccPerBlock: 7, alignCenter: null },
  { version: 2, size: 25, maxBytes: 32, blocks: 1, dataPerBlock: 34, eccPerBlock: 10, alignCenter: 18 },
  { version: 3, size: 29, maxBytes: 53, blocks: 1, dataPerBlock: 55, eccPerBlock: 15, alignCenter: 22 },
  { version: 4, size: 33, maxBytes: 78, blocks: 1, dataPerBlock: 80, eccPerBlock: 20, alignCenter: 26 },
  { version: 5, size: 37, maxBytes: 106, blocks: 1, dataPerBlock: 108, eccPerBlock: 26, alignCenter: 30 },
  { version: 6, size: 41, maxBytes: 134, blocks: 2, dataPerBlock: 68, eccPerBlock: 18, alignCenter: 34 }
];

// GF(256) arithmetic for QR Code Reed-Solomon (primitive polynomial 0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(degree: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
}

function computeRsEcc(data: Uint8Array, eccCount: number): Uint8Array {
  const gen = buildRsGenerator(eccCount);
  const rem = new Uint8Array(eccCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < eccCount - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[eccCount - 1] = gfMul(gen[eccCount], factor);
  }
  return rem;
}

function computeFormatBits(mask: number): number {
  // ECC Level L = 0b01
  const data = (0b01 << 3) | (mask & 0x07);
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeBytePayload(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const totalDataBytes = spec.blocks * spec.dataPerBlock;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator 0100 (Byte), 8-bit char count for v1-v9
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  // Terminator up to 4 zero bits
  const maxBits = totalDataBytes * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);

  // Align to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  // Pack codewords & pad alternating 0xEC, 0x11
  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i + b];
    }
    dataBytes.push(byte);
  }
  let padIdx = 0;
  while (dataBytes.length < totalDataBytes) {
    dataBytes.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  // Split into blocks, compute ECC, interleave
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = Uint8Array.from(
      dataBytes.slice(b * spec.dataPerBlock, (b + 1) * spec.dataPerBlock)
    );
    dataBlocks.push(slice);
    eccBlocks.push(computeRsEcc(slice, spec.eccPerBlock));
  }

  const finalBytes: number[] = [];
  for (let i = 0; i < spec.dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      finalBytes.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      finalBytes.push(eccBlocks[b][i]);
    }
  }
  return finalBytes;
}

function buildBaseMatrix(spec: QrVersionSpec): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const n = spec.size;
  const modules = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const isFunction = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    modules[r][c] = val;
    isFunction[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(r, c, inOuter && (onBorder || inInner));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment pattern for v2..v6
  if (spec.alignCenter !== null) {
    const ac = spec.alignCenter;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const onEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
        const center = dr === 0 && dc === 0;
        setFn(ac + dr, ac + dc, onEdge || center);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const dark = i % 2 === 0;
    if (!isFunction[6][i]) setFn(6, i, dark);
    if (!isFunction[i][6]) setFn(i, 6, dark);
  }

  // Dark module
  setFn(4 * spec.version + 9, 8, true);

  // Reserve format info zones
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8][i]) setFn(8, i, false);
    if (!isFunction[i][8]) setFn(i, 8, false);
    if (i < 8) {
      setFn(8, n - 1 - i, false);
      if (i < 7) setFn(n - 1 - i, 8, false);
    }
  }

  return { modules, isFunction };
}

function drawFormatBits(modules: boolean[][], n: number, mask: number) {
  const fmt = computeFormatBits(mask);
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    // Strip 1 (around top-left)
    if (i < 6) modules[8][i] = bit;
    else if (i === 6) modules[8][7] = bit;
    else if (i === 7) modules[8][8] = bit;
    else if (i === 8) modules[7][8] = bit;
    else modules[14 - i][8] = bit;

    // Strip 2 (bottom-left & top-right)
    if (i < 8) modules[8][n - 1 - i] = bit;
    else modules[n - 15 + i][8] = bit;
  }
}

function evaluatePenalty(m: boolean[][], n: number): number {
  let score = 0;
  // Rule 1: horizontal & vertical runs >= 5
  for (let r = 0; r < n; r++) {
    let runH = 1;
    let runV = 1;
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) {
        runH++;
        if (runH === 5) score += 3;
        else if (runH > 5) score += 1;
      } else {
        runH = 1;
      }
      if (m[c][r] === m[c - 1][r]) {
        runV++;
        if (runV === 5) score += 3;
        else if (runV > 5) score += 1;
      } else {
        runV = 1;
      }
    }
  }
  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const val = m[r][c];
      if (m[r][c + 1] === val && m[r + 1][c] === val && m[r + 1][c + 1] === val) {
        score += 3;
      }
    }
  }
  return score;
}

/**
 * Encodes UTF-8 string (up to 134 bytes) into a standard scannable QR matrix (`boolean[][]`).
 */
export function encodeQrMatrix(text: string): boolean[][] {
  const encoder = new TextEncoder();
  let bytes = encoder.encode(text);
  const spec = QR_VERSION_SPECS.find(s => bytes.length <= s.maxBytes) || QR_VERSION_SPECS[QR_VERSION_SPECS.length - 1];
  if (bytes.length > spec.maxBytes) {
    bytes = bytes.slice(0, spec.maxBytes);
  }

  const codewords = encodeBytePayload(bytes, spec);
  const { modules, isFunction } = buildBaseMatrix(spec);
  const n = spec.size;

  // Place data bits in zig-zag order
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? n - 1 - vert : vert;
        if (!isFunction[row][col]) {
          let dark = false;
          if (bitIdx < totalBits) {
            const cw = codewords[bitIdx >> 3];
            dark = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          modules[row][col] = dark;
        }
      }
    }
  }

  // Pick optimal mask pattern (0..7)
  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid = modules;

  const maskPredicate = (mask: number, r: number, c: number): boolean => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  for (let mask = 0; mask < 8; mask++) {
    const candidate = modules.map((row, r) =>
      row.map((val, c) => (isFunction[r][c] ? val : val !== maskPredicate(mask, r, c)))
    );
    drawFormatBits(candidate, n, mask);
    const penalty = evaluatePenalty(candidate, n);
    if (penalty < bestScore) {
      bestScore = penalty;
      bestMask = mask;
      bestGrid = candidate;
    }
  }

  void bestMask;
  return bestGrid;
}

/**
 * Formats compact human- & scanner-readable traceability string encoded inside each box QR.
 */
export function buildBoxQrPayload(box: BoxLabelItem): string {
  const clean = (val: string | undefined, max: number) =>
    (val || '-').replace(/[|\n\r]/g, ' ').trim().slice(0, max);
  return [
    box.boxSerialText,
    `WO:${clean(box.woNo, 14)}`,
    `PART:${clean(box.partCode, 18)}`,
    `QTY:${box.boxQty}/${box.totalLotQty}`,
    `BOX:${box.orderBoxIndex}/${box.totalOrderBoxes}`,
    `CLR:${clean(box.color, 18)}`,
    `BAT:${clean(box.paintBatch, 14)}`
  ].join('|');
}
