/**
 * Jalali (Solar Hijri) Date Utilities
 */

export const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const PERSIAN_WEEK_DAYS = [
  'ش',
  'ی',
  'د',
  'س',
  'چ',
  'پ',
  'ج',
];

export const PERSIAN_WEEK_DAYS_FULL = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
];

export const isPersianLeapYear = (year: number): boolean => {
  const breaks = [1399, 1403, 1408, 1412, 1416, 1420];
  if (breaks.includes(year)) return true;
  // Standard 33-year cycle fallback
  const mod = year % 33;
  return [1, 5, 9, 13, 17, 22, 26, 30].includes(mod);
};

export const getDaysInPersianMonth = (monthIndex: number, year: number): number => {
  // 0 to 5 (Farvardin to Shahrivar) have 31 days
  if (monthIndex < 6) return 31;
  // 6 to 10 (Mehr to Bahman) have 30 days
  if (monthIndex < 11) return 30;
  // Esfand has 29 days (or 30 in leap years)
  return isPersianLeapYear(year) ? 30 : 29;
};

// Parse a date string like "۱۴۰۳/۰۸/۲۵" or "1403/08/25" into year, month, day
export const parsePersianDate = (dateStr?: string) => {
  if (!dateStr) {
    const today = getTodayPersian();
    return { year: today.year, month: today.month, day: today.day };
  }

  // Convert Persian/Arabic numbers to English if any
  const englishStr = dateStr
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    .replace(/[-.]/g, '/');

  const parts = englishStr.split('/');
  if (parts.length >= 3) {
    const year = parseInt(parts[0], 10) || 1405;
    const month = Math.min(12, Math.max(1, parseInt(parts[1], 10) || 1));
    const day = Math.min(31, Math.max(1, parseInt(parts[2], 10) || 1));
    return { year, month, day };
  }
  const today = getTodayPersian();
  return { year: today.year, month: today.month, day: today.day };
};

// Format year, month, day into standard date string respecting app language
export const formatToPersianDateStr = (year: number, month: number, day: number): string => {
  const m = month < 10 ? `0${month}` : `${month}`;
  const d = day < 10 ? `0${day}` : `${day}`;

  const isEn =
    (typeof document !== 'undefined' && document.documentElement.lang === 'en') ||
    (typeof localStorage !== 'undefined' && localStorage.getItem('homeyar_language') === '"en"');

  if (isEn) {
    return `${year}/${m}/${d}`;
  }

  const toPersian = (num: number | string) =>
    num.toString().replace(/[0-9]/g, (w) => '۰۱۲۳۴۵۶۷۸۹'[+w]);

  return `${toPersian(year)}/${toPersian(m)}/${toPersian(d)}`;
};

// Get current Solar Hijri (Jalali) date from system clock
export const getTodayPersian = () => {
  try {
    const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(new Date());
    const year = parseInt(parts.find((p) => p.type === 'year')?.value || '1405', 10);
    const month = parseInt(parts.find((p) => p.type === 'month')?.value || '8', 10);
    const day = parseInt(parts.find((p) => p.type === 'day')?.value || '22', 10);
    return {
      year,
      month,
      day,
      str: formatToPersianDateStr(year, month, day),
    };
  } catch {
    return { year: 1405, month: 8, day: 22, str: '۱۴۰۵/۰۸/۲۲' };
  }
};

// Convert Jalali (year, month, day) to Julian Day Number for exact arithmetic & weekday calculation
export const jalaliToJulianDay = (jy: number, jm: number, jd: number): number => {
  const epbase = jy - (jy >= 0 ? 474 : 473);
  const epyear = 474 + (epbase % 2820);
  return (
    jd +
    (jm <= 7 ? (jm - 1) * 31 : (jm - 1) * 30 + 6) +
    Math.floor((epyear * 682 - 110) / 2816) +
    (epyear - 1) * 365 +
    Math.floor(epbase / 2820) * 1029983 +
    (1948320 - 1)
  );
};

// Returns 0 for شنبه (Saturday), 1 for یکشنبه ... 6 for جمعه (Friday)
export const getPersianMonthFirstWeekday = (year: number, month: number): number => {
  const jdn = jalaliToJulianDay(year, month, 1);
  // JDN % 7: 0=Monday, 1=Tuesday, 2=Wednesday, 3=Thursday, 4=Friday, 5=Saturday, 6=Sunday
  const dow = (jdn + 2) % 7; // Shift so Saturday = 0, Sunday = 1, ..., Friday = 6
  return dow;
};

// Returns difference in days: targetDate - referenceDate (negative means overdue)
export const getDaysUntilPersianDate = (targetDateStr: string, referenceDateStr?: string): number => {
  const target = parsePersianDate(targetDateStr);
  const ref = referenceDateStr ? parsePersianDate(referenceDateStr) : getTodayPersian();
  const targetJdn = jalaliToJulianDay(target.year, target.month, target.day);
  const refJdn = jalaliToJulianDay(ref.year, ref.month, ref.day);
  return targetJdn - refJdn;
};

// Advance a Jalali date string by N months while clamping to valid month days
export const addPersianMonths = (dateStr: string, monthsToAdd: number): string => {
  const parsed = parsePersianDate(dateStr);
  const totalZeroBasedMonths = parsed.year * 12 + (parsed.month - 1) + monthsToAdd;
  const nextYear = Math.floor(totalZeroBasedMonths / 12);
  const nextMonthZeroBased = ((totalZeroBasedMonths % 12) + 12) % 12;
  const nextMonth = nextMonthZeroBased + 1;
  const maxDays = getDaysInPersianMonth(nextMonthZeroBased, nextYear);
  const nextDay = Math.min(parsed.day, maxDays);
  return formatToPersianDateStr(nextYear, nextMonth, nextDay);
};

// Number to Persian words converter for money
export const numberToPersianWords = (num: number): string => {
  if (isNaN(num) || num <= 0) return 'صفر تومان';

  const units = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
  const teens = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
  const tens = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
  const hundreds = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
  const scales = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون'];

  function convertGroup(n: number): string {
    const h = Math.floor(n / 100);
    const remainder = n % 100;
    const t = Math.floor(remainder / 10);
    const u = remainder % 10;

    const parts: string[] = [];
    if (h > 0) parts.push(hundreds[h]);
    if (t === 1) {
      parts.push(teens[u]);
    } else {
      if (t > 1) parts.push(tens[t]);
      if (u > 0) parts.push(units[u]);
    }
    return parts.join(' و ');
  }

  const chunks: number[] = [];
  let temp = num;
  while (temp > 0) {
    chunks.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const words: string[] = [];
  for (let i = chunks.length - 1; i >= 0; i--) {
    const chunk = chunks[i];
    if (chunk > 0) {
      const text = convertGroup(chunk);
      const scale = scales[i];
      words.push(scale ? `${text} ${scale}` : text);
    }
  }

  return `${words.join(' و ')} تومان`;
};
