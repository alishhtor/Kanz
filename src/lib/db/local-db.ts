import Dexie, { type EntityTable } from "dexie";
import {
  DEFAULT_EXCHANGE_RATES_TO_USD,
} from "@/lib/finance/ledger-engine";
import type {
  Budget,
  Category,
  Contact,
  KanzSettings,
  Transaction,
  VaultSnapshot,
  Wallet,
} from "@/types/kanz";

export class KanzLocalDB extends Dexie {
  wallets!: EntityTable<Wallet, "id">;
  contacts!: EntityTable<Contact, "id">;
  transactions!: EntityTable<Transaction, "id">;
  categories!: EntityTable<Category, "id">;
  budgets!: EntityTable<Budget, "id">;
  settings!: EntityTable<KanzSettings, "id">;

  constructor() {
    super("KanzVaultDB_v1");
    this.version(1).stores({
      wallets: "id, currency, type, updatedAt",
      contacts: "id, kind, name, shareToken, updatedAt",
      transactions: "id, type, walletId, toWalletId, contactId, categoryId, currency, date, updatedAt",
      categories: "id, type",
      budgets: "id, categoryId, currency",
      settings: "id",
    });
  }
}

export const db = new KanzLocalDB();

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "cat_food", nameAr: "طعام ومطاعم", nameEn: "Food & Dining", type: "expense", icon: "Utensils", color: "#F59E0B", isDefault: true },
  { id: "cat_groceries", nameAr: "تسوق وبقالة", nameEn: "Groceries", type: "expense", icon: "ShoppingCart", color: "#10B981", isDefault: true },
  { id: "cat_transport", nameAr: "مواصلات ووقود", nameEn: "Transport & Fuel", type: "expense", icon: "Car", color: "#3B82F6", isDefault: true },
  { id: "cat_bills", nameAr: "فواتير واشتراكات", nameEn: "Bills & Utilities", type: "expense", icon: "Zap", color: "#8B5CF6", isDefault: true },
  { id: "cat_rent", nameAr: "سكن وإيجار", nameEn: "Housing & Rent", type: "expense", icon: "Home", color: "#EC4899", isDefault: true },
  { id: "cat_health", nameAr: "صحة وعلاج", nameEn: "Health", type: "expense", icon: "HeartPulse", color: "#EF4444", isDefault: true },
  { id: "cat_business", nameAr: "مصاريف عمل وتشغيل", nameEn: "Business Ops", type: "expense", icon: "Briefcase", color: "#0EA5E9", isDefault: true },
  { id: "cat_other_exp", nameAr: "مصروفات أخرى", nameEn: "Other Expense", type: "expense", icon: "Tag", color: "#64748B", isDefault: true },
  { id: "cat_salary", nameAr: "راتب ودخل شهري", nameEn: "Salary", type: "income", icon: "Wallet", color: "#059669", isDefault: true },
  { id: "cat_sales", nameAr: "مبيعات وتجارة", nameEn: "Business Sales", type: "income", icon: "TrendingUp", color: "#10B981", isDefault: true },
  { id: "cat_freelance", nameAr: "عمل حر ومشاريع", nameEn: "Freelance", type: "income", icon: "Laptop", color: "#06B6D4", isDefault: true },
  { id: "cat_other_inc", nameAr: "دخل آخر", nameEn: "Other Income", type: "income", icon: "Sparkles", color: "#D97706", isDefault: true },
];

export function createDefaultSettings(): KanzSettings {
  const now = new Date().toISOString();
  return {
    id: "main",
    language: "ar",
    theme: "light",
    baseCurrency: "IQD",
    usdToIqdRate: 1500,
    exchangeRatesToUsd: { ...DEFAULT_EXCHANGE_RATES_TO_USD },
    privacyMode: false,
    pinEnabled: false,
    ownerDisplayName: "حسابي في كنز",
    autoDriveBackup: true,
    updatedAt: now,
  };
}

/**
 * تهيئة البيانات الافتراضية النظيفة عند أول تشغيل (محفظتان أساسيتان IQD وUSD + التصنيفات)
 */
export async function ensureSeedData(): Promise<void> {
  const catCount = await db.categories.count();
  if (catCount === 0) {
    await db.categories.bulkPut(DEFAULT_CATEGORIES);
  }

  const existingSettings = await db.settings.get("main");
  if (!existingSettings) {
    await db.settings.put(createDefaultSettings());
  }

  const walletCount = await db.wallets.count();
  if (walletCount === 0) {
    const now = new Date().toISOString();
    const initialWallets: Wallet[] = [
      {
        id: "w_cash_iqd",
        name: "المحفظة النقدية (دينار)",
        type: "cash",
        currency: "IQD",
        initialBalance: 0,
        color: "#059669",
        icon: "Banknote",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "w_cash_usd",
        name: "خزنة الدولار",
        type: "vault",
        currency: "USD",
        initialBalance: 0,
        color: "#D97706",
        icon: "DollarSign",
        createdAt: now,
        updatedAt: now,
      },
    ];
    await db.wallets.bulkPut(initialWallets);
  }
}

export async function exportFullVaultSnapshot(): Promise<VaultSnapshot> {
  const [wallets, contacts, transactions, categories, budgets, settingsRow] = await Promise.all([
    db.wallets.toArray(),
    db.contacts.toArray(),
    db.transactions.toArray(),
    db.categories.toArray(),
    db.budgets.toArray(),
    db.settings.get("main"),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    wallets,
    contacts,
    transactions,
    categories,
    budgets,
    settings: settingsRow || createDefaultSettings(),
  };
}

export async function importFullVaultSnapshot(snapshot: VaultSnapshot): Promise<void> {
  await db.transaction(
    "rw",
    [db.wallets, db.contacts, db.transactions, db.categories, db.budgets, db.settings],
    async () => {
      await Promise.all([
        db.wallets.clear(),
        db.contacts.clear(),
        db.transactions.clear(),
        db.categories.clear(),
        db.budgets.clear(),
      ]);
      if (snapshot.wallets?.length) await db.wallets.bulkPut(snapshot.wallets);
      if (snapshot.contacts?.length) await db.contacts.bulkPut(snapshot.contacts);
      if (snapshot.transactions?.length) await db.transactions.bulkPut(snapshot.transactions);
      if (snapshot.categories?.length) await db.categories.bulkPut(snapshot.categories);
      if (snapshot.budgets?.length) await db.budgets.bulkPut(snapshot.budgets);
      if (snapshot.settings) {
        await db.settings.put({ ...createDefaultSettings(), ...snapshot.settings, id: "main" });
      }
    }
  );
}
