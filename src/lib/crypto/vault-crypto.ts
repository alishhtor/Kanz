import type { EncryptedPayload } from "@/types/kanz";

/**
 * محرك التشفير الشامل لتطبيق كنز (Kanz Zero-Knowledge Crypto Engine)
 * يستخدم Web Crypto API الأصلي (AES-256-GCM + PBKDF2-SHA256) بدون أي مكتبات خارجية.
 */

function getSubtle(): SubtleCrypto {
  if (typeof globalThis === "undefined" || !globalThis.crypto?.subtle) {
    throw new Error("Web Crypto API is unavailable in this environment (HTTPS required).");
  }
  return globalThis.crypto.subtle;
}

function getRandomValues(arr: Uint8Array): Uint8Array {
  if (typeof globalThis === "undefined" || !globalThis.crypto?.getRandomValues) {
    throw new Error("Secure random generator is unavailable.");
  }
  return globalThis.crypto.getRandomValues(arr);
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  return base64ToBytes(padded);
}

/**
 * توليد رمز عشوائي آمن غير قابل للتخمين (يُستخدم لرموز الروابط الحية)
 */
export function generateSecureToken(byteLength = 18): string {
  const bytes = getRandomValues(new Uint8Array(byteLength));
  return bytesToBase64Url(bytes);
}

/**
 * توليد مفتاح تشفير متماثل AES-256-GCM
 */
export async function generateAesKey(): Promise<CryptoKey> {
  return getSubtle().generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportKeyToJwk(key: CryptoKey): Promise<JsonWebKey> {
  return getSubtle().exportKey("jwk", key);
}

export async function importKeyFromJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return getSubtle().importKey(
    "jwk",
    jwk,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * تصدير مفتاح مشاركة الرابط إلى صيغة Base64URL مختصرة توضع في #k=...
 */
export async function exportKeyToBase64Url(key: CryptoKey): Promise<string> {
  const raw = await getSubtle().exportKey("raw", key);
  return bytesToBase64Url(new Uint8Array(raw));
}

export async function importKeyFromBase64Url(keyB64Url: string): Promise<CryptoKey> {
  const raw = base64UrlToBytes(keyB64Url);
  if (raw.byteLength !== 32) {
    throw new Error("Invalid AES-256 key length.");
  }
  return getSubtle().importKey(
    "raw",
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * تشفير أي كائن JSON بـ AES-256-GCM مع IV عشوائي جديد 96-bit لكل عملية
 */
export async function encryptJson<T>(key: CryptoKey, payload: T): Promise<EncryptedPayload> {
  const iv = getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuffer = await getSubtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    encoded
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    iv: bytesToBase64(iv),
    version: 1,
  };
}

/**
 * فك تشفير Payload بـ AES-256-GCM (يفشل تلقائياً عند أي تلاعب بالبيانات أو خطأ بالمفتاح)
 */
export async function decryptJson<T>(
  key: CryptoKey,
  ciphertext: string,
  iv: string
): Promise<T> {
  const cipherBytes = base64ToBytes(ciphertext);
  const ivBytes = base64ToBytes(iv);
  const decryptedBuffer = await getSubtle().decrypt(
    { name: "AES-GCM", iv: ivBytes as BufferSource },
    key,
    cipherBytes as BufferSource
  );
  const text = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(text) as T;
}

/**
 * استخراج مفتاح المشاركة من URL Hash (#k=...) دون إرساله للخادم أبداً
 */
export function extractShareKeyFromHash(hash: string): string | null {
  const cleaned = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  return params.get("k") || (cleaned.length >= 40 && !cleaned.includes("=") ? cleaned : null);
}

/**
 * تجزئة رمز قفل التطبيق (PIN) باستخدام PBKDF2-SHA256
 */
export async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSalt ? base64ToBytes(existingSalt) : getRandomValues(new Uint8Array(16));
  const baseKey = await getSubtle().importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await getSubtle().deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes as BufferSource,
      iterations: 150_000,
      hash: "SHA-256",
    },
    baseKey,
    256
  );
  return {
    hash: bytesToBase64(new Uint8Array(derived)),
    salt: bytesToBase64(saltBytes),
  };
}

export async function verifyPin(pin: string, storedHash: string, storedSalt: string): Promise<boolean> {
  const { hash } = await hashPin(pin, storedSalt);
  if (hash.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) {
    diff |= hash.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

const LOCAL_MASTER_KEY_STORAGE = "kanz_vault_master_jwk_v1";

/**
 * تحميل أو إنشاء مفتاح الخزنة الرئيسي محلياً (ويُزامن لاحقاً مع Google Drive appDataFolder)
 */
export async function getOrCreateLocalMasterKey(): Promise<CryptoKey> {
  if (typeof window === "undefined") {
    return generateAesKey();
  }
  const existing = window.localStorage.getItem(LOCAL_MASTER_KEY_STORAGE);
  if (existing) {
    try {
      const jwk = JSON.parse(existing) as JsonWebKey;
      return await importKeyFromJwk(jwk);
    } catch {
      // Fall through to regenerate if corrupted
    }
  }
  const key = await generateAesKey();
  const jwk = await exportKeyToJwk(key);
  window.localStorage.setItem(LOCAL_MASTER_KEY_STORAGE, JSON.stringify(jwk));
  return key;
}

export async function saveLocalMasterKey(key: CryptoKey): Promise<void> {
  if (typeof window === "undefined") return;
  const jwk = await exportKeyToJwk(key);
  window.localStorage.setItem(LOCAL_MASTER_KEY_STORAGE, JSON.stringify(jwk));
}

/**
 * اشتقاق مفتاح تغليف (KEK) من كلمة مرور المستخدم عبر PBKDF2-SHA256
 * لتغليف المفتاح الرئيسي (MasterKey) ومزامنته بأمان كامل عبر الأجهزة بدون أي معرفة من السيرفر
 */
async function deriveWrappingKey(
  password: string,
  saltBytes: Uint8Array,
  iterations = 250_000
): Promise<CryptoKey> {
  const baseKey = await getSubtle().importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return getSubtle().deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function wrapMasterKeyWithPassword(
  masterKey: CryptoKey,
  password: string
): Promise<{ wrapped_key: string; iv: string; salt: string; iterations: number }> {
  const iterations = 250_000;
  const saltBytes = getRandomValues(new Uint8Array(16));
  const kek = await deriveWrappingKey(password, saltBytes, iterations);
  const jwk = await exportKeyToJwk(masterKey);
  const encrypted = await encryptJson(kek, jwk);
  return {
    wrapped_key: encrypted.ciphertext,
    iv: encrypted.iv,
    salt: bytesToBase64(saltBytes),
    iterations,
  };
}

export async function unwrapMasterKeyWithPassword(
  bundle: { wrapped_key: string; iv: string; salt: string; iterations: number },
  password: string
): Promise<CryptoKey> {
  const saltBytes = base64ToBytes(bundle.salt);
  const kek = await deriveWrappingKey(password, saltBytes, bundle.iterations || 250_000);
  const jwk = await decryptJson<JsonWebKey>(kek, bundle.wrapped_key, bundle.iv);
  return importKeyFromJwk(jwk);
}
