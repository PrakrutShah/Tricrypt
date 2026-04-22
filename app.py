from flask import Flask, request, jsonify, send_file, make_response
from flask_cors import CORS
import io
import os
from tricrypt import encode_image_memory, decode_image_memory

app = Flask(__name__)
CORS(app)
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024

@app.errorhandler(413)
def request_entity_too_large(error):
    return jsonify({"error": "File size exceeds the 50MB limit."}), 413

MIMETYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".webp": "image/webp",
    ".tiff": "image/tiff",
    ".tif": "image/tiff",
}


@app.route("/")
def index():
    return jsonify({"status": "TriCrypt API is running"})


@app.route("/api/encode", methods=["POST"])
def api_encode():
    if "cover" not in request.files or "secret" not in request.files:
        return jsonify({"error": "Missing cover image or secret file"}), 400

    cover_file = request.files["cover"]
    secret_file = request.files["secret"]
    password = request.form.get("password")

    if not password:
        return jsonify({"error": "Password is required"}), 400

    if not cover_file.filename:
        return jsonify({"error": "No cover image selected"}), 400

    try:
        secret_bytes = secret_file.read()
        secret_filename = secret_file.filename or "secret"
        original_ext = os.path.splitext(cover_file.filename)[1].lower() or ".png"

        encoded_io, fmt = encode_image_memory(
            cover_file, secret_bytes, password, original_ext[1:], secret_filename
        )

        mimetype = MIMETYPES.get(f".{fmt.lower()}", "image/png")
        download_name = f"encoded_{os.path.splitext(secret_filename)[0]}.{fmt.lower()}"

        response = make_response(
            send_file(
                encoded_io,
                mimetype=mimetype,
                as_attachment=True,
                download_name=download_name,
            )
        )
        response.headers["X-Filename"] = download_name
        return response
    except MemoryError:
        return jsonify({"error": "The image is too large to process. Not enough memory."}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/decode", methods=["POST"])
def api_decode():
    if "encoded" not in request.files:
        return jsonify({"error": "Missing encoded image"}), 400

    encoded_file = request.files["encoded"]
    password = request.form.get("password")

    if not password:
        return jsonify({"error": "Password is required"}), 400

    try:
        secret_data, original_filename = decode_image_memory(encoded_file, password)
        output_io = io.BytesIO(secret_data)
        output_io.seek(0)

        ext = os.path.splitext(original_filename)[1].lower()
        mimetype = MIMETYPES.get(ext, "image/png")

        if not ext or ext not in MIMETYPES:
            original_filename = "decoded_secret.png"
            mimetype = "image/png"

        response = make_response(
            send_file(
                output_io,
                mimetype=mimetype,
                as_attachment=True,
                download_name=original_filename,
            )
        )
        response.headers["X-Filename"] = original_filename
        return response
    except MemoryError:
        return jsonify({"error": "The image is too large to process. Not enough memory."}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    print("[*] Starting TriCrypt API Server on port 5000...")
    app.run(debug=True, port=5000)
