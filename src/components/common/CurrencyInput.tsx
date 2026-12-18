import React, { useState, useEffect } from 'react';
import { numberToPersianWords } from '../../utils/persianDate';
import {
  getActiveFormattingLanguage,
  toEnglishDigits,
  toPersianDigits,
} from '../../utils/formatters';

interface CurrencyInputProps {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  required?: boolean;
  placeholder?: string;
  min?: number;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  label,
  required = false,
  placeholder,
  min = 0,
}) => {
  const lang = getActiveFormattingLanguage();
  const isEn = lang === 'en';

  const formatWithCommas = (num: number) => {
    if (isNaN(num) || num <= 0) return '';
    return toPersianDigits(num.toLocaleString('en-US'), lang);
  };

  const [displayValue, setDisplayValue] = useState(formatWithCommas(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    setDisplayValue(formatWithCommas(value));
  }, [value, lang]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = toEnglishDigits(e.target.value);
    const rawVal = normalized.replace(/[^0-9]/g, '');
    const num = parseInt(rawVal, 10);

    if (isNaN(num) || num <= 0) {
      setDisplayValue('');
      onChange(0);
    } else {
      const safeNum = Math.max(min, num);
      setDisplayValue(toPersianDigits(safeNum.toLocaleString('en-US'), lang));
      onChange(safeNum);
    }
  };

  const resolvedPlaceholder =
    placeholder !== undefined
      ? toPersianDigits(placeholder, lang)
      : isEn
        ? 'e.g. 500,000'
        : 'مثال: ۵۰۰,۰۰۰';

  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
          {label} {required && <span className="text-[var(--hy-danger)]">*</span>}
        </label>
      )}

      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          dir="ltr"
          required={required}
          placeholder={isFocused ? '' : resolvedPlaceholder}
          value={displayValue}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={handleChange}
          className="hy-input w-full pl-14 pr-3.5 py-2 text-sm rounded-xl font-mono tabular-nums text-left shadow-2xs placeholder:text-[var(--hy-text-subtle)] placeholder:font-sans placeholder:text-xs"
        />
        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-xs text-[var(--hy-text-subtle)] font-sans">
          {isEn ? 'Toman' : 'تومان'}
        </div>
      </div>

      {value > 0 && !isEn && (
        <p className="text-[11px] text-[var(--hy-text-muted)] mt-1 truncate">
          به حروف: <span className="font-medium text-[var(--hy-text)]">{numberToPersianWords(value)}</span>
        </p>
      )}
    </div>
  );
};
