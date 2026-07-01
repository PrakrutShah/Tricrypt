import os, io, ssl, random, time, datetime
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from dotenv import load_dotenv
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization
from tricrypt import encode_image_memory, decode_image_memory, is_strong_password

load_dotenv()

app = Flask(__name__)
CORS(app)
app.config["MAX_CONTENT_LENGTH"] = int(os.getenv("MAX_FILE_SIZE_MB", 50)) * 1024 * 1024

limiter = Limiter(get_remote_address, app=app, default_limits=["200 per day", "50 per hour"])

AUTH_TOKEN = os.getenv("AUTH_TOKEN", "").strip()
CERTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".certs")

MIMETYPES = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".gif": "image/gif", ".bmp": "image/bmp", ".webp": "image/webp",
    ".tiff": "image/tiff", ".tif": "image/tiff",
}

IMAGE_SIGS = {
    b"\x89PNG\r\n\x1a\n": ".png", b"\xff\xd8\xff": ".jpg",
    b"GIF87a": ".gif", b"GIF89a": ".gif", b"BM": ".bmp",
    b"RIFF": ".webp",
}

def detect_image_type(data):
    for sig, ext in IMAGE_SIGS.items():
        if data.startswith(sig):
            return ext
    if data[:2] in (b"II", b"MM"):
        return ".tiff"
    return None

def generate_self_signed_cert():
    os.makedirs(CERTS_DIR, exist_ok=True)
    cert_path = os.path.join(CERTS_DIR, "cert.pem")
    key_path = os.path.join(CERTS_DIR, "key.pem")
    if os.path.exists(cert_path) and os.path.exists(key_path):
        return cert_path, key_path
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name([
        x509.NameAttribute(NameOID.COUNTRY_NAME, "US"),
        x509.NameAttribute(NameOID.STATE_OR_PROVINCE_NAME, "CA"),
        x509.NameAttribute(NameOID.COMMON_NAME, "localhost"),
    ])
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject).issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(datetime.datetime.utcnow())
        .not_valid_after(datetime.datetime.utcnow() + datetime.timedelta(days=365))
        .add_extension(x509.SubjectAlternativeName([x509.DNSName("localhost")]), critical=False)
        .sign(key, hashes.SHA256())
    )
    with open(cert_path, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))
    with open(key_path, "wb") as f:
        f.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption()))
    return cert_path, key_path

@app.before_request
def check_auth():
    if not AUTH_TOKEN:
        return
    if request.path == "/":
        return
    auth = request.headers.get("Authorization", "")
    if auth != f"Bearer {AUTH_TOKEN}":
        return jsonify({"error": "Unauthorized"}), 401

@app.after_request
def strip_headers(response):
    response.headers.pop("Server", None)
    return response

@app.errorhandler(413)
def too_large(e):
    return jsonify({"error": "File too large"}), 413

@app.errorhandler(429)
def rate_limit(e):
    return jsonify({"error": "Rate limit exceeded"}), 429

@app.route("/")
def index():
    return jsonify({"status": "TriCrypt API running", "https": True})

@app.route("/api/encode", methods=["POST"])
@limiter.limit("10 per minute")
def api_encode():
    time.sleep(random.uniform(0.1, 0.5))

    if "cover" not in request.files or "secret" not in request.files:
        return jsonify({"error": "Missing cover image or secret file"}), 400

    cover_file = request.files["cover"]
    secret_file = request.files["secret"]
    password = request.form.get("password", "").strip()

    if not password or not cover_file.filename:
        return jsonify({"error": "Missing required fields"}), 400

    strong, reasons = is_strong_password(password)
    if not strong:
        return jsonify({"error": f"Weak password — include {', '.join(reasons)}"}), 400

    cover_data = cover_file.read()
    if not detect_image_type(cover_data):
        return jsonify({"error": "Invalid image file"}), 400

    try:
        secret_bytes = secret_file.read()
        secret_filename = secret_file.filename or "secret"
        ext = os.path.splitext(cover_file.filename)[1].lower() or ".png"
        encoded_io, fmt = encode_image_memory(io.BytesIO(cover_data), secret_bytes, password, ext[1:], secret_filename)
        name = f"encoded_{os.path.splitext(secret_filename)[0]}.{fmt.lower()}"
        resp = send_file(encoded_io, mimetype=MIMETYPES.get(f".{fmt.lower()}", "image/png"), as_attachment=True, download_name=name)
        resp.headers["X-Filename"] = name
        return resp
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/decode", methods=["POST"])
@limiter.limit("10 per minute")
def api_decode():
    time.sleep(random.uniform(0.1, 0.5))

    if "encoded" not in request.files:
        return jsonify({"error": "Missing encoded image"}), 400

    password = request.form.get("password", "").strip()
    if not password:
        return jsonify({"error": "Password required"}), 400

    try:
        secret_data, original_filename, cover_hash = decode_image_memory(request.files["encoded"], password)
        out = io.BytesIO(secret_data)
        out.seek(0)
        ext = os.path.splitext(original_filename)[1].lower()
        mime = MIMETYPES.get(ext, "application/octet-stream")
        if not ext or ext not in MIMETYPES:
            original_filename = "decoded_secret"
            mime = "application/octet-stream"
        resp = send_file(out, mimetype=mime, as_attachment=True, download_name=original_filename)
        resp.headers["X-Filename"] = original_filename
        resp.headers["X-Cover-Hash"] = cover_hash.hex()
        return resp
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "0") == "1"
    use_https = os.getenv("USE_HTTPS", "1") == "1"

    if use_https:
        cert_path, key_path = generate_self_signed_cert()
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(cert_path, key_path)
        print(f"[*] Starting TriCrypt API on https://localhost:{port}")
        app.run(debug=debug, port=port, ssl_context=ctx)
    else:
        print(f"[*] Starting TriCrypt API on http://localhost:{port}")
        app.run(debug=debug, port=port)
