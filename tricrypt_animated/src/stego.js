/* stego.js
 *
 * LSB steganography engine for TriCrypt.
 * Fully client-side — matches the payload format from tricrypt.py
 * but embeds bits linearly (no block permutation, since AES-GCM
 * ciphertext is already indistinguishable from random).
 *
 * Payload format (matches tricrypt.py):
 *   [salt(16)] [enc_len(8)] [nonce(12)] [AES-GCM ciphertext]
 *
 * Ciphertext decrypts to:
 *   [fn_len(4)] [padded_fn(64)] [cover_hash(32)] [secret_data]
 */

import {
  deriveKey, encryptAESGCM, decryptAESGCM, sha256,
  SALT_SIZE, NONCE_SIZE, FN_SIZE, COVER_HASH_SIZE,
} from './crypto.js';

const HEADER_SIZE = SALT_SIZE + 8; // salt + enc_len (in bytes)
const HEADER_BITS = HEADER_SIZE * 8;

/* ---- bit-level helpers ---- */

function bytesToBits(bytes) {
  let bits = '';
  for (const byte of bytes) {
    bits += byte.toString(2).padStart(8, '0');
  }
  return bits;
}

function bitsToBytes(bits) {
  const len = Math.floor(bits.length / 8);
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

function writeUint32BE(value) {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setUint32(0, value, false);
  return new Uint8Array(buf);
}

function writeUint64BE(value) {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, BigInt(value), false);
  return new Uint8Array(buf);
}

function readUint32BE(bytes, offset) {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
}

/* ---- LSB slot helpers (RGBA pixels, only R/G/B channels used) ---- */

function embedBit(data, slot, bit) {
  const px = Math.floor(slot / 3);
  const ch = slot % 3;
  const idx = px * 4 + ch;
  data[idx] = (data[idx] & ~1) | (bit ? 1 : 0);
}

function getBit(data, slot) {
  const px = Math.floor(slot / 3);
  const ch = slot % 3;
  const idx = px * 4 + ch;
  return data[idx] & 1;
}

function totalSlots(width, height) {
  return width * height * 3; // only R, G, B — skip alpha
}

/* ===================================================================
 * ENCODE
 * =================================================================== */

/**
 * Encode a secret file into a cover image (client-side).
 *
 * @param {ImageData} coverImageData - pixel data from Canvas
 * @param {Uint8Array} coverFileData  - raw bytes of original cover file (for SHA-256)
 * @param {Uint8Array} secretBytes    - secret file content
 * @param {string}     secretFilename - original filename
 * @param {string}     password       - encryption password
 * @returns {Promise<ImageData>} modified ImageData with secret embedded
 */
export async function encodeStego(coverImageData, coverFileData, secretBytes, secretFilename, password) {
  const w = coverImageData.width;
  const h = coverImageData.height;
  const pixels = coverImageData.data;
  const slots = totalSlots(w, h);

  // 1. Generate salt and derive key
  const salt = crypto.getRandomValues(new Uint8Array(SALT_SIZE));
  const key = await deriveKey(password, salt);

  // 2. Build plaintext
  const fnBytes = new TextEncoder().encode(secretFilename);
  if (fnBytes.length > FN_SIZE) {
    throw new Error(`Filename too long (max ${FN_SIZE} bytes)`);
  }
  const paddedFn = new Uint8Array(FN_SIZE);
  paddedFn.set(fnBytes);

  const coverHash = await sha256(coverFileData);

  const fnLenBytes = writeUint32BE(fnBytes.length);
  const plaintext = new Uint8Array(
    fnLenBytes.length + paddedFn.length + coverHash.length + secretBytes.length
  );
  let offset = 0;
  plaintext.set(fnLenBytes, offset); offset += fnLenBytes.length;
  plaintext.set(paddedFn, offset);  offset += paddedFn.length;
  plaintext.set(coverHash, offset); offset += coverHash.length;
  plaintext.set(secretBytes, offset);

  // 3. Encrypt
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_SIZE));
  const ciphertext = await encryptAESGCM(key, nonce, plaintext);

  // 4. Build payload
  const encrypted = new Uint8Array(nonce.length + ciphertext.length);
  encrypted.set(nonce);
  encrypted.set(ciphertext, nonce.length);

  const encLen = encrypted.length;
  const payload = new Uint8Array(salt.length + 8 + encrypted.length);
  payload.set(salt);
  payload.set(writeUint64BE(encLen), salt.length);
  payload.set(encrypted, salt.length + 8);

  const payloadBits = bytesToBits(payload);
  const totalBits = payloadBits.length;

  if (totalBits > slots) {
    throw new Error('Cover image too small for the secret data.');
  }

  // 5. Embed bits linearly into LSBs of R, G, B channels
  for (let i = 0; i < totalBits; i++) {
    embedBit(pixels, i, parseInt(payloadBits[i]));
  }

  return coverImageData;
}

/* ===================================================================
 * DECODE
 * =================================================================== */

/**
 * Decode a secret file from an encoded image (client-side).
 *
 * @param {ImageData} encodedImageData - pixel data from Canvas
 * @param {string}    password         - encryption password
 * @returns {Promise<{secretData: Uint8Array, filename: string, coverHash: Uint8Array}>}
 */
export async function decodeStego(encodedImageData, password) {
  const w = encodedImageData.width;
  const h = encodedImageData.height;
  const pixels = encodedImageData.data;
  const slots = totalSlots(w, h);

  if (HEADER_BITS > slots) {
    throw new Error('Image too small to contain data.');
  }

  // 1. Extract header bits
  const headerBits = [];
  for (let i = 0; i < HEADER_BITS; i++) {
    headerBits.push(getBit(pixels, i));
  }
  const headerBytes = bitsToBytes(headerBits.join(''));

  const salt = headerBytes.slice(0, SALT_SIZE);
  const encLen = Number(new DataView(headerBytes.buffer, SALT_SIZE, 8).getBigUint64(0, false));

  const totalPayloadBits = (SALT_SIZE + 8 + encLen) * 8;
  if (totalPayloadBits > slots) {
    throw new Error('Image does not contain the full payload.');
  }

  // 2. Derive key
  const key = await deriveKey(password, salt);

  // 3. Extract encrypted payload
  const payloadBits = [];
  for (let i = HEADER_BITS; i < totalPayloadBits; i++) {
    payloadBits.push(getBit(pixels, i));
  }
  const encrypted = bitsToBytes(payloadBits.join(''));

  // 4. Decrypt
  const nonce = encrypted.slice(0, NONCE_SIZE);
  const ciphertext = encrypted.slice(NONCE_SIZE);

  let decrypted;
  try {
    decrypted = await decryptAESGCM(key, nonce, ciphertext);
  } catch {
    throw new Error('Incorrect password or corrupted data.');
  }

  // 5. Parse plaintext
  const fnLen = readUint32BE(decrypted, 0);
  const paddedFn = decrypted.slice(4, 4 + FN_SIZE);
  const coverHash = decrypted.slice(4 + FN_SIZE, 4 + FN_SIZE + COVER_HASH_SIZE);
  const secretData = decrypted.slice(4 + FN_SIZE + COVER_HASH_SIZE);

  const filename = new TextDecoder().decode(paddedFn.slice(0, fnLen));

  return { secretData, filename, coverHash };
}
