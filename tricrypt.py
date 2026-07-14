import os, io, hashlib, struct, random
from PIL import Image
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from argon2.low_level import hash_secret_raw, Type

ARGON2_TIME_COST = 2
ARGON2_MEMORY_COST = 19456
ARGON2_PARALLELISM = 1
SALT_SIZE = 16
NONCE_SIZE = 12
FN_SIZE = 64
COVER_HASH_SIZE = 32
BLOCK_SIZE = 64

def _derive_key(password, salt, context=b"enc"):
    data = context + password.encode("utf-8")
    return hash_secret_raw(data, salt, ARGON2_TIME_COST, ARGON2_MEMORY_COST, ARGON2_PARALLELISM, 32, Type.ID, version=19)

def _permuted_blocks(num_blocks, key):
    seed = hashlib.sha256(key).digest()
    rng = random.Random(seed)
    blocks = list(range(1, num_blocks))
    rng.shuffle(blocks)
    return blocks

def is_strong_password(password):
    reasons = []
    if len(password) < 8:
        reasons.append("at least 8 characters")
    if not any(c.isupper() for c in password):
        reasons.append("an uppercase letter")
    if not any(c.islower() for c in password):
        reasons.append("a lowercase letter")
    if not any(c.isdigit() for c in password):
        reasons.append("a digit")
    return (len(reasons) == 0, reasons)

def encode_image_memory(cover_file, secret_bytes, password, output_format="PNG", secret_filename="secret"):
    salt = os.urandom(SALT_SIZE)
    key = _derive_key(password, salt)

    fn_bytes = secret_filename.encode("utf-8")
    if len(fn_bytes) > FN_SIZE:
        raise Exception("Filename too long (max 64 bytes)")
    padded_fn = fn_bytes.ljust(FN_SIZE, b"\x00")

    cover_file.seek(0)
    cover_hash = hashlib.sha256(cover_file.read()).digest()

    plaintext = struct.pack(">I", len(fn_bytes)) + padded_fn + cover_hash + secret_bytes

    nonce = os.urandom(NONCE_SIZE)
    ct = AESGCM(key).encrypt(nonce, plaintext, None)
    encrypted = nonce + ct

    enc_len = len(encrypted)
    payload = salt + enc_len.to_bytes(8, "big") + encrypted
    payload_bits = "".join(f"{byte:08b}" for byte in payload)

    cover_file.seek(0)
    cover_img = Image.open(cover_file).convert("RGB")
    w, h = cover_img.size
    pixels = list(cover_img.getdata())

    total_slots = w * h * 3
    block_size_slots = BLOCK_SIZE * 3
    num_blocks = (total_slots + block_size_slots - 1) // block_size_slots

    HEADER_BITS = (SALT_SIZE + 8) * 8
    if len(payload_bits) > total_slots:
        raise Exception("Cover image too small for the secret data.")

    if num_blocks <= 1:
        emb_perm = []
    else:
        emb_perm = _permuted_blocks(num_blocks, key)

    def _embed_slot(slot, bit):
        px = slot // 3
        ch = slot % 3
        r, g, b = pixels[px]
        if ch == 0:
            r = (r & ~1) | int(bit)
        elif ch == 1:
            g = (g & ~1) | int(bit)
        else:
            b = (b & ~1) | int(bit)
        pixels[px] = (r, g, b)

    for slot in range(HEADER_BITS):
        _embed_slot(slot, payload_bits[slot])

    bit_idx = HEADER_BITS
    for block_id in emb_perm:
        if bit_idx >= len(payload_bits):
            break
        block_start = block_id * block_size_slots
        block_end = min(block_start + block_size_slots, total_slots)
        for slot in range(block_start, block_end):
            if bit_idx >= len(payload_bits):
                break
            _embed_slot(slot, payload_bits[bit_idx])
            bit_idx += 1

    save_format = output_format.upper()
    if save_format not in ["PNG", "BMP", "TIFF"]:
        save_format = "PNG"

    img = Image.new("RGB", (w, h))
    img.putdata(pixels)
    out = io.BytesIO()
    img.save(out, format=save_format)
    out.seek(0)
    return out, save_format

def decode_image_memory(encoded_file, password):
    encoded_file.seek(0)
    cover_img = Image.open(encoded_file).convert("RGB")
    w, h = cover_img.size
    pixels = list(cover_img.getdata())

    total_slots = w * h * 3
    block_size_slots = BLOCK_SIZE * 3
    num_blocks = (total_slots + block_size_slots - 1) // block_size_slots

    def _slot_bit(slot):
        px = slot // 3
        ch = slot % 3
        return str(pixels[px][ch] & 1)

    header_slots = (SALT_SIZE + 8) * 8
    if header_slots > total_slots:
        raise Exception("Image too small to contain data.")

    salt_bits = "".join(_slot_bit(i) for i in range(SALT_SIZE * 8))
    salt = bytearray()
    for i in range(0, len(salt_bits), 8):
        salt.append(int(salt_bits[i:i+8], 2))
    salt = bytes(salt)

    enclen_start = SALT_SIZE * 8
    enclen_bits = "".join(_slot_bit(i) for i in range(enclen_start, enclen_start + 64))
    enclen_bytes = bytearray()
    for i in range(0, 64, 8):
        enclen_bytes.append(int(enclen_bits[i:i+8], 2))
    payload_length = int.from_bytes(bytes(enclen_bytes), "big")

    total_payload_bits = (SALT_SIZE + 8 + payload_length) * 8
    if total_payload_bits > total_slots:
        raise Exception("Image does not contain the full payload.")

    key = _derive_key(password, salt)
    remaining_bits = total_payload_bits - (SALT_SIZE + 8) * 8

    header_only = num_blocks <= 1
    if not header_only:
        emb_perm = _permuted_blocks(num_blocks, key)

    bit_idx = 0
    remaining_bits_str = []

    if header_only:
        for slot in range(header_slots, total_payload_bits):
            remaining_bits_str.append(_slot_bit(slot))
    else:
        for block_id in emb_perm:
            if bit_idx >= remaining_bits:
                break
            block_start = block_id * block_size_slots
            block_end = min(block_start + block_size_slots, total_slots)
            for slot in range(block_start, block_end):
                if bit_idx >= remaining_bits:
                    break
                remaining_bits_str.append(_slot_bit(slot))
                bit_idx += 1

    all_bits = salt_bits + enclen_bits + "".join(remaining_bits_str)

    encrypted = bytearray()
    for i in range((SALT_SIZE + 8) * 8, len(all_bits), 8):
        encrypted.append(int(all_bits[i:i+8], 2))

    try:
        nonce = bytes(encrypted[:NONCE_SIZE])
        ct = bytes(encrypted[NONCE_SIZE:])
        decrypted = AESGCM(key).decrypt(nonce, ct, None)
    except Exception:
        raise Exception("Incorrect password or corrupted data.")

    fn_len = struct.unpack(">I", decrypted[:4])[0]
    padded_fn = decrypted[4:4+FN_SIZE]
    cover_hash = decrypted[4+FN_SIZE:4+FN_SIZE+COVER_HASH_SIZE]
    secret_data = decrypted[4+FN_SIZE+COVER_HASH_SIZE:]
    filename = padded_fn[:fn_len].decode("utf-8")

    return secret_data, filename, cover_hash
