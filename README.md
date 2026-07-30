# TriCrypt

A steganography tool that hides encrypted files inside images using LSB substitution with **AES-256-GCM** encryption and **Argon2id** key derivation. **All processing happens in your browser — no server required.**

## Features

- **Fully Offline** — Everything runs in the browser. Zero network requests.
- **Encode** — Hide any file inside a PNG image with password-based encryption
- **Decode** — Extract the hidden file using the correct password
- **Argon2id key stretching** — Memory-hard KDF (19MB, 2 passes) resists GPU/ASIC brute-force attacks
- **AES-256-GCM** — Authenticated encryption protecting confidentiality and integrity
- **Drag-and-drop UI** — Modern React frontend with real-time validation
- **Capacity meter** — Shows exactly how much data your cover image can hold

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 18, Vite 5 |
| Crypto | Web Crypto API (AES-256-GCM), hash-wasm (Argon2id) |
| Steganography | Canvas 2D pixel manipulation (Pillow-free) |
| Icons | lucide-react |
| **No backend required** | Everything runs client-side |

## Quick Start

```bash
cd tricrypt_animated
npm install
npm run dev          # Opens at http://localhost:5173
```

Or double-click `start.bat` on Windows.

## How It Works

### Encryption Pipeline

1. **Key derivation**: Argon2id (2 passes, 19MB memory) turns your password + a random salt into a 256-bit key
2. **Encryption**: AES-256-GCM encrypts the secret file with an authenticated cipher
3. **Embedding**: The encrypted payload is hidden in the least-significant bits (LSBs) of the cover image's RGB channels

### Payload Format

```
[16-byte salt][8-byte encrypted-length][12-byte nonce][AES-256-GCM ciphertext]
```

The ciphertext decrypts to:
```
[4-byte filename length][0-padded filename (64 bytes)][32-byte cover SHA-256][secret file data]
```

### LSB Steganography

The engine modifies only the least significant bit of each RGB channel (alpha channel is preserved). Each pixel stores 3 bits. A 1000x1000 image can hold ~366 KB of encrypted payload. Changes are imperceptible to the human eye.

### Capacity

Cover images must be saved in a **lossless format** (PNG, BMP). JPEG re-compression destroys LSB data. The frontend displays available capacity automatically.

## Architecture

```
tricrypt_animated/
  src/
    crypto.js         ← Argon2id + AES-256-GCM wrappers
    stego.js          ← LSB embed/extract (payload format)
    components/
      EncodeInterface.jsx   ← Encode tab (cover → encoded.png)
      DecodeInterface.jsx   ← Decode tab (encoded → secret file)
    App.jsx           ← Tab navigation, layout
    index.css         ← All styles
```

---

**Python backend (`app.py` + `tricrypt.py`)** is also included in this repository for users who prefer a server-based workflow. Run `pip install -r requirements.txt && python app.py` to start the API server on port 5000.

## Limitations

- Lossless output only (PNG). JPEG re-compression destroys LSB data
- Secret filename limited to 64 bytes
- Large cover images (>10MB) may take a moment to process due to Argon2id computation
