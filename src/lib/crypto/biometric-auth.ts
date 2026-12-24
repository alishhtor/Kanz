import {
  base64UrlToBytes,
  bytesToBase64Url,
  decryptJson,
  encryptJson,
  exportKeyToJwk,
  importKeyFromJwk,
} from "@/lib/crypto/vault-crypto";

/**
 * محرك الفتح السريع بالبصمة / Face ID / Windows Hello عبر WebAuthn Platform Authenticator
 * مع تخزين مفتاح تغليف غير قابل للتصدير (extractable: false) داخل IndexedDB
 */

const BIOMETRIC_DB_NAME = "KanzBiometricKeys_v1";
const BIOMETRIC_STORE = "keys";
const BIOMETRIC_WRAPPER_KEY_ID = "device_wrapper";
const BIOMETRIC_WRAPPED_MASTER_KEY = "kanz_vault_bio_wrapped_v1";

export async function isBiometricAvailable(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    typeof PublicKeyCredential === "undefined" ||
    !window.crypto?.subtle
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function openBiometricKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BIOMETRIC_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BIOMETRIC_STORE)) {
        db.createObjectStore(BIOMETRIC_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putDeviceWrapperKey(key: CryptoKey): Promise<void> {
  const idb = await openBiometricKeyDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(BIOMETRIC_STORE, "readwrite");
    tx.objectStore(BIOMETRIC_STORE).put(key, BIOMETRIC_WRAPPER_KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  idb.close();
}

async function getDeviceWrapperKey(): Promise<CryptoKey | null> {
  const idb = await openBiometricKeyDb();
  const key = await new Promise<CryptoKey | null>((resolve, reject) => {
    const tx = idb.transaction(BIOMETRIC_STORE, "readonly");
    const req = tx.objectStore(BIOMETRIC_STORE).get(BIOMETRIC_WRAPPER_KEY_ID);
    req.onsuccess = () => resolve((req.result as CryptoKey | undefined) || null);
    req.onerror = () => reject(req.error);
  });
  idb.close();
  return key;
}

export async function clearBiometricStorage(): Promise<void> {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(BIOMETRIC_WRAPPED_MASTER_KEY);
  try {
    const idb = await openBiometricKeyDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(BIOMETRIC_STORE, "readwrite");
      tx.objectStore(BIOMETRIC_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    idb.close();
  } catch {
    // ignore cleanup error
  }
}

/**
 * تسجيل البصمة / Face ID على هذا الجهاز وتغليف مفتاح الخزنة بمفتاح غير قابل للتصدير
 */
export async function registerBiometricUnlock(
  masterKey: CryptoKey,
  displayName: string
): Promise<{ credentialId: string }> {
  const available = await isBiometricAvailable();
  if (!available) {
    throw new Error("BIOMETRIC_UNAVAILABLE");
  }

  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const userId = window.crypto.getRandomValues(new Uint8Array(16));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "Kanz | كنز" },
      user: {
        id: userId,
        name: displayName || "kanz-user",
        displayName: displayName || "Kanz Vault",
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256
        { type: "public-key", alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("BIOMETRIC_CANCELLED");
  }

  // مفتاح تغليف محلي غير قابل للتصدير (extractable: false) يُخزن كـ handle داخل IndexedDB
  const wrapperKey = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  await putDeviceWrapperKey(wrapperKey);

  const masterJwk = await exportKeyToJwk(masterKey);
  const encryptedMaster = await encryptJson(wrapperKey, masterJwk);
  window.localStorage.setItem(BIOMETRIC_WRAPPED_MASTER_KEY, JSON.stringify(encryptedMaster));

  return {
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
  };
}

/**
 * التحقق من البصمة / Face ID وفك تغليف مفتاح الخزنة في الذاكرة
 */
export async function verifyBiometricAndUnlock(
  credentialIdB64Url: string
): Promise<CryptoKey | null> {
  const available = await isBiometricAvailable();
  if (!available) return null;

  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const rawId = base64UrlToBytes(credentialIdB64Url);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: rawId.buffer.slice(rawId.byteOffset, rawId.byteOffset + rawId.byteLength) as ArrayBuffer,
          type: "public-key",
        },
      ],
      userVerification: "required",
      timeout: 60_000,
    },
  });

  if (!assertion) return null;

  const wrapperKey = await getDeviceWrapperKey();
  const rawEncrypted = window.localStorage.getItem(BIOMETRIC_WRAPPED_MASTER_KEY);
  if (!wrapperKey || !rawEncrypted) return null;

  const parsed = JSON.parse(rawEncrypted) as { ciphertext: string; iv: string };
  const jwk = await decryptJson<JsonWebKey>(wrapperKey, parsed.ciphertext, parsed.iv);
  return importKeyFromJwk(jwk);
}
