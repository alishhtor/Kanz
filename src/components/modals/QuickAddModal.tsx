"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Delete,
  Lock,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import {
  ALL_CURRENCY_CODES,
  CURRENCIES,
  type ContactKind,
  type CurrencyCode,
  type TransactionType,
} from "@/types/kanz";
import {
  calculateContactBalances,
  convertCurrency,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import { getBalanceSummaryCopy } from "@/lib/finance/debt-wording";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  cn,
  evaluateSafeMath,
  formatLiveMathInput,
  formatShortDate,
  todayIsoDate,
  triggerHaptic,
} from "@/lib/utils";
import type { QuickAddTriggerOptions } from "@/components/layout/AppShell";

interface QuickAddModalProps {
  open: boolean;
  options?: QuickAddTriggerOptions;
  onClose: () => void;
}

type MainTab = "expense" | "income" | "debt" | "transfer";

const PRESETS_IQD = [5_000, 10_000, 25_000, 50_000, 100_000];
const PRESETS_USD = [10, 25, 50, 100, 500];

function yesterdayIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function QuickAddModal({ open, options, onClose }: QuickAddModalProps) {
  const {
    wallets,
    contacts,
    transactions,
    categories,
    settings,
    t,
    saveTransaction,
    deleteTransaction,
    saveContact,
    showToast,
  } = useKanz();

  const isAr = settings.language === "ar";
  const lang = settings.language;
  const editTx = options?.editTx;

  const [type, setType] = useState<TransactionType>("expense");
  const [amountExpr, setAmountExpr] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("IQD");
  const [walletId, setWalletId] = useState<string>("");
  const [toWalletId, setToWalletId] = useState<string>("");
  const [toAmount, setToAmount] = useState<string>("");
  const [contactId, setContactId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [date, setDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  // Progressive disclosure & built-in numpad states
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [numpadCollapsed, setNumpadCollapsed] = useState(false);

  const [inlineContactOpen, setInlineContactOpen] = useState(false);
  const [newContactName, setNewContactName] = useState("");
  const [newContactKind, setNewContactKind] = useState<ContactKind>("individual");

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);
  const wasOpenRef = useRef(false);
  const backspaceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backspaceLongPressedRef = useRef(false);

  const mainTab: MainTab =
    type === "debt_given" || type === "debt_received" ? "debt" : type;

  // تهيئة النموذج مرة واحدة فقط عند الفتح (لا تمسح المدخلات أثناء الكتابة)
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setInlineContactOpen(false);
    setNewContactName("");
    setShowAllCategories(false);
    setNumpadCollapsed(false);

    if (editTx) {
      setType(editTx.type);
      setAmountExpr(formatLiveMathInput(String(editTx.amount)));
      setCurrency(editTx.currency);
      setWalletId(editTx.walletId || "");
      setToWalletId(editTx.toWalletId || "");
      setToAmount(editTx.toAmount ? String(editTx.toAmount) : "");
      setContactId(editTx.contactId || "");
      setCategoryId(editTx.categoryId || "");
      setTitle(editTx.title);
      setNotes(editTx.notes || "");
      setIsPrivateNote(Boolean(editTx.isPrivateNote));
      setDate(editTx.date);
      setDueDate(editTx.dueDate || "");
      setMoreOptionsOpen(Boolean(editTx.notes || editTx.dueDate || editTx.date !== todayIsoDate()));
      return;
    }

    const initialType = options?.type || "expense";
    setType(initialType);
    setAmountExpr(options?.amount ? formatLiveMathInput(String(options.amount)) : "");
    setTitle(options?.title || "");
    setNotes("");
    setIsPrivateNote(false);
    setDate(todayIsoDate());
    setDueDate("");
    setMoreOptionsOpen(false);
    setContactId(options?.contactId || contacts[0]?.id || "");
    if (options?.categoryId) {
      setCategoryId(options.categoryId);
    }

    const chosenWallet =
      (options?.walletId && activeWallets.find((w) => w.id === options.walletId)) ||
      activeWallets[0];

    if (initialType === "debt_given" || initialType === "debt_received") {
      setWalletId(options?.walletId || "");
      const chosenContact = contacts.find((c) => c.id === options?.contactId) || contacts[0];
      setCurrency(
        options?.currency || chosenContact?.defaultCurrency || settings.baseCurrency || "IQD"
      );
    } else {
      setWalletId(chosenWallet?.id || "");
      setCurrency(
        options?.currency || chosenWallet?.currency || settings.baseCurrency || "IQD"
      );
    }
    const secondWallet = activeWallets.find((w) => w.id !== chosenWallet?.id) || activeWallets[1];
    setToWalletId(secondWallet?.id || "");
    setToAmount("");
  }, [open, editTx, options, activeWallets, contacts, settings.baseCurrency]);

  // ترتيب الفئات حسب الأكثر استخداماً (أكثر 5 فئات أولاً)
  const sortedCategories = useMemo(() => {
    const catType = type === "income" ? "income" : "expense";
    const usageCount = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.categoryId) {
        usageCount.set(tx.categoryId, (usageCount.get(tx.categoryId) || 0) + 1);
      }
    }
    return categories
      .filter((c) => c.type === catType)
      .sort((a, b) => (usageCount.get(b.id) || 0) - (usageCount.get(a.id) || 0));
  }, [categories, transactions, type]);

  useEffect(() => {
    if (sortedCategories.length > 0 && !sortedCategories.some((c) => c.id === categoryId)) {
      setCategoryId(sortedCategories[0].id);
    }
  }, [sortedCategories, categoryId]);

  // آخر 4 عملاء تم التعامل معهم كـ Quick Chips
  const recentContacts = useMemo(() => {
    const seen = new Set<string>();
    const ordered: typeof contacts = [];
    for (const tx of transactions) {
      if (tx.contactId && !seen.has(tx.contactId)) {
        const found = contacts.find((c) => c.id === tx.contactId);
        if (found) {
          seen.add(tx.contactId);
          ordered.push(found);
        }
      }
      if (ordered.length >= 4) break;
    }
    for (const c of contacts) {
      if (ordered.length >= 4) break;
      if (!seen.has(c.id)) {
        seen.add(c.id);
        ordered.push(c);
      }
    }
    return ordered;
  }, [contacts, transactions]);

  const evaluatedAmount = useMemo(() => evaluateSafeMath(amountExpr), [amountExpr]);
  const hasMathOperator = /[+\-−×÷*/]/.test(amountExpr);

  // التحويل التلقائي لمبلغ التحويل بين محفظتين بعملتين مختلفتين
  useEffect(() => {
    if (type !== "transfer" || !evaluatedAmount) return;
    const fromW = activeWallets.find((w) => w.id === walletId);
    const toW = activeWallets.find((w) => w.id === toWalletId);
    if (!fromW || !toW) return;
    if (fromW.currency === toW.currency) {
      setToAmount(String(evaluatedAmount));
    } else {
      const converted = convertCurrency(
        evaluatedAmount,
        fromW.currency,
        toW.currency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
      setToAmount(String(Math.round(converted * 100) / 100));
    }
  }, [
    type,
    evaluatedAmount,
    walletId,
    toWalletId,
    activeWallets,
    settings.usdToIqdRate,
    settings.exchangeRatesToUsd,
  ]);

  const isDebt = type === "debt_given" || type === "debt_received";
  const isTransfer = type === "transfer";
  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === contactId),
    [contacts, contactId]
  );

  // معاينة الرصيد الجديد بعد الحفظ في الديون (تقضي بنسبة 100% على أخطاء الإدخال العكسي!)
  const projectedDebtPreview = useMemo(() => {
    if (!isDebt || !selectedContact || !evaluatedAmount || evaluatedAmount <= 0) return null;
    const currentBalances = calculateContactBalances(selectedContact.id, transactions);
    let baseBal = currentBalances[currency] || 0;

    // إذا كنا نعدّل حركة دين موجودة، نطرح أثرها القديم أولاً
    if (
      editTx &&
      editTx.contactId === selectedContact.id &&
      editTx.currency === currency &&
      (editTx.type === "debt_given" || editTx.type === "debt_received")
    ) {
      const oldDelta = editTx.type === "debt_given" ? editTx.amount : -editTx.amount;
      baseBal = Math.round((baseBal - oldDelta) * 100) / 100;
    }

    const newDelta = type === "debt_given" ? evaluatedAmount : -evaluatedAmount;
    const projected = Math.round((baseBal + newDelta) * 100) / 100;
    const copy = getBalanceSummaryCopy(projected, currency, {
      perspective: "owner",
      contactKind: selectedContact.kind,
      contactName: selectedContact.name,
      ownerName: settings.ownerDisplayName,
      language: lang,
    });
    return { projected, copy };
  }, [isDebt, selectedContact, evaluatedAmount, transactions, currency, editTx, type, settings.ownerDisplayName, lang]);

  // أزرار الإدخال داخل لوحة الأرقام المدمجة
  const handleNumpadInput = useCallback(
    (token: string) => {
      triggerHaptic(6);
      if (token === "C") {
        setAmountExpr("");
        return;
      }
      if (token === "=") {
        const val = evaluateSafeMath(amountExpr);
        if (val !== null) {
          setAmountExpr(formatLiveMathInput(String(val)));
        }
        return;
      }
      if (token === "BS") {
        setAmountExpr((prev) => {
          const raw = prev.replace(/,/g, "");
          if (!raw) return "";
          return formatLiveMathInput(raw.slice(0, -1));
        });
        return;
      }
      if (token === "+" || token === "−" || token === "×" || token === "÷") {
        setAmountExpr((prev) => {
          const trimmed = prev.trim();
          if (!trimmed) return "";
          if (/[+\-−×÷*/]$/.test(trimmed)) {
            return trimmed.slice(0, -1) + token;
          }
          return `${trimmed}${token}`;
        });
        return;
      }
      setAmountExpr((prev) => {
        const raw = prev.replace(/,/g, "");
        // منع نقطتين عشريتين داخل نفس الرقم
        if (token === ".") {
          const lastNum = raw.split(/[+\-−×÷*/]/).pop() || "";
          if (lastNum.includes(".")) return prev;
          return formatLiveMathInput(lastNum === "" ? `${raw}0.` : `${raw}.`);
        }
        if ((token === "000" || token === "00") && (raw === "" || /[+\-−×÷*/]$/.test(raw))) {
          return prev;
        }
        return formatLiveMathInput(raw + token);
      });
    },
    [amountExpr]
  );

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (saving) return;
      if (!evaluatedAmount || evaluatedAmount <= 0) {
        showToast(isAr ? "يرجى إدخال مبلغ صحيح" : "Please enter a valid amount");
        return;
      }
      if (isDebt && !contactId) {
        showToast(
          isAr ? "اختر شخصاً أو شركة (أو أضف واحداً من الزر +)" : "Select or add a person/company"
        );
        return;
      }
      if (isTransfer && (!walletId || !toWalletId || walletId === toWalletId)) {
        showToast(isAr ? "اختر محفظتين مختلفتين للتحويل" : "Select two different wallets");
        return;
      }

      setSaving(true);
      try {
        const toW = activeWallets.find((w) => w.id === toWalletId);
        const selectedCat = categories.find((c) => c.id === categoryId);

        const fallbackTitle =
          title.trim() ||
          (isDebt
            ? type === "debt_given"
              ? isAr
                ? `قيد على ${selectedContact?.name || ""}`
                : `Debit — ${selectedContact?.name || ""}`
              : isAr
                ? `سداد / قيد لـ ${selectedContact?.name || ""}`
                : `Credit — ${selectedContact?.name || ""}`
            : isTransfer
              ? t.tx.transfer
              : isAr
                ? selectedCat?.nameAr || t.tx[type]
                : selectedCat?.nameEn || t.tx[type]);

        await saveTransaction({
          id: editTx?.id,
          type,
          amount: evaluatedAmount,
          currency,
          walletId: walletId || undefined,
          toWalletId: isTransfer ? toWalletId : undefined,
          toAmount: isTransfer ? Number(toAmount) || evaluatedAmount : undefined,
          toCurrency: isTransfer ? toW?.currency : undefined,
          contactId: isDebt ? contactId : undefined,
          categoryId: !isDebt && !isTransfer ? categoryId : undefined,
          title: fallbackTitle,
          notes: notes.trim() || undefined,
          isPrivateNote: isDebt ? isPrivateNote : false,
          date,
          dueDate: isDebt && dueDate ? dueDate : undefined,
        });

        triggerHaptic(10);
        showToast(
          editTx
            ? isAr
              ? "تم تحديث الحركة بنجاح"
              : "Transaction updated"
            : isAr
              ? "تم حفظ الحركة بنجاح"
              : "Transaction saved"
        );
        onClose();
      } finally {
        setSaving(false);
      }
    },
    [
      saving,
      evaluatedAmount,
      isDebt,
      contactId,
      isTransfer,
      walletId,
      toWalletId,
      activeWallets,
      categories,
      categoryId,
      title,
      type,
      selectedContact,
      isAr,
      t.tx,
      saveTransaction,
      editTx,
      currency,
      toAmount,
      notes,
      isPrivateNote,
      date,
      dueDate,
      showToast,
      onClose,
    ]
  );

  // دعم الكتابة المباشرة بلوحة المفاتيح الفيزيائية على الحاسوب (دون تداخل مع حقول النص)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTextField) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleNumpadInput(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        handleNumpadInput(".");
      } else if (e.key === "+") {
        e.preventDefault();
        handleNumpadInput("+");
      } else if (e.key === "-") {
        e.preventDefault();
        handleNumpadInput("−");
      } else if (e.key === "*") {
        e.preventDefault();
        handleNumpadInput("×");
      } else if (e.key === "/") {
        e.preventDefault();
        handleNumpadInput("÷");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleNumpadInput("BS");
      } else if (e.key === "Delete") {
        e.preventDefault();
        handleNumpadInput("C");
      } else if (e.key === "=") {
        e.preventDefault();
        handleNumpadInput("=");
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (hasMathOperator) {
          handleNumpadInput("=");
        } else {
          void handleSubmit();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleNumpadInput, handleSubmit, hasMathOperator]);

  const handleMainTabChange = (nextTab: MainTab) => {
    triggerHaptic(5);
    if (nextTab === "debt") {
      if (type !== "debt_given" && type !== "debt_received") {
        setType("debt_given");
      }
      if (!contactId && contacts[0]) setContactId(contacts[0].id);
      return;
    }
    setType(nextTab);
    if (!walletId && activeWallets[0]) {
      setWalletId(activeWallets[0].id);
      setCurrency(activeWallets[0].currency);
    }
  };

  const handleWalletChipClick = (id: string) => {
    triggerHaptic(5);
    setWalletId(id);
    const w = activeWallets.find((item) => item.id === id);
    if (w) setCurrency(w.currency);
  };

  const handleCurrencyToggle = () => {
    triggerHaptic(5);
    const nextCurr: CurrencyCode = currency === "IQD" ? "USD" : "IQD";
    setCurrency(nextCurr);
    if (!isDebt) {
      const matchingWallet = activeWallets.find((w) => w.currency === nextCurr);
      if (matchingWallet) setWalletId(matchingWallet.id);
    }
  };

  const handleQuickCreateContact = async () => {
    if (!newContactName.trim()) return;
    const created = await saveContact({
      name: newContactName.trim(),
      kind: newContactKind,
      defaultCurrency: currency,
    });
    setContactId(created.id);
    setNewContactName("");
    setInlineContactOpen(false);
    setNumpadCollapsed(false);
    showToast(isAr ? `تمت إضافة ${created.name}` : `Added ${created.name}`);
  };

  // زر ⌫: نقرة قصيرة تحذف رقماً، والضغط المطوّل (450ms) يمسح المبلغ بالكامل
  const startBackspaceHold = () => {
    backspaceLongPressedRef.current = false;
    backspaceTimerRef.current = setTimeout(() => {
      backspaceLongPressedRef.current = true;
      triggerHaptic(14);
      setAmountExpr("");
    }, 450);
  };

  const endBackspaceHold = (triggerShortTap: boolean) => {
    if (backspaceTimerRef.current) {
      clearTimeout(backspaceTimerRef.current);
      backspaceTimerRef.current = null;
    }
    if (triggerShortTap && !backspaceLongPressedRef.current) {
      handleNumpadInput("BS");
    }
  };

  const presets = currency === "USD" ? PRESETS_USD : PRESETS_IQD;
  const visibleCategories = showAllCategories ? sortedCategories : sortedCategories.slice(0, 5);

  // التأكيد الذكي داخل زر الحفظ (Confirmation-in-CTA)
  const ctaConfig = useMemo(() => {
    const formatted =
      evaluatedAmount && evaluatedAmount > 0
        ? formatMoney(evaluatedAmount, currency, { language: lang })
        : "";
    const sep = formatted ? ` — ${formatted}` : "";

    if (type === "expense") {
      return {
        label: editTx
          ? isAr
            ? `تحديث مصروف${sep}`
            : `Update Expense${sep}`
          : isAr
            ? `حفظ مصروف${sep}`
            : `Save Expense${sep}`,
        className: "bg-rose-600 hover:bg-rose-700 shadow-rose-600/25",
      };
    }
    if (type === "income") {
      return {
        label: editTx
          ? isAr
            ? `تحديث دخل${sep}`
            : `Update Income${sep}`
          : isAr
            ? `حفظ دخل${sep}`
            : `Save Income${sep}`,
        className: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25",
      };
    }
    if (type === "debt_given") {
      const target = selectedContact ? ` (${selectedContact.name})` : "";
      return {
        label: isAr ? `تسجيل عليه${target}${sep}` : `Record Debit${target}${sep}`,
        className: "bg-amber-600 hover:bg-amber-700 shadow-amber-600/25",
      };
    }
    if (type === "debt_received") {
      const target = selectedContact ? ` ${isAr ? "من" : "from"} ${selectedContact.name}` : "";
      return {
        label: isAr ? `تسجيل دفعة${target}${sep}` : `Record Payment${target}${sep}`,
        className: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25",
      };
    }
    return {
      label: isAr ? `تأكيد تحويل${sep}` : `Confirm Transfer${sep}`,
      className: "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/25",
    };
  }, [type, evaluatedAmount, currency, lang, editTx, isAr, selectedContact]);

  const modalTitle = editTx
    ? isAr
      ? "تعديل الحركة المالية"
      : "Edit Transaction"
    : t.tx.quickAddTitle;

  const mainTabs: Array<{ id: MainTab; label: string; activeClass: string }> = [
    { id: "expense", label: t.tx.expense, activeClass: "bg-rose-600 text-white shadow-xs" },
    { id: "income", label: t.tx.income, activeClass: "bg-emerald-600 text-white shadow-xs" },
    {
      id: "debt",
      label: isAr ? "دين / سداد" : "Debt",
      activeClass: "bg-amber-600 text-white shadow-xs",
    },
    { id: "transfer", label: t.tx.transfer, activeClass: "bg-indigo-600 text-white shadow-xs" },
  ];

  const today = todayIsoDate();
  const yesterday = yesterdayIsoDate();

  return (
    <ModalDialog open={open} onClose={onClose} titleLabel={modalTitle} maxWidthClass="max-w-md">
      {/* Header + 4 Single-Row Tabs */}
      <div className="shrink-0 border-b border-[var(--border-subtle)] px-4 pb-2.5 pt-2.5">
        <div className="mx-auto mb-2 h-1.5 w-11 rounded-full bg-[var(--border-subtle)] sm:hidden" />
        <div className="flex items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-4 gap-1 rounded-2xl bg-[var(--bg-muted)] p-1">
            {mainTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleMainTabChange(tab.id)}
                className={cn(
                  "min-h-[38px] rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition active:scale-95 sm:text-xs",
                  mainTab === tab.id
                    ? tab.activeClass
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* محوّل ثنائي صريح تحت تبويب دين / سداد */}
        {isDebt && (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setType("debt_given");
              }}
              className={cn(
                "rounded-xl border px-2.5 py-1.5 text-start transition",
                type === "debt_given"
                  ? "border-amber-500/50 bg-amber-500/12 text-amber-800 dark:text-amber-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-secondary)]"
              )}
            >
              <div className="text-xs font-bold">
                {isAr ? "تسجيل عليه" : "Record Debit"}
              </div>
              <div className="text-[10px] opacity-80">
                {isAr ? "أعطيته مبلغاً / بضاعة بالآجل" : "Gave cash / goods on credit"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setType("debt_received");
              }}
              className={cn(
                "rounded-xl border px-2.5 py-1.5 text-start transition",
                type === "debt_received"
                  ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-secondary)]"
              )}
            >
              <div className="text-xs font-bold">
                {isAr ? "تسجيل له / سداد" : "Record Credit / Payment"}
              </div>
              <div className="text-[10px] opacity-80">
                {isAr ? "استلمت منه دفعة أو بضاعة" : "Received payment / supply"}
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Main Area (Amount-First + Compact Chips + Optional Title) */}
      <form
        id="kanz-quick-add-form"
        onSubmit={handleSubmit}
        className="kanz-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-3"
      >
        {/* Oversized Amount Display — لا يفتح لوحة النظام على الهاتف، ويعيد فتح لوحة الأرقام المدمجة عند النقر */}
        <div
          role="textbox"
          aria-label={t.common.amount}
          tabIndex={0}
          onClick={() => {
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
            setNumpadCollapsed(false);
          }}
          className="cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3.5 py-2.5 transition hover:border-emerald-500/40"
        >
          <div className="flex items-center justify-between gap-2">
            {/* Inline Currency Toggle + Other Currencies Select */}
            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={handleCurrencyToggle}
                aria-label={isAr ? "تبديل دينار / دولار" : "Toggle IQD / USD"}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] shadow-2xs transition hover:border-emerald-500"
              >
                <span>{currency === "IQD" ? (isAr ? "د.ع" : "IQD") : CURRENCIES[currency].symbolEn}</span>
                <ArrowLeftRight className="h-3 w-3 text-emerald-500" />
                <span className="text-[10px] text-[var(--text-secondary)]">
                  {currency === "IQD" ? "$" : isAr ? "د.ع" : "IQD"}
                </span>
              </button>

              <select
                aria-label={t.common.currency}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="h-[34px] w-14 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 text-[11px] font-bold text-[var(--text-secondary)] outline-none"
              >
                {ALL_CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            {/* 40px Oversized Amount Readout */}
            <div
              dir="ltr"
              className="tabular-nums min-w-0 flex-1 truncate text-end text-[32px] font-bold leading-none tracking-tight sm:text-[38px]"
            >
              {amountExpr ? (
                <span>{amountExpr}</span>
              ) : (
                <span className="opacity-25">0</span>
              )}
            </div>
          </div>

          {/* Calculator Live Preview Line */}
          {evaluatedAmount !== null && evaluatedAmount > 0 && hasMathOperator && (
            <p
              dir="ltr"
              className="tabular-nums mt-1 text-end text-xs font-bold text-emerald-600 dark:text-emerald-400"
            >
              = {formatMoney(evaluatedAmount, currency, { language: lang })}
            </p>
          )}

          {/* Live Projected Debt Balance Preview */}
          {projectedDebtPreview && (
            <div className="mt-2 rounded-xl bg-emerald-500/10 px-2.5 py-1.5 text-center text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              {isAr ? "سيصبح الرصيد بعد الحفظ:" : "Balance after saving:"}{" "}
              {Math.abs(projectedDebtPreview.projected) < 0.001 ? (
                <span>{projectedDebtPreview.copy.badge}</span>
              ) : (
                <>
                  <bdi dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                    {formatMoney(Math.abs(projectedDebtPreview.projected), currency, {
                      language: lang,
                    })}
                  </bdi>{" "}
                  <span>
                    ({projectedDebtPreview.copy.shortTag} — {selectedContact?.name})
                  </span>
                </>
              )}
            </div>
          )}

          {/* Quick Amount Presets */}
          <div
            className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            {presets.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  triggerHaptic(5);
                  setAmountExpr(formatLiveMathInput(String(val)));
                }}
                dir="ltr"
                className="tabular-nums shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] transition hover:border-emerald-500 hover:text-emerald-600 active:scale-95"
              >
                {val.toLocaleString("en-US")}
              </button>
            ))}
          </div>
        </div>

        {/* Contact Quick Chips (for Debt) */}
        {isDebt && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                {t.tx.contact}
              </span>
              <button
                type="button"
                onClick={() => {
                  setInlineContactOpen((v) => !v);
                  setNumpadCollapsed(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                <Plus className="h-3 w-3" />
                <span>{isAr ? "حساب جديد" : "New Contact"}</span>
              </button>
            </div>

            {inlineContactOpen ? (
              <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewContactKind("individual")}
                    className={cn(
                      "flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold",
                      newContactKind === "individual"
                        ? "bg-emerald-600 text-white"
                        : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                    )}
                  >
                    <User className="h-3.5 w-3.5" />
                    {t.debts.individual}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewContactKind("company")}
                    className={cn(
                      "flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold",
                      newContactKind === "company"
                        ? "bg-amber-600 text-white"
                        : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                    )}
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    {t.debts.company}
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    onFocus={() => setNumpadCollapsed(true)}
                    aria-label={t.debts.namePlaceholder}
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    placeholder={t.debts.namePlaceholder}
                    className="min-h-[40px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleQuickCreateContact()}
                    className="min-h-[40px] rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white"
                  >
                    {t.common.add}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                {recentContacts.length > 0 && (
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                    {recentContacts.map((c) => {
                      const active = contactId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(5);
                            setContactId(c.id);
                            setCurrency(c.defaultCurrency);
                          }}
                          className={cn(
                            "inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition",
                            active
                              ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                          )}
                        >
                          <span
                            className={cn(
                              "h-2 w-2 rounded-full",
                              active ? "bg-emerald-500" : "bg-[var(--border-subtle)]"
                            )}
                          />
                          <span>{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {contacts.length > 4 && (
                  <select
                    aria-label={t.tx.contact}
                    value={contactId}
                    onChange={(e) => {
                      setContactId(e.target.value);
                      const found = contacts.find((c) => c.id === e.target.value);
                      if (found) setCurrency(found.defaultCurrency);
                    }}
                    className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 text-xs font-semibold outline-none"
                  >
                    <option value="">
                      {isAr ? "-- كل الجهات (أفراد وشركات) --" : "-- All contacts --"}
                    </option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.kind === "company" ? t.debts.company : t.debts.individual})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        )}

        {/* Horizontal Wallet Chips */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)]">
              {isTransfer ? t.tx.fromWallet : t.tx.wallet}:
            </span>
            <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto pb-0.5">
              {isDebt && (
                <button
                  type="button"
                  onClick={() => handleWalletChipClick("")}
                  className={cn(
                    "inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                    walletId === ""
                      ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                  )}
                >
                  <span>{isAr ? "بدون محفظة (آجل)" : "Ledger Only"}</span>
                </button>
              )}
              {activeWallets.map((w) => {
                const active = walletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleWalletChipClick(w.id)}
                    className={cn(
                      "inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                      active
                        ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: w.color }}
                    />
                    <span>{w.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {isTransfer && (
            <div className="flex items-center gap-2 pt-1">
              <span className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)]">
                {t.tx.toWallet}:
              </span>
              <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto pb-0.5">
                {activeWallets
                  .filter((w) => w.id !== walletId)
                  .map((w) => {
                    const active = toWalletId === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic(5);
                          setToWalletId(w.id);
                        }}
                        className={cn(
                          "inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                          active
                            ? "border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                            : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: w.color }}
                        />
                        <span>{w.name}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* Top 5 Most-Used Categories Chips + "+ الكل" */}
        {!isDebt && !isTransfer && (
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)]">
              {t.tx.category}:
            </span>
            <div className="no-scrollbar flex flex-1 flex-wrap gap-1.5">
              {visibleCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(5);
                      setCategoryId(cat.id);
                    }}
                    className={cn(
                      "inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                      selected
                        ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                    )}
                  >
                    <span
                      className="flex h-4.5 w-4.5 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon name={cat.icon} className="h-2.5 w-2.5" />
                    </span>
                    <span>{isAr ? cat.nameAr : cat.nameEn}</span>
                  </button>
                );
              })}

              {sortedCategories.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories((v) => !v)}
                  className="inline-flex min-h-[32px] items-center rounded-full border border-dashed border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:border-emerald-500"
                >
                  {showAllCategories ? (isAr ? "أقل" : "Less") : isAr ? "+ الكل" : "+ All"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Description Input — الحقل الوحيد الذي يفتح لوحة مفاتيح النظام ويطوي لوحة الأرقام مؤقتاً */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label={t.common.title}
            value={title}
            onFocus={() => setNumpadCollapsed(true)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isAr
                ? "البيان أو رقم الفاتورة (اختياري)..."
                : "Description or invoice # (optional)..."
            }
            className="min-h-[40px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/55 px-3 text-xs font-medium outline-none focus:border-emerald-500"
          />
          {numpadCollapsed && (
            <button
              type="button"
              onClick={() => {
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
                setNumpadCollapsed(false);
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-emerald-600/15 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isAr ? "تم" : "Done"}</span>
            </button>
          )}
        </div>

        {/* Progressive Disclosure: خيارات إضافية (مطوية افتراضياً) */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30">
          <button
            type="button"
            onClick={() => setMoreOptionsOpen((v) => !v)}
            className="flex min-h-[38px] w-full items-center justify-between px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
          >
            <span>
              {isAr ? "خيارات إضافية" : "More options"} (
              {date === today
                ? isAr
                  ? "اليوم"
                  : "Today"
                : date === yesterday
                  ? isAr
                    ? "أمس"
                    : "Yesterday"
                  : formatShortDate(date, lang)}
              {notes ? ` · ${isAr ? "ملاحظة" : "Note"}` : ""}
              {dueDate ? ` · ${isAr ? "استحقاق" : "Due"}` : ""})
            </span>
            {moreOptionsOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {moreOptionsOpen && (
            <div className="space-y-2.5 border-t border-[var(--border-subtle)] p-3">
              {/* Quick Today / Yesterday + Date */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDate(today)}
                  className={cn(
                    "min-h-[34px] rounded-lg px-2.5 text-xs font-bold",
                    date === today
                      ? "bg-emerald-600 text-white"
                      : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                  )}
                >
                  {isAr ? "اليوم" : "Today"}
                </button>
                <button
                  type="button"
                  onClick={() => setDate(yesterday)}
                  className={cn(
                    "min-h-[34px] rounded-lg px-2.5 text-xs font-bold",
                    date === yesterday
                      ? "bg-emerald-600 text-white"
                      : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                  )}
                >
                  {isAr ? "أمس" : "Yesterday"}
                </button>
                <input
                  type="date"
                  aria-label={t.common.date}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-h-[34px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-semibold outline-none"
                />
              </div>

              {isTransfer && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {t.tx.receivedAmount}
                  </label>
                  <input
                    type="number"
                    step="any"
                    dir="ltr"
                    onFocus={() => setNumpadCollapsed(true)}
                    value={toAmount}
                    onChange={(e) => setToAmount(e.target.value)}
                    className="tabular-nums min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-bold outline-none"
                  />
                </div>
              )}

              {isDebt && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {t.common.dueDate} ({t.common.optional})
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="min-h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs outline-none"
                  />
                </div>
              )}

              <div>
                <textarea
                  rows={2}
                  aria-label={t.common.notes}
                  onFocus={() => setNumpadCollapsed(true)}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isAr ? "ملاحظة إضافية (اختياري)..." : "Additional note (optional)..."}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                />
                {isDebt && (
                  <label className="mt-1.5 flex min-h-[34px] cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={isPrivateNote}
                      onChange={(e) => setIsPrivateNote(e.target.checked)}
                      className="h-4 w-4 rounded accent-emerald-600"
                    />
                    <Lock className="h-3 w-3" />
                    <span>{t.common.privateNote}</span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      </form>

      {/* Built-in Numpad & Calculator (dir="ltr", 48px+ keys, 000 for IQD / 00 for USD, long-press ⌫ clear) */}
      {!numpadCollapsed && (
        <div
          dir="ltr"
          className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-muted)]/45 px-4 pb-2 pt-2.5"
        >
          <div className="grid grid-cols-4 gap-1.5">
            {["1", "2", "3"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleNumpadInput(d)}
                className="tabular-nums h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-lg font-bold transition active:scale-95 active:bg-emerald-500/15"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              aria-label={isAr ? "مسح (اضغط مطولاً للمسح الكامل)" : "Backspace (hold to clear)"}
              onPointerDown={startBackspaceHold}
              onPointerUp={() => endBackspaceHold(true)}
              onPointerLeave={() => endBackspaceHold(false)}
              onPointerCancel={() => endBackspaceHold(false)}
              className="flex h-12 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 transition active:scale-95 dark:text-rose-400"
            >
              <Delete className="h-5 w-5" />
            </button>

            {["4", "5", "6"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleNumpadInput(d)}
                className="tabular-nums h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-lg font-bold transition active:scale-95 active:bg-emerald-500/15"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              aria-label="+"
              onClick={() => handleNumpadInput("+")}
              className="h-12 rounded-xl border border-emerald-500/25 bg-emerald-500/12 text-xl font-bold text-emerald-700 transition active:scale-95 dark:text-emerald-300"
            >
              +
            </button>

            {["7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleNumpadInput(d)}
                className="tabular-nums h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-lg font-bold transition active:scale-95 active:bg-emerald-500/15"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              aria-label="−"
              onClick={() => handleNumpadInput("−")}
              className="h-12 rounded-xl border border-emerald-500/25 bg-emerald-500/12 text-xl font-bold text-emerald-700 transition active:scale-95 dark:text-emerald-300"
            >
              −
            </button>

            <button
              type="button"
              onClick={() => handleNumpadInput(currency === "IQD" ? "000" : "00")}
              className="tabular-nums h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-sm font-bold text-emerald-700 transition active:scale-95 dark:text-emerald-300"
            >
              {currency === "IQD" ? "000" : "00"}
            </button>
            <button
              type="button"
              onClick={() => handleNumpadInput("0")}
              className="tabular-nums h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-lg font-bold transition active:scale-95 active:bg-emerald-500/15"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => handleNumpadInput(".")}
              className="h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xl font-bold transition active:scale-95"
            >
              .
            </button>
            <button
              type="button"
              onClick={() => handleNumpadInput(hasMathOperator ? "=" : "C")}
              className={cn(
                "h-12 rounded-xl text-base font-bold transition active:scale-95",
                hasMathOperator
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
              )}
            >
              {hasMathOperator ? "=" : "C"}
            </button>
          </div>
        </div>
      )}

      {/* Confirmation-in-CTA Sticky Footer */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
        <div className="flex gap-2">
          {editTx && (
            <button
              type="button"
              onClick={async () => {
                await deleteTransaction(editTx.id);
                onClose();
              }}
              aria-label={t.common.delete}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-600 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-4.5 w-4.5" />
            </button>
          )}

          <button
            type="submit"
            form="kanz-quick-add-form"
            disabled={saving}
            className={cn(
              "min-h-[48px] flex-1 rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-lg transition active:scale-[0.98] disabled:opacity-50",
              ctaConfig.className
            )}
          >
            {saving ? "..." : ctaConfig.label}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
