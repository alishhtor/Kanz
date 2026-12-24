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
  symbol: string;
  nameAr: string;
  nameEn: string;
  decimals: number;
  flag: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  IQD: {
    code: "IQD",
    symbol: "د.ع",
    nameAr: "دينار عراقي",
    nameEn: "Iraqi Dinar",
    decimals: 0,
    flag: "🇮🇶",
  },
  USD: {
    code: "USD",
    symbol: "$",
    nameAr: "دولار أمريكي",
    nameEn: "US Dollar",
    decimals: 2,
    flag: "🇺🇸",
  },
  SAR: {
    code: "SAR",
    symbol: "ر.س",
    nameAr: "ريال سعودي",
    nameEn: "Saudi Riyal",
    decimals: 2,
    flag: "🇸🇦",
  },
  AED: {
    code: "AED",
    symbol: "د.إ",
    nameAr: "درهم إماراتي",
    nameEn: "UAE Dirham",
    decimals: 2,
    flag: "🇦🇪",
  },
  EGP: {
    code: "EGP",
    symbol: "ج.م",
    nameAr: "جنيه مصري",
    nameEn: "Egyptian Pound",
    decimals: 2,
    flag: "🇪🇬",
  },
  JOD: {
    code: "JOD",
    symbol: "د.أ",
    nameAr: "دينار أردني",
    nameEn: "Jordanian Dinar",
    decimals: 2,
    flag: "🇯🇴",
  },
  TRY: {
    code: "TRY",
    symbol: "₺",
    nameAr: "ليرة تركية",
    nameEn: "Turkish Lira",
    decimals: 2,
    flag: "🇹🇷",
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    nameAr: "يورو",
    nameEn: "Euro",
    decimals: 2,
    flag: "🇪🇺",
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
export type AppTheme = "light" | "dark";

export interface KanzSettings {
  id: "main";
  language: AppLanguage;
  theme: AppTheme;
  baseCurrency: CurrencyCode;
  usdToIqdRate: number;
  exchangeRatesToUsd: Record<CurrencyCode, number>;
  privacyMode: boolean;
  pinEnabled: boolean;
  pinHash?: string;
  pinSalt?: string;
  ownerDisplayName: string;
  onboardingCompleted?: boolean;
  isDemoDataLoaded?: boolean;
  autoDriveBackup: boolean;
  lastDriveBackupAt?: string;
  lastCloudSyncAt?: string;
  updatedAt: string;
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
