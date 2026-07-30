/* crypto.js
 *
 * Browser-side crypto for TriCrypt.
 * - Argon2id key derivation via hash-wasm
 * - AES-256-GCM encrypt/decrypt via Web Crypto API
 * - SHA-256 hashing via Web Crypto API
 */

import { argon2id } from 'hash-wasm';

const ARGON2_TIME_COST = 2;
const ARGON2_MEMORY_COST = 19456; // KiB (19 MB)
const ARGON2_PARALLELISM = 1;
const KEY_LENGTH = 32; // 256 bits

/**
 * Derive a 32-byte key from a password and salt using Argon2id.
 * Matches tricrypt.py's _derive_key: data = b"enc" + password, salt, Argon2id.
 */
export async function deriveKey(password, salt) {
  const data = 'enc' + password;
  const key = await argon2id({
    password: data,
    salt: salt,
    parallelism: ARGON2_PARALLELISM,
    iterations: ARGON2_TIME_COST,
    memorySize: ARGON2_MEMORY_COST,
    hashLength: KEY_LENGTH,
    outputType: 'binary',
  });
  return key; // Uint8Array(32)
}

/**
 * Encrypt plaintext with AES-256-GCM.
 * @param {Uint8Array} key - 32-byte key
 * @param {Uint8Array} nonce - 12-byte nonce
 * @param {Uint8Array} plaintext - data to encrypt
 * @returns {Promise<Uint8Array>} ciphertext (includes 16-byte GCM tag at the end)
 */
export async function encryptAESGCM(key, nonce, plaintext) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', key, { name: 'AES-GCM' }, false, ['encrypt']
  );
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    cryptoKey,
    plaintext
  );
  return new Uint8Array(encrypted);
}

/**
 * Decrypt ciphertext with AES-256-GCM.
 * @param {Uint8Array} key - 32-byte key
 * @param {Uint8Array} nonce - 12-byte nonce
 * @param {Uint8Array} ciphertext - includes 16-byte GCM tag at the end
 * @returns {Promise<Uint8Array>} decrypted plaintext
 */
export async function decryptAESGCM(key, nonce, ciphertext) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw', key, { name: 'AES-GCM' }, false, ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce },
    cryptoKey,
    ciphertext
  );
  return new Uint8Array(decrypted);
}

/**
 * Compute SHA-256 hash of data.
 * @param {ArrayBuffer|Uint8Array} data
 * @returns {Promise<Uint8Array>} 32-byte hash
 */
export async function sha256(data) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data));
}

// Export constants used by stego.js
export const SALT_SIZE = 16;
export const NONCE_SIZE = 12;
export const FN_SIZE = 64;
export const COVER_HASH_SIZE = 32;
