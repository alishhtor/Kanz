import {
  decryptJson,
  encryptJson,
  exportKeyToJwk,
  importKeyFromJwk,
} from "@/lib/crypto/vault-crypto";
import type { EncryptedPayload, VaultSnapshot } from "@/types/kanz";

/**
 * محرك النسخ الاحتياطي المشفر في مجلد Google Drive المخفي (appDataFolder)
 * الملفات هنا لا تظهر في ملفات المستخدم العادية ولا يستطيع أي تطبيق آخر قراءتها،
 * كما أن النسخة الاحتياطية مشفرة بالكامل بـ AES-256-GCM.
 */

const DRIVE_FILES_API = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";

const MASTER_KEY_FILENAME = "kanz-master-key.jwk.json";
const BACKUP_FILENAME = "kanz-vault-backup.enc.json";

interface DriveFileEntry {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

async function findAppDataFile(accessToken: string, fileName: string): Promise<DriveFileEntry | null> {
  const q = encodeURIComponent(`name='${fileName}' and 'appDataFolder' in parents and trashed=false`);
  const res = await fetch(
    `${DRIVE_FILES_API}?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime,size)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Google Drive query failed (${res.status})`);
  }
  const data = (await res.json()) as { files?: DriveFileEntry[] };
  return data.files?.[0] || null;
}

async function uploadAppDataJson(
  accessToken: string,
  fileName: string,
  content: unknown,
  existingFileId?: string
): Promise<DriveFileEntry> {
  const boundary = "kanz_boundary_" + Date.now();
  const metadata = existingFileId
    ? { name: fileName }
    : { name: fileName, parents: ["appDataFolder"] };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(content)}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `${DRIVE_UPLOAD_API}/${existingFileId}?uploadType=multipart&fields=id,name,modifiedTime,size`
    : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,modifiedTime,size`;

  const res = await fetch(url, {
    method: existingFileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`Google Drive upload failed (${res.status})`);
  }
  return (await res.json()) as DriveFileEntry;
}

async function downloadAppDataJson<T>(accessToken: string, fileId: string): Promise<T> {
  const res = await fetch(`${DRIVE_FILES_API}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Drive download failed (${res.status})`);
  }
  return (await res.json()) as T;
}

/**
 * مزامنة مفتاح التشفير الرئيسي مع Google Drive appDataFolder:
 * - إذا وُجد مفتاح محفوظ مسبقاً في Drive، نعيده لفتح بيانات المستخدم على الجهاز الجديد.
 * - إذا لم يوجد، نرفع المفتاح المحلي الحالي إلى Drive لحفظه بأمان.
 */
export async function syncMasterKeyWithGoogleDrive(
  accessToken: string,
  localKey: CryptoKey
): Promise<{ key: CryptoKey; source: "drive" | "uploaded" }> {
  const existing = await findAppDataFile(accessToken, MASTER_KEY_FILENAME);
  if (existing) {
    const jwk = await downloadAppDataJson<JsonWebKey>(accessToken, existing.id);
    const driveKey = await importKeyFromJwk(jwk);
    return { key: driveKey, source: "drive" };
  }
  const jwk = await exportKeyToJwk(localKey);
  await uploadAppDataJson(accessToken, MASTER_KEY_FILENAME, jwk);
  return { key: localKey, source: "uploaded" };
}

/**
 * رفع نسخة احتياطية كاملة ومشفّرة بـ AES-256-GCM إلى Google Drive appDataFolder
 */
export async function backupEncryptedVaultToDrive(
  accessToken: string,
  masterKey: CryptoKey,
  snapshot: VaultSnapshot
): Promise<{ modifiedTime: string }> {
  const encrypted = await encryptJson(masterKey, snapshot);
  const existing = await findAppDataFile(accessToken, BACKUP_FILENAME);
  const uploaded = await uploadAppDataJson(
    accessToken,
    BACKUP_FILENAME,
    {
      app: "Kanz",
      schemaVersion: 1,
      backedUpAt: new Date().toISOString(),
      payload: encrypted,
    },
    existing?.id
  );
  return { modifiedTime: uploaded.modifiedTime || new Date().toISOString() };
}

/**
 * استرجاع وفك تشفير النسخة الاحتياطية من Google Drive appDataFolder
 */
export async function restoreEncryptedVaultFromDrive(
  accessToken: string,
  masterKey: CryptoKey
): Promise<{ snapshot: VaultSnapshot; backedUpAt: string } | null> {
  const existing = await findAppDataFile(accessToken, BACKUP_FILENAME);
  if (!existing) return null;

  const wrapper = await downloadAppDataJson<{
    backedUpAt: string;
    payload: EncryptedPayload;
  }>(accessToken, existing.id);

  const snapshot = await decryptJson<VaultSnapshot>(
    masterKey,
    wrapper.payload.ciphertext,
    wrapper.payload.iv
  );

  return {
    snapshot,
    backedUpAt: wrapper.backedUpAt || existing.modifiedTime || new Date().toISOString(),
  };
}
