import React from 'react';
import { toPersianDigits } from '../../utils/formatters';

export const IRAN_PLATE_LETTERS: string[] = [
  'ب',
  'ج',
  'د',
  'س',
  'ص',
  'ط',
  'ق',
  'ل',
  'م',
  'ن',
  'و',
  'هـ',
  'ی',
  'الف',
  'پ',
  'ت',
  'ث',
  'ز',
  'ژ',
  'ش',
  'ع',
  'غ',
  'ف',
  'ک',
  'گ',
  'D',
  'S',
];

export interface CarPlateParts {
  left2: string;
  letter: string;
  middle3: string;
  iran2: string;
}

export interface MotoPlateParts {
  top3: string;
  bottom5: string;
}

const normalizeDigits = (val: string): string =>
  val
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());

const onlyAsciiDigits = (val: string, maxLen: number): string =>
  normalizeDigits(val).replace(/\D/g, '').slice(0, maxLen);

export const parseCarPlate = (raw?: string): CarPlateParts => {
  const cleaned = normalizeDigits(raw || '').trim();
  if (!cleaned) {
    return { left2: '', letter: 'ب', middle3: '', iran2: '' };
  }

  // Matches formats like "57 ت 975 ایران 20" or "57-ت-975-20"
  const matchWithIran = cleaned.match(
    /^(\d{1,2})\s*([^\d\s-]+)\s*(\d{1,3})\s*(?:ایران)?\s*(\d{1,2})?$/
  );
  if (matchWithIran) {
    const rawLetter = matchWithIran[2] === 'ه' ? 'هـ' : matchWithIran[2];
    return {
      left2: (matchWithIran[1] || '').slice(0, 2),
      letter: IRAN_PLATE_LETTERS.includes(rawLetter) ? rawLetter : 'ب',
      middle3: (matchWithIran[3] || '').slice(0, 3),
      iran2: (matchWithIran[4] || '').slice(0, 2),
    };
  }

  const digitGroups = cleaned.match(/\d+/g) || [];
  const letterMatch = cleaned.match(/[آ-یa-zA-Z]+/g)?.find((w) => w !== 'ایران');
  const resolvedLetter = letterMatch === 'ه' ? 'هـ' : letterMatch || 'ب';

  return {
    left2: (digitGroups[0] || '').slice(0, 2),
    letter: IRAN_PLATE_LETTERS.includes(resolvedLetter) ? resolvedLetter : 'ب',
    middle3: (digitGroups[1] || '').slice(0, 3),
    iran2: (digitGroups[2] || '').slice(0, 2),
  };
};

export const formatCarPlate = (parts: CarPlateParts): string => {
  const left2 = onlyAsciiDigits(parts.left2, 2);
  const middle3 = onlyAsciiDigits(parts.middle3, 3);
  const iran2 = onlyAsciiDigits(parts.iran2, 2);
  const letter = parts.letter || 'ب';

  if (!left2 && !middle3 && !iran2) return '';
  return `${left2 || '--'} ${letter} ${middle3 || '---'} ایران ${iran2 || '--'}`;
};

export const parseMotorcyclePlate = (raw?: string): MotoPlateParts => {
  const cleaned = normalizeDigits(raw || '').trim();
  if (!cleaned) {
    return { top3: '', bottom5: '' };
  }

  const partsMatch = cleaned.match(/^(\d{1,3})[\s\-/]+(\d{1,5})$/);
  if (partsMatch) {
    return {
      top3: partsMatch[1].slice(0, 3),
      bottom5: partsMatch[2].slice(0, 5),
    };
  }

  const allDigits = cleaned.replace(/\D/g, '');
  return {
    top3: allDigits.slice(0, 3),
    bottom5: allDigits.slice(3, 8),
  };
};

export const formatMotorcyclePlate = (parts: MotoPlateParts): string => {
  const top3 = onlyAsciiDigits(parts.top3, 3);
  const bottom5 = onlyAsciiDigits(parts.bottom5, 5);
  if (!top3 && !bottom5) return '';
  return `${top3}-${bottom5}`;
};

const IranBlueBand: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`bg-[#003399] text-[#FFFFFF] flex flex-col items-center justify-between shrink-0 select-none ${
      compact ? 'w-5 py-1 px-0.5' : 'w-7 py-1.5 px-1'
    }`}
  >
    <div className="w-full flex flex-col overflow-hidden rounded-[1px]">
      <span className="h-[2px] bg-[#239f40]" />
      <span className="h-[2px] bg-[#FFFFFF]" />
      <span className="h-[2px] bg-[#da0000]" />
    </div>
    <div
      className={`font-black leading-none tracking-tight text-center ${
        compact ? 'text-[6px]' : 'text-[7px]'
      }`}
    >
      <div>I.R.</div>
      <div>IRAN</div>
    </div>
  </div>
);

interface IranPlateInputProps {
  isMotorcycle: boolean;
  value: string;
  onChange: (formattedPlate: string) => void;
}

export const IranPlateInput: React.FC<IranPlateInputProps> = ({
  isMotorcycle,
  value,
  onChange,
}) => {
  if (isMotorcycle) {
    const parts = parseMotorcyclePlate(value);
    const updateMoto = (patch: Partial<MotoPlateParts>) => {
      const next = { ...parts, ...patch };
      onChange(formatMotorcyclePlate(next));
    };

    return (
      <div className="space-y-1.5">
        <div
          dir="ltr"
          className="inline-flex items-stretch rounded-xl border-2 border-[#1E293B] bg-[#FFFFFF] text-[#0F172A] overflow-hidden shadow-xs"
        >
          <IranBlueBand />
          <div className="flex flex-col items-center justify-center px-4 py-1.5 gap-1 min-w-[148px]">
            <input
              type="text"
              inputMode="numeric"
              maxLength={3}
              placeholder="141"
              value={parts.top3}
              onChange={(e) => updateMoto({ top3: onlyAsciiDigits(e.target.value, 3) })}
              aria-label="سه رقم بالای پلاک موتور"
              className="w-24 text-center font-extrabold text-base tracking-[0.22em] text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-md py-0.5 focus:outline-none focus:border-blue-600 tabular-nums"
            />
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder="22384"
              value={parts.bottom5}
              onChange={(e) => updateMoto({ bottom5: onlyAsciiDigits(e.target.value, 5) })}
              aria-label="پنج رقم پایین پلاک موتور"
              className="w-28 text-center font-extrabold text-base tracking-[0.18em] text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-md py-0.5 focus:outline-none focus:border-blue-600 tabular-nums"
            />
          </div>
        </div>
        <p className="text-[11px] text-[var(--hy-text-subtle)]">
          فرمت پلاک موتورسیکلت ایران: ردیف بالا ۳ رقم (مثلاً ۱۴۱) و ردیف پایین ۵ رقم (مثلاً ۲۲۳۸۴)
        </p>
      </div>
    );
  }

  const car = parseCarPlate(value);
  const updateCar = (patch: Partial<CarPlateParts>) => {
    const next = { ...car, ...patch };
    onChange(formatCarPlate(next));
  };

  return (
    <div className="space-y-1.5">
      <div
        dir="ltr"
        className="flex items-stretch rounded-xl border-2 border-[#1E293B] bg-[#FFFFFF] text-[#0F172A] overflow-hidden shadow-xs max-w-[350px]"
      >
        <IranBlueBand />
        <div className="flex-1 flex items-center justify-between gap-1.5 px-2.5 py-2">
          <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            placeholder="57"
            value={car.left2}
            onChange={(e) => updateCar({ left2: onlyAsciiDigits(e.target.value, 2) })}
            aria-label="دو رقم چپ پلاک"
            className="w-11 text-center font-extrabold text-base text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-md py-1 focus:outline-none focus:border-blue-600 tabular-nums"
          />

          <select
            value={car.letter}
            onChange={(e) => updateCar({ letter: e.target.value })}
            aria-label="حرف پلاک"
            dir="rtl"
            className="px-1.5 py-1 text-sm font-black text-[#0F172A] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md cursor-pointer focus:outline-none focus:border-blue-600"
          >
            {IRAN_PLATE_LETTERS.map((ltr) => (
              <option key={ltr} value={ltr}>
                {ltr}
              </option>
            ))}
          </select>

          <input
            type="text"
            inputMode="numeric"
            maxLength={3}
            placeholder="975"
            value={car.middle3}
            onChange={(e) => updateCar({ middle3: onlyAsciiDigits(e.target.value, 3) })}
            aria-label="سه رقم میانی پلاک"
            className="w-14 text-center font-extrabold text-base text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-md py-1 focus:outline-none focus:border-blue-600 tabular-nums"
          />
        </div>

        <div className="border-l-2 border-[#1E293B] px-2.5 py-1 flex flex-col items-center justify-center bg-[#F8FAFC] shrink-0">
          <span className="text-[10px] font-bold text-[#334155] leading-none mb-0.5">ایران</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={2}
            placeholder="20"
            value={car.iran2}
            onChange={(e) => updateCar({ iran2: onlyAsciiDigits(e.target.value, 2) })}
            aria-label="کد شهر پلاک ایران"
            className="w-10 text-center font-extrabold text-sm text-[#0F172A] bg-[#FFFFFF] border border-[#CBD5E1] rounded-md py-0.5 focus:outline-none focus:border-blue-600 tabular-nums"
          />
        </div>
      </div>
      <p className="text-[11px] text-[var(--hy-text-subtle)]">
        الگوی استاندارد پلاک ایران: مثلاً <span dir="ltr" className="font-semibold">57 ت 975 ایران 20</span>
      </p>
    </div>
  );
};

interface IranPlateBadgeProps {
  plateNumber?: string;
  isMotorcycle?: boolean;
}

export const IranPlateBadge: React.FC<IranPlateBadgeProps> = ({
  plateNumber,
  isMotorcycle = false,
}) => {
  if (!plateNumber || !plateNumber.trim()) {
    return <span className="text-xs font-semibold text-[var(--hy-text-muted)]">ثبت نشده</span>;
  }

  if (isMotorcycle) {
    const moto = parseMotorcyclePlate(plateNumber);
    if (!moto.top3 && !moto.bottom5) {
      return (
        <span className="text-xs font-bold text-[var(--hy-text)] tabular-nums">
          {toPersianDigits(plateNumber)}
        </span>
      );
    }
    return (
      <div
        dir="ltr"
        className="inline-flex items-stretch rounded-lg border-2 border-[#1E293B] bg-[#FFFFFF] text-[#0F172A] overflow-hidden shadow-2xs"
      >
        <IranBlueBand compact />
        <div className="px-2.5 py-0.5 flex flex-col items-center justify-center leading-tight tabular-nums font-extrabold text-xs">
          <span>{toPersianDigits(moto.top3 || '---')}</span>
          <span className="tracking-wider">{toPersianDigits(moto.bottom5 || '-----')}</span>
        </div>
      </div>
    );
  }

  const car = parseCarPlate(plateNumber);
  if (!car.left2 && !car.middle3 && !car.iran2) {
    return (
      <span className="text-xs font-bold text-[var(--hy-text)] tabular-nums">
        {toPersianDigits(plateNumber)}
      </span>
    );
  }

  return (
    <div
      dir="ltr"
      className="inline-flex items-stretch rounded-lg border-2 border-[#1E293B] bg-[#FFFFFF] text-[#0F172A] overflow-hidden shadow-2xs max-w-full"
    >
      <IranBlueBand compact />
      <div className="flex items-center gap-1 px-2 py-1 text-xs font-extrabold tabular-nums">
        <span>{toPersianDigits(car.left2 || '--')}</span>
        <span className="text-[11px] font-black px-0.5">{car.letter}</span>
        <span>{toPersianDigits(car.middle3 || '---')}</span>
      </div>
      <div className="border-l border-[#1E293B] px-1.5 py-0.5 flex flex-col items-center justify-center bg-[#F8FAFC] leading-none">
        <span className="text-[7px] font-bold text-[#334155]">ایران</span>
        <span className="text-[11px] font-extrabold tabular-nums">
          {toPersianDigits(car.iran2 || '--')}
        </span>
      </div>
    </div>
  );
};
