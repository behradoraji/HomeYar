import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronRight, ChevronLeft } from 'lucide-react';
import {
  PERSIAN_MONTHS,
  PERSIAN_WEEK_DAYS,
  getDaysInPersianMonth,
  parsePersianDate,
  formatToPersianDateStr,
  getTodayPersian,
  getPersianMonthFirstWeekday,
} from '../../utils/persianDate';
import { toPersianDigits } from '../../utils/formatters';

interface PersianDatePickerProps {
  value: string;
  onChange: (dateStr: string) => void;
  label?: string;
  required?: boolean;
  placeholder?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export const PersianDatePicker: React.FC<PersianDatePickerProps> = ({
  value,
  onChange,
  label,
  required = false,
  placeholder = 'انتخاب تاریخ...',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const today = getTodayPersian();
  const initial = parsePersianDate(value || today.str);
  const [currentYear, setCurrentYear] = useState(initial.year);
  const [currentMonth, setCurrentMonth] = useState(initial.month); // 1-12
  const [selectedDay, setSelectedDay] = useState(initial.day);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 8,
    width: 288,
    maxHeight: 360,
  });

  useEffect(() => {
    if (value) {
      const parsed = parsePersianDate(value);
      setCurrentYear(parsed.year);
      setCurrentMonth(parsed.month);
      setSelectedDay(parsed.day);
    }
  }, [value]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const popoverWidth = Math.min(288, vw - margin * 2);
    const estimatedHeight = 320;

    // In RTL, prefer aligning the right edge of popover with trigger's right edge,
    // then clamp strictly inside [margin, vw - popoverWidth - margin]
    let left = rect.right - popoverWidth;
    if (left < margin) left = margin;
    if (left + popoverWidth > vw - margin) {
      left = Math.max(margin, vw - popoverWidth - margin);
    }

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    let top = rect.bottom + 6;
    let maxHeight = Math.min(360, spaceBelow);

    if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
      const availableHeight = Math.min(360, spaceAbove);
      maxHeight = availableHeight;
      top = Math.max(margin, rect.top - Math.min(estimatedHeight, availableHeight) - 6);
    } else if (spaceBelow < 220 && spaceAbove <= spaceBelow) {
      // Very short viewport: center vertically as safely as possible
      maxHeight = Math.max(200, vh - margin * 2);
      top = Math.max(margin, Math.min(rect.bottom + 6, vh - maxHeight - margin));
    }

    setCoords({
      top,
      left,
      width: popoverWidth,
      maxHeight: Math.max(200, maxHeight),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleReposition = () => updatePosition();
    const handleClickOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('pointerdown', handleClickOutside);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [isOpen, updatePosition]);

  const daysInMonth = getDaysInPersianMonth(currentMonth - 1, currentYear);
  const firstWeekdayOffset = getPersianMonthFirstWeekday(currentYear, currentMonth);

  const minYear = Math.min(1400, currentYear - 2);
  const maxYear = Math.max(1410, currentYear + 3);
  const yearOptions = Array.from(
    { length: maxYear - minYear + 1 },
    (_, idx) => minYear + idx
  );

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    setSelectedDay(day);
    const dateStr = formatToPersianDateStr(currentYear, currentMonth, day);
    onChange(dateStr);
    setIsOpen(false);
  };

  const handleQuickSelect = (type: 'today' | 'tomorrow' | 'nextWeek' | 'endOfMonth') => {
    const now = getTodayPersian();
    let y = now.year;
    let m = now.month;
    let d = now.day;

    if (type === 'tomorrow') {
      const maxD = getDaysInPersianMonth(m - 1, y);
      if (d < maxD) {
        d += 1;
      } else {
        d = 1;
        m = m === 12 ? 1 : m + 1;
        if (m === 1) y += 1;
      }
    } else if (type === 'nextWeek') {
      const maxD = getDaysInPersianMonth(m - 1, y);
      if (d + 7 <= maxD) {
        d += 7;
      } else {
        d = d + 7 - maxD;
        m = m === 12 ? 1 : m + 1;
        if (m === 1) y += 1;
      }
    } else if (type === 'endOfMonth') {
      d = getDaysInPersianMonth(m - 1, y);
    }

    setCurrentYear(y);
    setCurrentMonth(m);
    setSelectedDay(d);
    onChange(formatToPersianDateStr(y, m, d));
    setIsOpen(false);
  };

  const parsedValue = value ? parsePersianDate(value) : null;

  const popoverElement = isOpen ? (
    <div
      ref={popoverRef}
      data-datepicker-portal="true"
      dir="rtl"
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        maxHeight: `${coords.maxHeight}px`,
      }}
      className="z-[70] bg-[var(--hy-surface-elevated)] rounded-2xl shadow-2xl border border-[var(--hy-border-strong)] p-3 text-xs text-[var(--hy-text)] overflow-y-auto animate-in fade-in duration-150"
    >
      {/* Month / Year header */}
      <div className="flex items-center justify-between gap-1 pb-2 mb-2 border-b border-[var(--hy-border)]">
        <button
          type="button"
          onClick={handlePrevMonth}
          className="p-1 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)] rounded-md cursor-pointer shrink-0"
          title="ماه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1 font-bold text-[var(--hy-text)] min-w-0">
          <select
            value={currentMonth}
            onChange={(e) => setCurrentMonth(Number(e.target.value))}
            className="hy-input rounded px-1.5 py-0.5 text-xs font-semibold cursor-pointer max-w-[105px]"
          >
            {PERSIAN_MONTHS.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={currentYear}
            onChange={(e) => setCurrentYear(Number(e.target.value))}
            className="hy-input rounded px-1.5 py-0.5 text-xs font-semibold cursor-pointer tabular-nums"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {toPersianDigits(yr)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          className="p-1 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)] rounded-md cursor-pointer shrink-0"
          title="ماه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Weekday labels */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[var(--hy-text-subtle)] mb-1 [&>*]:min-w-0">
        {PERSIAN_WEEK_DAYS.map((wd, idx) => (
          <span key={wd} className={idx === 6 ? 'text-[var(--hy-danger)]' : ''}>
            {wd}
          </span>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1 text-center [&>*]:min-w-0">
        {Array.from({ length: firstWeekdayOffset }, (_, i) => (
          <div key={`empty-${i}`} className="h-9 sm:h-7 w-full" />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
          const isSelected =
            parsedValue !== null &&
            day === selectedDay &&
            parsedValue.month === currentMonth &&
            parsedValue.year === currentYear;
          const isToday =
            day === today.day &&
            currentMonth === today.month &&
            currentYear === today.year;
          const isFriday = (firstWeekdayOffset + day - 1) % 7 === 6;

          return (
            <button
              key={day}
              type="button"
              onClick={() => handleSelectDay(day)}
              className={`h-9 sm:h-7 w-full max-w-[36px] sm:max-w-[32px] rounded-lg text-xs flex items-center justify-center transition-colors cursor-pointer tabular-nums mx-auto ${
                isSelected
                  ? 'hy-btn-primary font-bold shadow-xs'
                  : isToday
                  ? 'hy-btn-soft font-bold ring-1 ring-[var(--hy-primary-soft-border)]'
                  : isFriday
                  ? 'hover:bg-[var(--hy-danger-soft)] text-[var(--hy-danger)]'
                  : 'hover:bg-[var(--hy-surface-muted)] text-[var(--hy-text)]'
              }`}
            >
              {toPersianDigits(day)}
            </button>
          );
        })}
      </div>

      {/* Quick selections */}
      <div className="pt-2.5 mt-2 border-t border-[var(--hy-border)] flex flex-wrap gap-1.5 text-[10px]">
        <button
          type="button"
          onClick={() => handleQuickSelect('today')}
          className="px-2.5 py-1.5 sm:py-0.5 bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer"
        >
          امروز
        </button>
        <button
          type="button"
          onClick={() => handleQuickSelect('tomorrow')}
          className="px-2.5 py-1.5 sm:py-0.5 bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer"
        >
          فردا
        </button>
        <button
          type="button"
          onClick={() => handleQuickSelect('nextWeek')}
          className="px-2.5 py-1.5 sm:py-0.5 bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer"
        >
          هفته بعد
        </button>
        <button
          type="button"
          onClick={() => handleQuickSelect('endOfMonth')}
          className="px-2.5 py-1.5 sm:py-0.5 bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer mr-auto"
        >
          پایان ماه
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="relative w-full">
      {label && (
        <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
          {label} {required && <span className="text-[var(--hy-danger)]">*</span>}
        </label>
      )}

      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="hy-input w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl cursor-pointer shadow-2xs"
      >
        <span className={value ? 'font-medium tabular-nums text-[var(--hy-text)]' : 'text-[var(--hy-text-subtle)]'}>
          {value ? toPersianDigits(value) : placeholder}
        </span>
        <Calendar className="w-4 h-4 text-[var(--hy-text-subtle)] shrink-0" />
      </button>

      {typeof document !== 'undefined' && popoverElement
        ? createPortal(popoverElement, document.body)
        : null}
    </div>
  );
};
