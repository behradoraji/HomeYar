import React from 'react';

interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  action,
  compact = false,
}) => {
  const renderIcon = () => {
    if (!icon) return null;
    if (React.isValidElement(icon)) return icon;
    if (typeof icon === 'function') {
      const IconComp = icon as React.ComponentType<{ className?: string }>;
      return <IconComp className={compact ? 'w-5 h-5' : 'w-6 h-6'} />;
    }
    return icon;
  };

  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-[var(--hy-border-strong)] bg-[var(--hy-surface-muted)]/45 ${
        compact ? 'px-4 py-6 gap-2' : 'px-6 py-10 gap-3'
      }`}
    >
      {icon && (
        <div
          className={`rounded-2xl bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center border border-[var(--hy-primary-soft-border)] ${
            compact ? 'w-10 h-10' : 'w-12 h-12'
          }`}
        >
          {renderIcon()}
        </div>
      )}
      <div className="space-y-1 max-w-md">
        <div className="text-sm font-bold text-[var(--hy-text)]">{title}</div>
        {description && (
          <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">{description}</p>
        )}
      </div>
      {action ? (
        <div className="mt-1">{action}</div>
      ) : actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="hy-btn-primary mt-1 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
};
