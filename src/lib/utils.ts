import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatShortDate(isoDate: string, lang: "ar" | "en"): string {
  if (!isoDate) return "";
  try {
    const d = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00` : isoDate);
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(d);
  } catch {
    return isoDate;
  }
}

export function formatDateTime(isoDate: string, lang: "ar" | "en"): string {
  if (!isoDate) return "";
  try {
    const d = new Date(isoDate);
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return isoDate;
  }
}

/**
 * قواعد الجمع العربي والإنجليزي الدقيقة (مفرد، مثنى، جمع قلة، تمييز)
 */
export function formatAccountCount(count: number, lang: "ar" | "en"): string {
  if (lang === "en") {
    return count === 1 ? "1 account" : `${count} accounts`;
  }
  if (count === 0) return "لا توجد حسابات";
  if (count === 1) return "حساب واحد";
  if (count === 2) return "حسابان";
  if (count >= 3 && count <= 10) return `${count} حسابات`;
  return `${count} حساباً`;
}

export function formatEntryCount(count: number, lang: "ar" | "en"): string {
  if (lang === "en") {
    return count === 1 ? "1 entry" : `${count} entries`;
  }
  if (count === 0) return "لا توجد حركات";
  if (count === 1) return "حركة واحدة";
  if (count === 2) return "حركتان";
  if (count >= 3 && count <= 10) return `${count} حركات`;
  return `${count} حركة`;
}

/**
 * نبضة لمسية خفيفة على الهواتف الداعمة دون إزعاج (تُحترم تفضيلات تقليل الحركة)
 */
export function triggerHaptic(durationMs = 8): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(durationMs);
    }
  } catch {
    // ignore on unsupported browsers
  }
}

/**
 * تنسيق فواصل الآلاف لحظياً داخل حقل المبلغ مع الحفاظ على دعم العمليات الحسابية (+ - * /)
 */
export function formatLiveMathInput(raw: string): string {
  const normalized = raw
    .replace(/,/g, "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/−/g, "-");
  return normalized.replace(/\d+(?:\.\d*)?/g, (match) => {
    const [intPart, decPart] = match.split(".");
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
  });
}

/**
 * تقييم قوة كلمة المرور (0 إلى 4) لمؤشر القوة البصري
 */
export function getPasswordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 10) score++;
  if (password.length >= 14) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  else if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) {
    if (score < 3 && password.length >= 10) score++;
  }
  return Math.min(4, Math.max(1, score)) as 0 | 1 | 2 | 3 | 4;
}

/**
 * حاسبة آمنة لتقييم العمليات البسيطة داخل خانة المبلغ (مثل 25000 + 15000 * 2) بدون eval
 */
export function evaluateSafeMath(expression: string): number | null {
  const cleaned = expression
    .replace(/,/g, "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\s+/g, "")
    // إزالة أي عامل متروك في النهاية أثناء الكتابة (مثل "25000+") لحساب الناتج الجزئي بأمان
    .replace(/[+\-*/]+$/, "");

  if (!cleaned || !/^[0-9+\-*/.()]+$/.test(cleaned)) {
    return null;
  }

  try {
    const tokens = cleaned.match(/(\d+(?:\.\d+)?|[+\-*/()])/g);
    if (!tokens) return null;

    let idx = 0;
    const parseExpr = (): number => {
      let left = parseTerm();
      while (idx < tokens.length && (tokens[idx] === "+" || tokens[idx] === "-")) {
        const op = tokens[idx++];
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseFactor();
      while (idx < tokens.length && (tokens[idx] === "*" || tokens[idx] === "/")) {
        const op = tokens[idx++];
        const right = parseFactor();
        if (op === "/" && right === 0) return NaN;
        left = op === "*" ? left * right : left / right;
      }
      return left;
    };

    const parseFactor = (): number => {
      const tok = tokens[idx];
      if (tok === "(") {
        idx++;
        const val = parseExpr();
        if (tokens[idx] === ")") idx++;
        return val;
      }
      if (tok === "-") {
        idx++;
        return -parseFactor();
      }
      idx++;
      return parseFloat(tok);
    };

    const result = parseExpr();
    if (!Number.isFinite(result) || idx !== tokens.length) return null;
    return Math.round(result * 100) / 100;
  } catch {
    return null;
  }
}
