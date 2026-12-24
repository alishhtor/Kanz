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
    theme: "dark",
    baseCurrency: "IQD",
    usdToIqdRate: 1500,
    exchangeRatesToUsd: { ...DEFAULT_EXCHANGE_RATES_TO_USD },
    privacyMode: false,
    pinEnabled: false,
    ownerDisplayName: "حسابي في كنز",
    onboardingCompleted: false,
    isDemoDataLoaded: false,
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

/**
 * تحميل بيانات تجريبية واقعية (دينار عراقي ودولار + شركات وأفراد + ميزانيات) للاستكشاف السريع
 */
export async function seedDemoVaultData(): Promise<void> {
  const now = new Date();
  const isoDay = (offsetDays: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };
  const nowIso = now.toISOString();

  const demoWallets: Wallet[] = [
    {
      id: "w_cash_iqd",
      name: "المحفظة النقدية",
      type: "cash",
      currency: "IQD",
      initialBalance: 1_250_000,
      color: "#059669",
      icon: "Banknote",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "w_zaincash",
      name: "زين كاش / ماستر كارد",
      type: "digital",
      currency: "IQD",
      initialBalance: 840_000,
      color: "#2563EB",
      icon: "CreditCard",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "w_cash_usd",
      name: "خزنة الدولار",
      type: "vault",
      currency: "USD",
      initialBalance: 2_400,
      color: "#D97706",
      icon: "Vault",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const demoContacts: Contact[] = [
    {
      id: "cnt_demo_noor",
      name: "شركة النور للتجارة والتوريد",
      kind: "company",
      phone: "+9647701112233",
      companyRegNo: "CR-44021",
      address: "بغداد — الكرادة",
      defaultCurrency: "USD",
      shareEnabled: false,
      shareIncludeNotes: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "cnt_demo_ahmed",
      name: "أحمد عبد الله",
      kind: "individual",
      phone: "+9647805556677",
      defaultCurrency: "IQD",
      shareEnabled: false,
      shareIncludeNotes: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "cnt_demo_dijla",
      name: "مؤسسة دجلة للإلكترونيات",
      kind: "company",
      phone: "+9647719998877",
      companyRegNo: "DJ-908",
      defaultCurrency: "USD",
      shareEnabled: false,
      shareIncludeNotes: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const demoTxs: Transaction[] = [
    {
      id: "tx_demo_1",
      type: "income",
      amount: 1_500_000,
      currency: "IQD",
      walletId: "w_zaincash",
      categoryId: "cat_salary",
      title: "الراتب الشهري",
      date: isoDay(-4),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_2",
      type: "expense",
      amount: 85_000,
      currency: "IQD",
      walletId: "w_cash_iqd",
      categoryId: "cat_groceries",
      title: "تسوق منزلي وسوبرماركت",
      date: isoDay(-2),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_3",
      type: "expense",
      amount: 45_000,
      currency: "IQD",
      walletId: "w_cash_iqd",
      categoryId: "cat_food",
      title: "عشاء عائلي",
      date: isoDay(-1),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_4",
      type: "expense",
      amount: 60_000,
      currency: "IQD",
      walletId: "w_zaincash",
      categoryId: "cat_bills",
      title: "اشتراك الإنترنت والكهرباء",
      date: isoDay(0),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_5",
      type: "debt_given",
      amount: 650,
      currency: "USD",
      contactId: "cnt_demo_noor",
      title: "دفعة تجهيز بضاعة — فاتورة #108",
      notes: "تسليم المستودع الرئيسي",
      date: isoDay(-3),
      dueDate: isoDay(7),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_6",
      type: "debt_received",
      amount: 200,
      currency: "USD",
      walletId: "w_cash_usd",
      contactId: "cnt_demo_noor",
      title: "سداد دفعة أولى نقداً",
      date: isoDay(-1),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_7",
      type: "debt_given",
      amount: 250_000,
      currency: "IQD",
      walletId: "w_cash_iqd",
      contactId: "cnt_demo_ahmed",
      title: "سلفة شخصية",
      date: isoDay(-5),
      dueDate: isoDay(3),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "tx_demo_8",
      type: "debt_received",
      amount: 320,
      currency: "USD",
      contactId: "cnt_demo_dijla",
      title: "شراء أجهزة بالآجل",
      date: isoDay(-2),
      dueDate: isoDay(10),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const demoBudgets: Budget[] = [
    {
      id: "bdg_demo_food",
      categoryId: "cat_food",
      currency: "IQD",
      monthlyLimit: 250_000,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "bdg_demo_groceries",
      categoryId: "cat_groceries",
      currency: "IQD",
      monthlyLimit: 400_000,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  await db.transaction(
    "rw",
    [db.wallets, db.contacts, db.transactions, db.budgets, db.settings],
    async () => {
      await Promise.all([
        db.wallets.clear(),
        db.contacts.clear(),
        db.transactions.clear(),
        db.budgets.clear(),
      ]);
      await db.wallets.bulkPut(demoWallets);
      await db.contacts.bulkPut(demoContacts);
      await db.transactions.bulkPut(demoTxs);
      await db.budgets.bulkPut(demoBudgets);
      const cur = (await db.settings.get("main")) || createDefaultSettings();
      await db.settings.put({
        ...cur,
        onboardingCompleted: true,
        isDemoDataLoaded: true,
        updatedAt: nowIso,
      });
    }
  );
}

/**
 * تصفير البيانات التجريبية والبدء بخزنة نظيفة تماماً
 */
export async function resetToCleanVault(): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction(
    "rw",
    [db.wallets, db.contacts, db.transactions, db.budgets, db.settings],
    async () => {
      await Promise.all([
        db.wallets.clear(),
        db.contacts.clear(),
        db.transactions.clear(),
        db.budgets.clear(),
      ]);
      await db.wallets.bulkPut([
        {
          id: "w_cash_iqd",
          name: "المحفظة النقدية (دينار)",
          type: "cash",
          currency: "IQD",
          initialBalance: 0,
          color: "#059669",
          icon: "Banknote",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: "w_cash_usd",
          name: "خزنة الدولار",
          type: "vault",
          currency: "USD",
          initialBalance: 0,
          color: "#D97706",
          icon: "Vault",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ]);
      const cur = (await db.settings.get("main")) || createDefaultSettings();
      await db.settings.put({
        ...cur,
        isDemoDataLoaded: false,
        onboardingCompleted: true,
        updatedAt: nowIso,
      });
    }
  );
}
