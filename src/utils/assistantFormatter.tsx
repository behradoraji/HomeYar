import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { toPersianDigits } from './formatters';

export const renderAssistantInlineBold = (text: string, isUser: boolean) => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={idx}
          className={
            isUser
              ? 'font-bold text-[var(--hy-primary-contrast)]'
              : 'font-bold text-[var(--hy-text)]'
          }
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

export const renderAssistantRichText = (text: string, isUser: boolean, compact = false) => {
  const lines = text.split(/\r?\n/);

  return (
    <div className={`${compact ? 'space-y-1 text-[11.5px]' : 'space-y-1.5 text-xs'} font-sans leading-relaxed`}>
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className={compact ? 'h-0.5' : 'h-1'} />;
        }

        // Markdown Headings (# / ## / ###) stripped of raw hashes
        const headingMatch = !isUser ? trimmed.match(/^(#{1,3})\s+(.*)$/) : null;
        if (headingMatch) {
          const level = headingMatch[1].length;
          return (
            <div
              key={idx}
              className={`font-bold text-[var(--hy-text)] ${
                level === 1
                  ? 'text-[13px] pt-1 border-b border-[var(--hy-border)] pb-1'
                  : 'text-[12px] pt-0.5 text-[var(--hy-primary)]'
              }`}
            >
              {renderAssistantInlineBold(headingMatch[2], false)}
            </div>
          );
        }

        // Safety / Alert warning line
        if (!isUser && (trimmed.startsWith('⚠️') || trimmed.startsWith('نکته ایمنی:'))) {
          return (
            <div
              key={idx}
              className="hy-alert-warning my-1.5 rounded-xl px-3 py-2 text-[11px] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-[var(--hy-warning)] shrink-0 mt-0.5" />
              <div>{renderAssistantInlineBold(trimmed.replace(/^⚠️\s*/, ''), false)}</div>
            </div>
          );
        }

        // Bullet items
        if (/^[•*-]\s+/.test(trimmed)) {
          const content = trimmed.replace(/^[•*-]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pr-0.5">
              <span
                className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                  isUser ? 'bg-[var(--hy-primary-contrast)]/75' : 'bg-[var(--hy-primary)]'
                }`}
              />
              <div className="flex-1">{renderAssistantInlineBold(content, isUser)}</div>
            </div>
          );
        }

        // Numbered items (e.g. 1. or ۱.)
        const numMatch = trimmed.match(/^([0-9۰-۹]+)[.)]\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pr-0.5">
              <span
                className={`w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${
                  isUser
                    ? 'bg-black/15 text-[var(--hy-primary-contrast)]'
                    : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text)] border border-[var(--hy-border)]'
                }`}
              >
                {toPersianDigits(numMatch[1])}
              </span>
              <div className="flex-1">{renderAssistantInlineBold(numMatch[2], isUser)}</div>
            </div>
          );
        }

        return <div key={idx}>{renderAssistantInlineBold(trimmed, isUser)}</div>;
      })}
    </div>
  );
};
