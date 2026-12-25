import { describe, expect, it } from "vitest";
import {
  decryptBackupWithPassword,
  decryptJson,
  encryptBackupWithPassword,
  encryptJson,
  exportKeyToBase64Url,
  extractShareKeyFromHash,
  generateAesKey,
  hashPin,
  importKeyFromBase64Url,
  unwrapMasterKeyWithPassword,
  verifyPin,
  wrapMasterKeyWithPassword,
} from "@/lib/crypto/vault-crypto";
import {
  buildSharedLedgerPayload,
  calculateContactBalances,
  calculateDebtSummary,
  calculateWalletBalance,
  convertCurrency,
  DEFAULT_EXCHANGE_RATES_TO_USD,
  formatChartAxis,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import {
  evaluateSafeMath,
  formatAccountCount,
  formatEntryCount,
  formatLiveMathInput,
  getPasswordStrength,
} from "@/lib/utils";
import { getSmartAvatarInitial } from "@/components/ui/CategoryIcon";
import {
  getBalanceSummaryCopy,
  getDebtEntryWording,
  getLedgerPerspectiveMeta,
} from "@/lib/finance/debt-wording";
import type { Contact, Transaction, Wallet } from "@/types/kanz";

describe("Kanz Zero-Knowledge AES-256-GCM Crypto Engine", () => {
  it("encrypts and decrypts Arabic & English financial records accurately", async () => {
    const key = await generateAesKey();
    const secretLedger = {
      ownerName: "شركة كنز للتجارة",
      amount: 1_500_000,
      currency: "IQD",
      notes: "دفعة أولى من الفاتورة #402",
    };

    const encrypted = await encryptJson(key, secretLedger);
    expect(encrypted.ciphertext).not.toContain("كنز");
    expect(encrypted.iv.length).toBeGreaterThan(10);

    const decrypted = await decryptJson<typeof secretLedger>(
      key,
      encrypted.ciphertext,
      encrypted.iv
    );
    expect(decrypted).toEqual(secretLedger);
  });

  it("rejects decryption with a wrong key or tampered ciphertext", async () => {
    const key1 = await generateAesKey();
    const key2 = await generateAesKey();
    const encrypted = await encryptJson(key1, { balance: 999 });

    await expect(
      decryptJson(key2, encrypted.ciphertext, encrypted.iv)
    ).rejects.toThrow();

    const tampered =
      encrypted.ciphertext.slice(0, -4) +
      (encrypted.ciphertext.endsWith("AAAA") ? "BBBB" : "AAAA");
    await expect(decryptJson(key1, tampered, encrypted.iv)).rejects.toThrow();
  });

  it("round-trips live share key via URL #k= fragment without server exposure", async () => {
    const shareKey = await generateAesKey();
    const b64url = await exportKeyToBase64Url(shareKey);
    const extracted = extractShareKeyFromHash(`#k=${b64url}`);
    expect(extracted).toBe(b64url);

    const imported = await importKeyFromBase64Url(extracted!);
    const encrypted = await encryptJson(shareKey, { status: "live" });
    const decrypted = await decryptJson<{ status: string }>(
      imported,
      encrypted.ciphertext,
      encrypted.iv
    );
    expect(decrypted.status).toBe("live");
  });

  it("hashes and verifies PIN securely with PBKDF2-SHA256", async () => {
    const { hash, salt } = await hashPin("2580");
    expect(await verifyPin("2580", hash, salt)).toBe(true);
    expect(await verifyPin("1234", hash, salt)).toBe(false);
  });

  it("wraps and unwraps master key with password for zero-knowledge multi-device sync", async () => {
    const masterKey = await generateAesKey();
    const encrypted = await encryptJson(masterKey, { vault: "kanz-secret" });

    const bundle = await wrapMasterKeyWithPassword(masterKey, "StrongPass2026!");
    const restoredKey = await unwrapMasterKeyWithPassword(bundle, "StrongPass2026!");

    const decrypted = await decryptJson<{ vault: string }>(
      restoredKey,
      encrypted.ciphertext,
      encrypted.iv
    );
    expect(decrypted.vault).toBe("kanz-secret");

    await expect(
      unwrapMasterKeyWithPassword(bundle, "WrongPassword")
    ).rejects.toThrow();
  });

  it("encrypts .kanz backup files with strong user password without leaking any raw key", async () => {
    const sampleSnapshot = { owner: "علي", total: 1_810_000, currency: "IQD" };
    await expect(encryptBackupWithPassword(sampleSnapshot, "short6")).rejects.toThrow();

    const encryptedFile = await encryptBackupWithPassword(sampleSnapshot, "BackupSecret99!");

    expect(encryptedFile.version).toBe(2);
    expect("keyHint" in encryptedFile).toBe(false);
    expect(JSON.stringify(encryptedFile)).not.toContain("1810000");

    const restored = await decryptBackupWithPassword<typeof sampleSnapshot>(
      encryptedFile,
      "BackupSecret99!"
    );
    expect(restored).toEqual(sampleSnapshot);

    await expect(
      decryptBackupWithPassword(encryptedFile, "WrongBackupPass123")
    ).rejects.toThrow();
  });
});

describe("Kanz Multi-Currency Wallet & Debt Ledger Engine", () => {
  const iqdWallet: Wallet = {
    id: "w_iqd",
    name: "النقدي",
    type: "cash",
    currency: "IQD",
    initialBalance: 500_000,
    color: "#059669",
    icon: "Banknote",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };

  const usdWallet: Wallet = {
    id: "w_usd",
    name: "الدولار",
    type: "vault",
    currency: "USD",
    initialBalance: 1000,
    color: "#D97706",
    icon: "DollarSign",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };

  const companyContact: Contact = {
    id: "c_noor",
    name: "شركة النور للتوريد",
    kind: "company",
    defaultCurrency: "USD",
    shareEnabled: true,
    shareIncludeNotes: true,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };

  const individualContact: Contact = {
    id: "c_ahmed",
    name: "أحمد علي",
    kind: "individual",
    defaultCurrency: "IQD",
    shareEnabled: true,
    shareIncludeNotes: true,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };

  const txs: Transaction[] = [
    {
      id: "t1",
      type: "expense",
      amount: 50_000,
      currency: "IQD",
      walletId: "w_iqd",
      title: "وقود",
      date: "2026-12-01",
      createdAt: "2026-12-01T10:00:00Z",
      updatedAt: "2026-12-01T10:00:00Z",
    },
    {
      id: "t2",
      type: "debt_given",
      amount: 100_000,
      currency: "IQD",
      walletId: "w_iqd",
      contactId: "c_ahmed",
      title: "سلفة نقدية",
      notes: "ملاحظة خاصة سرية",
      isPrivateNote: true,
      date: "2026-12-02",
      dueDate: "2026-12-10",
      createdAt: "2026-12-02T10:00:00Z",
      updatedAt: "2026-12-02T10:00:00Z",
    },
    {
      id: "t3",
      type: "debt_received",
      amount: 40_000,
      currency: "IQD",
      walletId: "w_iqd",
      contactId: "c_ahmed",
      title: "دفعة سداد أولى",
      notes: "استلام نقدي",
      isPrivateNote: false,
      date: "2026-12-05",
      createdAt: "2026-12-05T10:00:00Z",
      updatedAt: "2026-12-05T10:00:00Z",
    },
    {
      id: "t4",
      type: "debt_received",
      amount: 500,
      currency: "USD",
      contactId: "c_noor",
      title: "بضاعة بالآجل",
      date: "2026-12-03",
      createdAt: "2026-12-03T10:00:00Z",
      updatedAt: "2026-12-03T10:00:00Z",
    },
    {
      id: "t5",
      type: "debt_given",
      amount: 200,
      currency: "USD",
      walletId: "w_usd",
      contactId: "c_noor",
      title: "دفعة للشركة",
      date: "2026-12-06",
      createdAt: "2026-12-06T10:00:00Z",
      updatedAt: "2026-12-06T10:00:00Z",
    },
  ];

  it("computes wallet balances including linked debt payouts and collections", () => {
    // 500,000 - 50,000 (expense) - 100,000 (lent) + 40,000 (collected) = 390,000 IQD
    expect(calculateWalletBalance(iqdWallet, txs)).toBe(390_000);
    // 1,000 - 200 (paid company) = 800 USD
    expect(calculateWalletBalance(usdWallet, txs)).toBe(800);
  });

  it("computes individual and company debt balances accurately across currencies", () => {
    const ahmedBal = calculateContactBalances("c_ahmed", txs);
    expect(ahmedBal.IQD).toBe(60_000); // لك عند أحمد 60,000

    const noorBal = calculateContactBalances("c_noor", txs);
    expect(noorBal.USD).toBe(-300); // عليك لشركة النور 300$

    const summary = calculateDebtSummary(
      [individualContact, companyContact],
      txs,
      {
        baseCurrency: "IQD",
        usdToIqdRate: 1500,
        exchangeRatesToUsd: DEFAULT_EXCHANGE_RATES_TO_USD,
      },
      "2026-12-24"
    );

    expect(summary.owedToYouInBase).toBe(60_000);
    expect(summary.youOweInBase).toBe(450_000); // 300 USD * 1500 IQD
    expect(summary.overdueCount).toBe(1);
    expect(summary.individualsCount).toBe(1);
    expect(summary.companiesCount).toBe(1);
  });

  it("builds shared ledger payload with running balances and redacts private notes", () => {
    const payload = buildSharedLedgerPayload(individualContact, txs, "متجر علي");
    expect(payload.balancesByCurrency.IQD).toBe(60_000);
    expect(payload.entries).toHaveLength(2);
    // الأحدث أولاً: دفعة السداد (t3) ثم السلفة (t2)
    expect(payload.entries[0].runningBalance).toBe(60_000);
    expect(payload.entries[0].notes).toBe("استلام نقدي");
    expect(payload.entries[1].runningBalance).toBe(100_000);
    expect(payload.entries[1].notes).toBeUndefined(); // الملاحظة الخاصة محذوفة!
  });

  it("converts USD <-> IQD and evaluates quick math expressions safely", () => {
    expect(convertCurrency(100, "USD", "IQD", 1500)).toBe(150_000);
    expect(evaluateSafeMath("25000 + 15000 * 2")).toBe(55_000);
    expect(evaluateSafeMath("25,000 − 5,000")).toBe(20_000);
    expect(evaluateSafeMath("25,000×2")).toBe(50_000);
    expect(evaluateSafeMath("25,000+")).toBe(25_000);
    expect(evaluateSafeMath("١٠٠٠٠ + ٥٠٠٠")).toBe(15_000);
    expect(evaluateSafeMath("alert(1)")).toBeNull();
  });

  it("preserves exact financial precision, localized currency symbols, and Arabic/English plurals", () => {
    expect(formatMoney(1_810_000, "IQD", { language: "ar" })).toBe("1,810,000 د.ع");
    expect(formatMoney(1_810_000, "IQD", { language: "en" })).toBe("1,810,000 IQD");
    expect(formatMoney(1_810_000, "IQD", { compact: true, language: "ar" })).toBe("1.81M د.ع");
    expect(formatMoney(1_810_000, "IQD", { hidden: true })).toBe("••••••");
    expect(formatChartAxis(1_600_000)).toBe("1.6M");
    expect(formatAccountCount(3, "ar")).toBe("3 حسابات");
    expect(formatEntryCount(1, "ar")).toBe("حركة واحدة");
    expect(formatEntryCount(2, "ar")).toBe("حركتان");
    expect(formatEntryCount(1, "en")).toBe("1 entry");
    expect(formatEntryCount(3, "en")).toBe("3 entries");
    expect(formatLiveMathInput("1250000")).toBe("1,250,000");
    expect(formatLiveMathInput("50000+25000")).toBe("50,000+25,000");
    expect(getPasswordStrength("abc")).toBe(1);
    expect(getPasswordStrength("KanzVault#2026!")).toBe(4);
    expect(getSmartAvatarInitial("شركة النور للتجارة")).toBe("ن");
    expect(getSmartAvatarInitial("مؤسسة دجلة")).toBe("د");
    expect(getSmartAvatarInitial("أحمد عبد الله")).toBe("أ");
    expect(getSmartAvatarInitial("Ali Trading")).toBe("AT");
  });

  it("generates unambiguous dual-perspective wording for owner, individual client, and company client without +/- signs", () => {
    const ownerMeta = getLedgerPerspectiveMeta({
      perspective: "owner",
      contactKind: "company",
      contactName: "شركة النور",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(ownerMeta.debitCol).toBe("عليه");
    expect(ownerMeta.creditCol).toBe("له");

    const clientIndMeta = getLedgerPerspectiveMeta({
      perspective: "client",
      contactKind: "individual",
      contactName: "أحمد",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(clientIndMeta.pageTitle).toBe("كشف حسابك لدى علي للتجارة");
    expect(clientIndMeta.debitCol).toBe("عليك");
    expect(clientIndMeta.creditCol).toBe("لك");

    const clientCompMeta = getLedgerPerspectiveMeta({
      perspective: "client",
      contactKind: "company",
      contactName: "شركة النور",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(clientCompMeta.pageTitle).toBe("كشف حساب شركة النور — لدى علي للتجارة");
    expect(clientCompMeta.debitCol).toBe("على الشركة");
    expect(clientCompMeta.creditCol).toBe("للشركة");

    // العميل مدين للمالك بـ 450$
    const compClientBal = getBalanceSummaryCopy(450, "USD", {
      perspective: "client",
      contactKind: "company",
      contactName: "شركة النور",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(compClientBal.badge).toBe("رصيد مستحق على الشركة");
    expect(compClientBal.detail).toContain("شركة النور");
    expect(compClientBal.detail).toContain("علي للتجارة");
    expect(compClientBal.detail).not.toContain("+");
    expect(compClientBal.detail).not.toContain("-");

    // حركة سداد من العميل بعد دين سابق 650$ (الرصيد يصبح 450$)
    const paymentWording = getDebtEntryWording({
      type: "debt_received",
      amount: 200,
      runningBalance: 450,
      perspective: "client",
      contactKind: "company",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(paymentWording.label).toBe("دفعة سداد من الشركة");

    // حركة توريد من مورد (الرصيد السابق 0، الرصيد يصبح -500$)
    const supplierCredit = getDebtEntryWording({
      type: "debt_received",
      amount: 500,
      runningBalance: -500,
      perspective: "owner",
      contactKind: "company",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(supplierCredit.label).toBe("قيد له (عليك)");

    // سداد المالك للمورد (الرصيد السابق -500$، يدفع 200$ فيصبح -300$)
    const ownerRepay = getDebtEntryWording({
      type: "debt_given",
      amount: 200,
      runningBalance: -300,
      perspective: "owner",
      contactKind: "company",
      ownerName: "علي للتجارة",
      language: "ar",
    });
    expect(ownerRepay.label).toBe("سداد منك له");
  });
});
