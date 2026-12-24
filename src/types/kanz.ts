export type CurrencyCode =
  | "IQD"
  | "USD"
  | "SAR"
  | "AED"
  | "EGP"
  | "JOD"
  | "TRY"
  | "EUR";

export interface CurrencyMeta {
  code: CurrencyCode;
  symbolAr: string;
  symbolEn: string;
  nameAr: string;
  nameEn: string;
  decimals: number;
  badgeColor: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  IQD: {
    code: "IQD",
    symbolAr: "د.ع",
    symbolEn: "IQD",
    nameAr: "دينار عراقي",
    nameEn: "Iraqi Dinar",
    decimals: 0,
    badgeColor: "#059669",
  },
  USD: {
    code: "USD",
    symbolAr: "$",
    symbolEn: "$",
    nameAr: "دولار أمريكي",
    nameEn: "US Dollar",
    decimals: 2,
    badgeColor: "#D97706",
  },
  SAR: {
    code: "SAR",
    symbolAr: "ر.س",
    symbolEn: "SAR",
    nameAr: "ريال سعودي",
    nameEn: "Saudi Riyal",
    decimals: 2,
    badgeColor: "#16A34A",
  },
  AED: {
    code: "AED",
    symbolAr: "د.إ",
    symbolEn: "AED",
    nameAr: "درهم إماراتي",
    nameEn: "UAE Dirham",
    decimals: 2,
    badgeColor: "#0EA5E9",
  },
  EGP: {
    code: "EGP",
    symbolAr: "ج.م",
    symbolEn: "EGP",
    nameAr: "جنيه مصري",
    nameEn: "Egyptian Pound",
    decimals: 2,
    badgeColor: "#EA580C",
  },
  JOD: {
    code: "JOD",
    symbolAr: "د.أ",
    symbolEn: "JOD",
    nameAr: "دينار أردني",
    nameEn: "Jordanian Dinar",
    decimals: 2,
    badgeColor: "#7C3AED",
  },
  TRY: {
    code: "TRY",
    symbolAr: "₺",
    symbolEn: "₺",
    nameAr: "ليرة تركية",
    nameEn: "Turkish Lira",
    decimals: 2,
    badgeColor: "#E11D48",
  },
  EUR: {
    code: "EUR",
    symbolAr: "€",
    symbolEn: "€",
    nameAr: "يورو",
    nameEn: "Euro",
    decimals: 2,
    badgeColor: "#2563EB",
  },
};

export const PRIMARY_CURRENCIES: CurrencyCode[] = ["IQD", "USD"];
export const ALL_CURRENCY_CODES: CurrencyCode[] = Object.keys(CURRENCIES) as CurrencyCode[];

export type WalletType = "cash" | "bank" | "digital" | "vault";

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  currency: CurrencyCode;
  initialBalance: number;
  color: string;
  icon: string;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ContactKind = "individual" | "company";

export interface Contact {
  id: string;
  name: string;
  kind: ContactKind;
  phone?: string;
  email?: string;
  address?: string;
  companyRegNo?: string;
  notes?: string;
  defaultCurrency: CurrencyCode;
  shareToken?: string;
  shareKeyBase64Url?: string;
  shareEnabled: boolean;
  shareIncludeNotes: boolean;
  shareUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType =
  | "expense"
  | "income"
  | "transfer"
  | "debt_given"
  | "debt_received";

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  walletId?: string;
  toWalletId?: string;
  toAmount?: number;
  toCurrency?: CurrencyCode;
  contactId?: string;
  categoryId?: string;
  title: string;
  notes?: string;
  isPrivateNote?: boolean;
  date: string; // ISO date string YYYY-MM-DD or full ISO
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
  type: "expense" | "income";
  icon: string;
  color: string;
  isDefault?: boolean;
}

export interface Budget {
  id: string;
  categoryId: string;
  currency: CurrencyCode;
  monthlyLimit: number;
  createdAt: string;
  updatedAt: string;
}

export type AppLanguage = "ar" | "en";
export type AppTheme = "system" | "light" | "dark";
export type AutoLockMinutes = 0 | 1 | 5 | 15;

export interface KanzSettings {
  id: "main";
  language: AppLanguage;
  theme: AppTheme;
  baseCurrency: CurrencyCode;
  usdToIqdRate: number;
  exchangeRatesToUsd: Record<CurrencyCode, number>;
  privacyMode: boolean;
  pinEnabled: boolean;
  pinLength?: number;
  pinHash?: string;
  pinSalt?: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  autoLockMinutes?: AutoLockMinutes;
  ownerDisplayName: string;
  onboardingCompleted?: boolean;
  isDemoDataLoaded?: boolean;
  lastCloudSyncAt?: string;
  updatedAt: string;
}

export interface PasswordEncryptedBackupFile {
  app: "KanzVaultBackup";
  version: 2;
  exportedAt: string;
  salt: string;
  iterations: number;
  payload: EncryptedPayload;
}

export interface WrappedKeyBundle {
  wrapped_key: string;
  iv: string;
  salt: string;
  iterations: number;
}

export interface EncryptedPayload {
  ciphertext: string; // Base64
  iv: string; // Base64
  version: number;
}

export interface VaultSnapshot {
  version: number;
  exportedAt: string;
  wallets: Wallet[];
  contacts: Contact[];
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  settings: KanzSettings;
}

export interface SharedLedgerEntry {
  id: string;
  type: "debt_given" | "debt_received";
  amount: number;
  currency: CurrencyCode;
  title: string;
  notes?: string;
  date: string;
  dueDate?: string;
  runningBalance: number;
}

export interface SharedLedgerPayload {
  version: 1;
  ownerName: string;
  contactName: string;
  contactKind: ContactKind;
  phone?: string;
  companyRegNo?: string;
  generatedAt: string;
  balancesByCurrency: Partial<Record<CurrencyCode, number>>;
  entries: SharedLedgerEntry[];
}
