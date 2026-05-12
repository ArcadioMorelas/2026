import CryptoJS from "crypto-js";

const B32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function isValidBase32(input: string): boolean {
  const clean = input.toUpperCase().replace(/\s+/g, "").replace(/=+$/, "");
  if (clean.length === 0) return false;
  return /^[A-Z2-7]+$/.test(clean);
}

function base32ToBytes(base32: string): Uint8Array {
  const clean = base32.toUpperCase().replace(/\s+/g, "").replace(/=+$/, "");
  if (!/^[A-Z2-7]+$/.test(clean)) {
    throw new Error("Niepoprawny format Base32 (dozwolone: A-Z i 2-7).");
  }
  let bits = "";
  for (const c of clean) {
    const v = B32_ALPHABET.indexOf(c);
    bits += v.toString(2).padStart(5, "0");
  }
  const byteLen = Math.floor(bits.length / 8);
  const out = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    out[i] = parseInt(bits.substr(i * 8, 8), 2);
  }
  return out;
}

function bytesToWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  const words: number[] = [];
  for (let i = 0; i < bytes.length; i += 4) {
    words.push(
      ((bytes[i] || 0) << 24) |
        ((bytes[i + 1] || 0) << 16) |
        ((bytes[i + 2] || 0) << 8) |
        (bytes[i + 3] || 0)
    );
  }
  return CryptoJS.lib.WordArray.create(words, bytes.length);
}

/** TOTP RFC 6238 — SHA1, 6 cyfr, krok 30s */
export function generateTOTP(secretBase32: string, timestampMs: number = Date.now()): string {
  const key = base32ToBytes(secretBase32);
  let counter = Math.floor(timestampMs / 1000 / 30);

  // big-endian 8-byte counter (JS-safe: < 2^53)
  const counterBytes = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    counterBytes[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }

  const hmac = CryptoJS.HmacSHA1(bytesToWordArray(counterBytes), bytesToWordArray(key));
  const hex = hmac.toString(CryptoJS.enc.Hex);
  const macBytes = new Uint8Array((hex.match(/.{2}/g) || []).map((b) => parseInt(b, 16)));

  const offset = macBytes[19] & 0x0f;
  const bin =
    ((macBytes[offset] & 0x7f) << 24) |
    ((macBytes[offset + 1] & 0xff) << 16) |
    ((macBytes[offset + 2] & 0xff) << 8) |
    (macBytes[offset + 3] & 0xff);

  return (bin % 1_000_000).toString().padStart(6, "0");
}

/** Sekundy pozostałe do końca aktualnego okna 30s */
export function secondsRemaining(timestampMs: number = Date.now()): number {
  return 30 - Math.floor((timestampMs / 1000) % 30);
}
