import { formatMoney } from "@/lib/finance/ledger-engine";
import type { ContactKind, CurrencyCode } from "@/types/kanz";

export type LedgerPerspective = "owner" | "client";

export interface LedgerPerspectiveInput {
  perspective: LedgerPerspective;
  contactKind: ContactKind;
  contactName: string;
  ownerName: string;
  language: "ar" | "en";
}

export interface BalanceSummaryCopy {
  /** الشارة الصريحة بدون أي إشارات + أو - */
  badge: string;
  /** الجملة الكاملة التي تذكر اسمَي الطرفين بوضوح تام */
  detail: string;
  /** الوسم المختصر داخل عمود الرصيد التراكمي */
  shortTag: string;
  /** نبرة اللون الموحّدة */
  tone: "debit" | "credit" | "settled";
}

export interface DebtEntryWording {
  label: string;
  sublabel?: string;
  tone: "debit" | "credit" | "supplier";
}

/**
 * محرك «الخطاب الثنائي الصريح» (Dual-Perspective Explicit Wording):
 * يفصل تماماً بين منظور المالك ومنظور العميل (مع تكييف النبرة بين «فرد» و«شركة/مؤسسة»)
 * ويلغي إشارات + و - من كشوفات الديون لمنع أي التباس محاسبي.
 */
export function getLedgerPerspectiveMeta(input: LedgerPerspectiveInput) {
  const { perspective, contactKind, contactName, ownerName, language } = input;
  const isAr = language === "ar";
  const isCompany = contactKind === "company";

  const pageTitle =
    perspective === "owner"
      ? isAr
        ? `كشف حساب: ${contactName}`
        : `Account Statement: ${contactName}`
      : isCompany
        ? isAr
          ? `كشف حساب ${contactName} — لدى ${ownerName}`
          : `${contactName} Statement — with ${ownerName}`
        : isAr
          ? `كشف حسابك لدى ${ownerName}`
          : `Your Statement with ${ownerName}`;

  const debitCol =
    perspective === "owner"
      ? isAr
        ? "عليه"
        : "Debit"
      : isCompany
        ? isAr
          ? "على الشركة"
          : "Charged"
        : isAr
          ? "عليك"
          : "You Owe";

  const creditCol =
    perspective === "owner"
      ? isAr
        ? "له"
        : "Credit"
      : isCompany
        ? isAr
          ? "للشركة"
          : "Credit / Paid"
        : isAr
          ? "لك"
          : "Paid / Credit";

  return {
    pageTitle,
    debitCol,
    creditCol,
    ownerGaveActionTitle: isAr ? "تسجيل عليه" : "Record Debit",
    ownerGaveActionSub: isAr
      ? "أعطيته مبلغاً / بضاعة بالآجل"
      : "You gave cash or goods on credit",
    ownerReceivedActionTitle: isAr ? "تسجيل له / سداد" : "Record Credit / Payment",
    ownerReceivedActionSub: isAr
      ? "استلمت منه دفعة أو بضاعة"
      : "You received a payment or supply",
  };
}

/**
 * صياغة صافي الرصيد أو الرصيد التراكمي بدون إشارات + أو -
 * القيمة الموجبة (> 0): العميل مدين للمالك (للمالك عند العميل)
 * القيمة السالبة (< 0): المالك مدين للعميل/المورد (على المالك للعميل)
 */
export function getBalanceSummaryCopy(
  balance: number,
  currency: CurrencyCode,
  input: LedgerPerspectiveInput,
  options?: { hidden?: boolean }
): BalanceSummaryCopy {
  const { perspective, contactKind, contactName, ownerName, language } = input;
  const isAr = language === "ar";
  const isCompany = contactKind === "company";
  const formatted = formatMoney(Math.abs(balance), currency, {
    hidden: options?.hidden,
    language,
  });

  if (Math.abs(balance) < 0.001) {
    if (perspective === "owner") {
      return {
        badge: isAr ? "مسدّد بالكامل" : "Fully Settled",
        detail: isAr
          ? "الحساب خالص — لا توجد مبالغ مستحقة"
          : "Account is settled — no balance due",
        shortTag: isAr ? "مسدّد" : "Settled",
        tone: "settled",
      };
    }
    return {
      badge: isCompany
        ? isAr
          ? "الحساب مسدّد بالكامل"
          : "Account Fully Settled"
        : isAr
          ? "حسابك مسدّد بالكامل"
          : "Your Account Is Settled",
      detail: isCompany
        ? isAr
          ? "لا توجد مبالغ مستحقة بين الطرفين"
          : "No outstanding balance between both parties"
        : isAr
          ? "لا توجد أي مبالغ مستحقة عليك أو لك"
          : "No amounts owed by you or to you",
      shortTag: isAr ? "مسدّد" : "Settled",
      tone: "settled",
    };
  }

  // balance > 0 => العميل مدين للمالك
  if (balance > 0) {
    if (perspective === "owner") {
      return {
        badge: isAr ? "لك عنده" : "Owed to You",
        detail: isAr
          ? `مبلغ مستحق لك على ${contactName}: ${formatted}`
          : `Amount owed to you by ${contactName}: ${formatted}`,
        shortTag: isAr ? "لك عنده" : "Owed to you",
        tone: "credit",
      };
    }
    if (isCompany) {
      return {
        badge: isAr ? "رصيد مستحق على الشركة" : "Balance Due by Company",
        detail: isAr
          ? `إجمالي المستحق على ${contactName} لصالح ${ownerName}: ${formatted}`
          : `Total due by ${contactName} to ${ownerName}: ${formatted}`,
        shortTag: isAr ? "على الشركة" : "Due",
        tone: "debit",
      };
    }
    return {
      badge: isAr ? "مستحق عليك" : "Amount Due",
      detail: isAr
        ? `المبلغ المستحق عليك لصالح ${ownerName}: ${formatted}`
        : `Amount you owe to ${ownerName}: ${formatted}`,
      shortTag: isAr ? "عليك" : "You owe",
      tone: "debit",
    };
  }

  // balance < 0 => المالك مدين للعميل أو المورد
  if (perspective === "owner") {
    return {
      badge: isAr ? "عليك له" : "You Owe",
      detail: isAr
        ? `مبلغ مستحق عليك لصالح ${contactName}: ${formatted}`
        : `Amount you owe to ${contactName}: ${formatted}`,
      shortTag: isAr ? "عليك له" : "You owe",
      tone: "debit",
    };
  }
  if (isCompany) {
    return {
      badge: isAr ? "رصيد مستحق للشركة" : "Credit Due to Company",
      detail: isAr
        ? `إجمالي المستحق لصالح ${contactName} بذمة ${ownerName}: ${formatted}`
        : `Total owed to ${contactName} by ${ownerName}: ${formatted}`,
      shortTag: isAr ? "للشركة" : "Credit",
      tone: "credit",
    };
  }
  return {
    badge: isAr ? "رصيد لك" : "Your Credit",
    detail: isAr
      ? `المبلغ المستحق لك بذمة ${ownerName}: ${formatted}`
      : `Amount owed to you by ${ownerName}: ${formatted}`,
    shortTag: isAr ? "لك" : "Credit",
    tone: "credit",
  };
}

/**
 * تسمية ذكية لكل حركة دين بناءً على الرصيد السابق قبل الحركة (السياق المحاسبي الفعلي)
 * للتمييز الواضح بين: قيد دين جديد، دفعة سداد من العميل، توريد/قيد للمورد، أو سداد من المالك.
 */
export function getDebtEntryWording(params: {
  type: "debt_given" | "debt_received";
  amount: number;
  runningBalance: number;
  perspective: LedgerPerspective;
  contactKind: ContactKind;
  ownerName: string;
  language: "ar" | "en";
}): DebtEntryWording {
  const { type, amount, runningBalance, perspective, contactKind, ownerName, language } = params;
  const isAr = language === "ar";
  const isCompany = contactKind === "company";

  const delta = type === "debt_given" ? amount : -amount;
  const prevBalance = Math.round((runningBalance - delta) * 100) / 100;

  if (type === "debt_given") {
    // إذا كان الرصيد السابق سالباً (< 0)، فالمالك يسدّد ديناً كان عليه للعميل/المورد
    if (prevBalance < -0.001) {
      if (perspective === "owner") {
        return {
          label: isAr ? "سداد منك له" : "Payment by You",
          tone: "credit",
        };
      }
      return {
        label: isCompany
          ? isAr
            ? `دفعة سداد من ${ownerName}`
            : `Payment from ${ownerName}`
          : isAr
            ? `دفعة مستلمة من ${ownerName}`
            : `Payment received from ${ownerName}`,
        tone: "credit",
      };
    }

    // قيد جديد على العميل (سلفة / فاتورة آجل / تسليم)
    if (perspective === "owner") {
      return {
        label: isAr ? "قيد عليه" : "Charged (Debit)",
        tone: "debit",
      };
    }
    return {
      label: isCompany
        ? isAr
          ? "قيد على الشركة"
          : "Charged to Company"
        : isAr
          ? "قيد عليك"
          : "Charged to You",
      sublabel: isCompany
        ? isAr
          ? `بضاعة / دفعة من ${ownerName}`
          : `Supply / charge by ${ownerName}`
        : isAr
          ? `استلمتَ من ${ownerName}`
          : `From ${ownerName}`,
      tone: "debit",
    };
  }

  // type === "debt_received"
  // إذا كان الرصيد السابق موجباً (> 0)، فالعميل يدفع لتسديد دين سابق عليه
  if (prevBalance > 0.001) {
    if (perspective === "owner") {
      return {
        label: isAr ? "دفعة سداد منه" : "Payment Received",
        tone: "credit",
      };
    }
    return {
      label: isCompany
        ? isAr
          ? "دفعة سداد من الشركة"
          : "Company Payment"
        : isAr
          ? "دفعة مسدّدة منك"
          : "Your Payment",
      tone: "credit",
    };
  }

  // الرصيد السابق <= 0 => المالك أخذ سلفة أو اشترى بالآجل من المورد/الشركة
  if (perspective === "owner") {
    return {
      label: isAr ? "قيد له (عليك)" : "Credit to Contact",
      tone: "supplier",
    };
  }
  return {
    label: isCompany
      ? isAr
        ? "قيد للشركة"
        : "Company Credit"
      : isAr
        ? "قيد لك"
        : "Credit to You",
    sublabel: isCompany
      ? isAr
        ? "توريد / فاتورة"
        : "Supply / Invoice"
      : isAr
        ? `على ${ownerName}`
        : `Owed by ${ownerName}`,
    tone: "supplier",
  };
}
