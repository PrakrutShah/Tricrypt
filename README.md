Here's the content in standard GitHub repo style:

---

# TriCrypt

A steganography tool that hides encrypted files inside images using LSB substitution with AES-128-PBKDF2 encryption.

## Features

- **Encode** — Hide any file inside a PNG/BMP/TIFF image with password-based encryption
- **Decode** — Extract the hidden file using the correct password
- **PBKDF2 key stretching** — 600,000 iterations to slow brute-force attacks
- **Drag-and-drop UI** — Modern React frontend with real-time validation
- **Rate-limited API** — Flask endpoints protected against abuse
- **Image type validation** — Magic byte verification rejects invalid uploads

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11, Flask, Flask-Limiter, Flask-CORS |
| Crypto | cryptography (Fernet/AES-128-CBC), PBKDF2-HMAC-SHA256 |
| Image | Pillow (PIL) |
| Frontend | React 18, Vite 5, lucide-react |
| Auth | Password-derived key, no storage |

## Quick Start

```bash
# Backend
pip install -r requirements.txt
python app.py                    # http://localhost:5000

# Frontend
cd tricrypt_animated
npm install
npm run dev                      # http://localhost:5173
```

Or double-click `start.bat` on Windows to launch both.

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/` | Health check |
| POST | `/api/encode` | Upload cover image + secret file + password → returns encoded image |
| POST | `/api/decode` | Upload encoded image + password → returns extracted file |

### Encode

```http
POST /api/encode
Content-Type: multipart/form-data

cover:   <image file>
secret:  <any file>
password: "your-password"
```

Returns the encoded image as a file download with `X-Filename` header.

### Decode

```http
POST /api/decode
Content-Type: multipart/form-data

encoded: <image file>
password: "your-password"
```

Returns the extracted file as a download.

## Architecture

```
app.py              ← Flask HTTP server, validation, rate limiting
tricrypt.py         ← Core: key derivation, encrypt/decrypt, LSB embed/extract
tricrypt_animated/  ← React SPA (Vite)
  └── src/App.jsx   ← Encode/Decode components with drag-and-drop
```

### LSB Steganography

The engine modifies only the least significant bit of each RGB channel per pixel. Each pixel stores 3 bits. A 1000×1000 image can hold ~375 KB of encrypted payload. Changes are imperceptible to the human eye.

### Encryption

- Key derivation: PBKDF2-HMAC-SHA256, 600K iterations, 16-byte salt
- Cipher: Fernet (AES-128-CBC with HMAC-SHA256 authentication)
- Payload structure: `[8-byte length][encrypted: [4-byte filename len][filename][file data]]`

## Limitations

- Lossless output only (PNG/BMP/TIFF). JPEG re-compression destroys LSB data
- Payload limited to ~25% of cover image dimensions (practical ceiling)
- No anti-tampering verification on encoded images
- HTTP only — not suitable for production deployment without a reverse proxy

## Dependencies

```
Pillow>=10.2.0
cryptography>=41.0.0
Flask>=3.0.0
flask-cors>=4.0.0
flask-limiter>=3.5.0
python-dotenv>=1.0.0
```

## License

MIT
