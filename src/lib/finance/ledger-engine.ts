import {
  CURRENCIES,
  type Budget,
  type Contact,
  type CurrencyCode,
  type KanzSettings,
  type SharedLedgerEntry,
  type SharedLedgerPayload,
  type Transaction,
  type Wallet,
} from "@/types/kanz";

/**
 * محرك الحسابات المالية والموازنة (Pure Functions — 100% قابل للاختبار)
 */

export const DEFAULT_EXCHANGE_RATES_TO_USD: Record<CurrencyCode, number> = {
  USD: 1,
  IQD: 1500, // 1 USD = 1,500 IQD (قابل للتعديل من الإعدادات)
  SAR: 3.75,
  AED: 3.67,
  EGP: 49.5,
  JOD: 0.71,
  TRY: 36,
  EUR: 0.92,
};

/**
 * تحويل مبلغ من عملة إلى أخرى بالاعتماد على سعر الصرف المعتمد لدى المستخدم
 */
export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  usdToIqdRate: number,
  ratesToUsd: Record<CurrencyCode, number> = DEFAULT_EXCHANGE_RATES_TO_USD
): number {
  if (from === to) return amount;
  const effectiveRates: Record<CurrencyCode, number> = {
    ...DEFAULT_EXCHANGE_RATES_TO_USD,
    ...ratesToUsd,
    IQD: usdToIqdRate > 0 ? usdToIqdRate : DEFAULT_EXCHANGE_RATES_TO_USD.IQD,
    USD: 1,
  };
  const fromRate = effectiveRates[from] || 1;
  const toRate = effectiveRates[to] || 1;
  const inUsd = amount / fromRate;
  return inUsd * toRate;
}

/**
 * تنسيق المبلغ بأرقام دقيقة (0-9) مع رمز العملة المناسب للغة (د.ع بالعربية / IQD بالإنجليزية)
 * يمنع أي قصّ أو تقريب مخلّ للأرقام المالية!
 */
export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { hidden?: boolean; signed?: boolean; compact?: boolean; language?: "ar" | "en" }
): string {
  if (options?.hidden) {
    return "••••••";
  }
  const meta = CURRENCIES[currency] || CURRENCIES.IQD;
  const lang = options?.language || "ar";
  const symbol = lang === "en" ? meta.symbolEn : meta.symbolAr;
  const abs = Math.abs(amount);

  let formatted: string;
  if (options?.compact && abs >= 1_000_000) {
    formatted = new Intl.NumberFormat("en-US", {
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(abs);
  } else {
    formatted = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: meta.decimals === 0 ? 0 : abs % 1 === 0 ? 0 : meta.decimals,
      maximumFractionDigits: meta.decimals,
    }).format(abs);
  }

  const sign = amount < 0 ? "-" : options?.signed && amount > 0 ? "+" : "";
  if (currency === "USD" || currency === "EUR" || currency === "TRY") {
    return `${sign}${symbol}${formatted}`;
  }
  return `${sign}${formatted} ${symbol}`;
}

/**
 * تنسيق محاور الرسوم البيانية بشكل واضح ومختصر (مثل 1.5M، 450K)
 */
export function formatChartAxis(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const num = (value / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1);
    return `${num}M`;
  }
  if (abs >= 1_000) {
    const num = (value / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 0);
    return `${num}K`;
  }
  return String(value);
}

/**
 * حساب الرصيد الحالي لمحفظة محددة
 */
export function calculateWalletBalance(wallet: Wallet, transactions: Transaction[]): number {
  let balance = wallet.initialBalance;

  for (const tx of transactions) {
    if (tx.type === "income" && tx.walletId === wallet.id) {
      balance += tx.amount;
    } else if (tx.type === "expense" && tx.walletId === wallet.id) {
      balance -= tx.amount;
    } else if (tx.type === "transfer") {
      if (tx.walletId === wallet.id) {
        balance -= tx.amount;
      }
      if (tx.toWalletId === wallet.id) {
        balance += tx.toAmount ?? tx.amount;
      }
    } else if (tx.type === "debt_given" && tx.walletId === wallet.id) {
      // المال خرج من محفظتك إلى الشخص/الشركة
      balance -= tx.amount;
    } else if (tx.type === "debt_received" && tx.walletId === wallet.id) {
      // المال دخل إلى محفظتك من الشخص/الشركة
      balance += tx.amount;
    }
  }

  return Math.round(balance * 100) / 100;
}

/**
 * حساب إجمالي أرصدة المحافظ مجمّعة حسب العملة
 */
export function calculateWalletTotalsByCurrency(
  wallets: Wallet[],
  transactions: Transaction[]
): Partial<Record<CurrencyCode, number>> {
  const totals: Partial<Record<CurrencyCode, number>> = {};
  for (const w of wallets) {
    if (w.isArchived) continue;
    const bal = calculateWalletBalance(w, transactions);
    totals[w.currency] = Math.round(((totals[w.currency] || 0) + bal) * 100) / 100;
  }
  return totals;
}

/**
 * حساب أرصدة الديون لجهة معينة (فرد أو شركة) مفصولة حسب العملة
 * القيمة الموجبة (> 0): لك عنده (Receivable)
 * القيمة السالبة (< 0): عليك له (Payable)
 * صفر (= 0): مسدد (Settled)
 */
export function calculateContactBalances(
  contactId: string,
  transactions: Transaction[]
): Partial<Record<CurrencyCode, number>> {
  const balances: Partial<Record<CurrencyCode, number>> = {};

  for (const tx of transactions) {
    if (tx.contactId !== contactId) continue;
    if (tx.type !== "debt_given" && tx.type !== "debt_received") continue;

    const current = balances[tx.currency] || 0;
    const delta = tx.type === "debt_given" ? tx.amount : -tx.amount;
    balances[tx.currency] = Math.round((current + delta) * 100) / 100;
  }

  return balances;
}

export interface DebtSummary {
  /** إجمالي ما لك عند الآخرين لكل عملة (قيمة موجبة) */
  owedToYouByCurrency: Partial<Record<CurrencyCode, number>>;
  /** إجمالي ما عليك للآخرين لكل عملة (قيمة موجبة للعرض) */
  youOweByCurrency: Partial<Record<CurrencyCode, number>>;
  /** صافي الديون المحول للعملة الأساسية */
  netDebtInBase: number;
  owedToYouInBase: number;
  youOweInBase: number;
  individualsCount: number;
  companiesCount: number;
  overdueCount: number;
}

export function calculateDebtSummary(
  contacts: Contact[],
  transactions: Transaction[],
  settings: Pick<KanzSettings, "baseCurrency" | "usdToIqdRate" | "exchangeRatesToUsd">,
  nowIsoDate = new Date().toISOString().slice(0, 10)
): DebtSummary {
  const owedToYouByCurrency: Partial<Record<CurrencyCode, number>> = {};
  const youOweByCurrency: Partial<Record<CurrencyCode, number>> = {};

  let owedToYouInBase = 0;
  let youOweInBase = 0;

  for (const contact of contacts) {
    const balances = calculateContactBalances(contact.id, transactions);
    for (const [curr, bal] of Object.entries(balances) as [CurrencyCode, number][]) {
      if (bal > 0) {
        owedToYouByCurrency[curr] = Math.round(((owedToYouByCurrency[curr] || 0) + bal) * 100) / 100;
        owedToYouInBase += convertCurrency(
          bal,
          curr,
          settings.baseCurrency,
          settings.usdToIqdRate,
          settings.exchangeRatesToUsd
        );
      } else if (bal < 0) {
        const absVal = Math.abs(bal);
        youOweByCurrency[curr] = Math.round(((youOweByCurrency[curr] || 0) + absVal) * 100) / 100;
        youOweInBase += convertCurrency(
          absVal,
          curr,
          settings.baseCurrency,
          settings.usdToIqdRate,
          settings.exchangeRatesToUsd
        );
      }
    }
  }

  // عدد الديون المتأخرة التي لها تاريخ استحقاق فات وما زال على الجهة رصيد غير مسدد
  const unsettledContactIds = new Set<string>();
  for (const contact of contacts) {
    const balances = calculateContactBalances(contact.id, transactions);
    if (Object.values(balances).some((v) => Math.abs(v || 0) > 0.001)) {
      unsettledContactIds.add(contact.id);
    }
  }

  let overdueCount = 0;
  for (const tx of transactions) {
    if (
      (tx.type === "debt_given" || tx.type === "debt_received") &&
      tx.dueDate &&
      tx.dueDate < nowIsoDate &&
      tx.contactId &&
      unsettledContactIds.has(tx.contactId)
    ) {
      overdueCount++;
    }
  }

  return {
    owedToYouByCurrency,
    youOweByCurrency,
    owedToYouInBase: Math.round(owedToYouInBase * 100) / 100,
    youOweInBase: Math.round(youOweInBase * 100) / 100,
    netDebtInBase: Math.round((owedToYouInBase - youOweInBase) * 100) / 100,
    individualsCount: contacts.filter((c) => c.kind === "individual").length,
    companiesCount: contacts.filter((c) => c.kind === "company").length,
    overdueCount,
  };
}

/**
 * بناء كشف الحساب القابل للمشاركة (مشفراً بالرابط الحي) لعميل أو شركة معينة
 * يحسب الرصيد التراكمي لكل حركة ويُخفي الملاحظات الخاصة إذا اختار المستخدم ذلك.
 */
export function buildSharedLedgerPayload(
  contact: Contact,
  transactions: Transaction[],
  ownerName: string
): SharedLedgerPayload {
  const contactTxs = transactions
    .filter(
      (tx): tx is Transaction & { type: "debt_given" | "debt_received" } =>
        tx.contactId === contact.id &&
        (tx.type === "debt_given" || tx.type === "debt_received")
    )
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return a.createdAt.localeCompare(b.createdAt);
    });

  const runningByCurrency: Partial<Record<CurrencyCode, number>> = {};
  const entries: SharedLedgerEntry[] = [];

  for (const tx of contactTxs) {
    const prev = runningByCurrency[tx.currency] || 0;
    const next = Math.round((prev + (tx.type === "debt_given" ? tx.amount : -tx.amount)) * 100) / 100;
    runningByCurrency[tx.currency] = next;

    const showNotes = contact.shareIncludeNotes && !tx.isPrivateNote && !!tx.notes;
    entries.push({
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      currency: tx.currency,
      title: tx.title,
      notes: showNotes ? tx.notes : undefined,
      date: tx.date,
      dueDate: tx.dueDate,
      runningBalance: next,
    });
  }

  return {
    version: 1,
    ownerName: ownerName || "كنز",
    contactName: contact.name,
    contactKind: contact.kind,
    phone: contact.phone,
    companyRegNo: contact.companyRegNo,
    generatedAt: new Date().toISOString(),
    balancesByCurrency: runningByCurrency,
    entries: entries.reverse(), // الأحدث أولاً للعرض
  };
}

/**
 * حساب نسبة استهلاك الميزانيات للشهر الحالي
 */
export function calculateMonthlyBudgetProgress(
  budgets: Budget[],
  transactions: Transaction[],
  yearMonth: string // e.g., "2026-12"
) {
  return budgets.map((b) => {
    const spent = transactions
      .filter(
        (tx) =>
          tx.type === "expense" &&
          tx.categoryId === b.categoryId &&
          tx.currency === b.currency &&
          tx.date.startsWith(yearMonth)
      )
      .reduce((sum, tx) => sum + tx.amount, 0);

    const percent = b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0;
    return {
      budget: b,
      spent: Math.round(spent * 100) / 100,
      remaining: Math.round((b.monthlyLimit - spent) * 100) / 100,
      percent,
      isWarning: percent >= 80 && percent < 100,
      isExceeded: percent >= 100,
    };
  });
}

/**
 * توليد رسالة واتساب مهذبة واحترافية تتضمن الرصيد والرابط الحي
 */
export function buildWhatsAppReminderUrl(params: {
  phone?: string;
  contactName: string;
  ownerName: string;
  balancesByCurrency: Partial<Record<CurrencyCode, number>>;
  shareUrl?: string;
  language: "ar" | "en";
}): string {
  const { phone, contactName, ownerName, balancesByCurrency, shareUrl, language } = params;
  const nonZero = (Object.entries(balancesByCurrency) as [CurrencyCode, number][]).filter(
    ([, v]) => Math.abs(v) > 0.001
  );

  const lines: string[] = [];
  if (language === "ar") {
    lines.push(`مرحباً ${contactName}،`);
    lines.push(`إليك ملخص حسابك المحدّث مع ${ownerName || "كنز"}:`);
    if (nonZero.length === 0) {
      lines.push(`✅ الرصيد الحالي: مسدّد بالكامل (0).`);
    } else {
      for (const [curr, val] of nonZero) {
        const label = val > 0 ? "مستحق عليك" : "رصيد لك";
        lines.push(`• ${label}: ${formatMoney(Math.abs(val), curr)}`);
      }
    }
    if (shareUrl) {
      lines.push("");
      lines.push("يمكنك متابعة كشف حسابك والحركات بشكل مباشر ومشفّر من خلال الرابط التالي:");
      lines.push(shareUrl);
    }
  } else {
    lines.push(`Hello ${contactName},`);
    lines.push(`Here is your updated account summary with ${ownerName || "Kanz"}:`);
    if (nonZero.length === 0) {
      lines.push(`✅ Current balance: Fully settled (0).`);
    } else {
      for (const [curr, val] of nonZero) {
        const label = val > 0 ? "Amount due" : "Your credit";
        lines.push(`• ${label}: ${formatMoney(Math.abs(val), curr)}`);
      }
    }
    if (shareUrl) {
      lines.push("");
      lines.push("View your live encrypted statement directly here:");
      lines.push(shareUrl);
    }
  }

  const text = encodeURIComponent(lines.join("\n"));
  const cleanPhone = (phone || "").replace(/[^\d]/g, "");
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}
