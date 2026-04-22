import sys
import io
import base64
import hashlib
import os
import json
from PIL import Image
from cryptography.fernet import Fernet, InvalidToken


SUPPORTED_FORMATS = {".jpg", ".jpeg", ".png", ".bmp", ".gif", ".webp", ".tiff", ".tif"}


def get_fernet_key(password: str) -> bytes:
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


def encrypt_data(data: bytes, password: str) -> bytes:
    key = get_fernet_key(password)
    f = Fernet(key)
    return f.encrypt(data)


def decrypt_data(token: bytes, password: str) -> bytes:
    key = get_fernet_key(password)
    f = Fernet(key)
    return f.decrypt(token)


def encode_image_memory(
    cover_file,
    secret_bytes: bytes,
    password: str,
    output_format: str = "PNG",
    secret_filename: str = "secret",
) -> tuple:
    filename_bytes = secret_filename.encode("utf-8")
    filename_length = len(filename_bytes)
    filename_length_bytes = filename_length.to_bytes(4, byteorder="big")

    payload_with_meta = filename_length_bytes + filename_bytes + secret_bytes

    encrypted_bytes = encrypt_data(payload_with_meta, password)
    length = len(encrypted_bytes)
    length_bytes = length.to_bytes(8, byteorder="big")
    full_payload = length_bytes + encrypted_bytes
    bits = "".join([f"{byte:08b}" for byte in full_payload])

    cover_file.seek(0)
    cover_img = Image.open(cover_file).convert("RGB")

    width, height = cover_img.size
    total_bits_available = width * height * 3

    if len(bits) > total_bits_available:
        raise Exception("Cover image is too small to hold the secret data.")

    pixels = list(cover_img.getdata())
    encoded_pixels = []

    bit_idx = 0
    bits_len = len(bits)

    for pixel in pixels:
        r, g, b = pixel
        if bit_idx < bits_len:
            r = (r & ~1) | int(bits[bit_idx])
            bit_idx += 1
        if bit_idx < bits_len:
            g = (g & ~1) | int(bits[bit_idx])
            bit_idx += 1
        if bit_idx < bits_len:
            b = (b & ~1) | int(bits[bit_idx])
            bit_idx += 1
        encoded_pixels.append((r, g, b))

    encoded_img = Image.new("RGB", (width, height))
    encoded_img.putdata(encoded_pixels)

    safe_lossless_formats = ["PNG", "BMP", "TIFF"]
    save_format = output_format.upper()
    if save_format not in safe_lossless_formats:
        save_format = "PNG"

    output_io = io.BytesIO()
    encoded_img.save(output_io, format=save_format)
    output_io.seek(0)
    return output_io, save_format


def decode_image_memory(encoded_file, password: str) -> tuple:
    encoded_file.seek(0)
    encoded_img = Image.open(encoded_file).convert("RGB")

    pixels = list(encoded_img.getdata())
    extracted_bits = []
    for pixel in pixels:
        r, g, b = pixel
        extracted_bits.append(str(r & 1))
        extracted_bits.append(str(g & 1))
        extracted_bits.append(str(b & 1))

    all_bits = "".join(extracted_bits)
    if len(all_bits) < 64:
        raise Exception("Image too small to contain a length header.")

    length_str = all_bits[:64]
    try:
        payload_length = int(length_str, 2)
    except ValueError:
        raise Exception("Corrupt length header.")

    total_payload_bits = payload_length * 8
    total_required_bits = 64 + total_payload_bits

    if total_required_bits > len(all_bits):
        raise Exception("Image does not contain the full payload.")

    payload_bits_str = all_bits[64:total_required_bits]
    payload_bytes = bytearray()
    for i in range(0, len(payload_bits_str), 8):
        byte_str = payload_bits_str[i : i + 8]
        payload_bytes.append(int(byte_str, 2))

    encrypted_bytes = bytes(payload_bytes)

    try:
        decrypted_payload = decrypt_data(encrypted_bytes, password)
    except InvalidToken:
        raise Exception("Incorrect password or corrupted data.")

    filename_length = int.from_bytes(decrypted_payload[:4], byteorder="big")
    filename = decrypted_payload[4 : 4 + filename_length].decode("utf-8")
    secret_data = decrypted_payload[4 + filename_length :]

    return secret_data, filename
