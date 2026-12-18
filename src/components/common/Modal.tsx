import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  zIndexClass?: string;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = 'lg',
  zIndexClass = 'z-50',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const openModals = document.querySelectorAll('[data-hy-modal="true"]');
      const topModal = openModals.length > 0 ? openModals[openModals.length - 1] : null;
      if (topModal && dialogRef.current && topModal !== dialogRef.current) {
        return;
      }
      onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (document.querySelectorAll('[data-hy-modal="true"]').length <= 1) {
        document.body.style.overflow = 'unset';
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'sm:max-w-sm',
    md: 'sm:max-w-md',
    lg: 'sm:max-w-lg',
    xl: 'sm:max-w-xl',
    '2xl': 'sm:max-w-2xl',
  }[maxWidth];

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs`}
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <motion.div
        ref={dialogRef}
        data-hy-modal="true"
        role="dialog"
        aria-modal="true"
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
        className={`relative w-full ${maxWidthClasses} rounded-t-3xl sm:rounded-2xl shadow-2xl border overflow-hidden flex flex-col max-h-[90dvh] z-10`}
        style={{
          backgroundColor: 'var(--hy-surface-elevated)',
          borderColor: 'var(--hy-border-strong)',
        }}
      >
        {/* Subtle Mobile Sheet Grip Indicator */}
        <div
          className="sm:hidden pt-2 pb-0.5 flex justify-center shrink-0"
          style={{ backgroundColor: 'var(--hy-surface-muted)' }}
          aria-hidden="true"
        >
          <span
            className="w-10 h-1 rounded-full opacity-60"
            style={{ backgroundColor: 'var(--hy-border-strong)' }}
          />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 border-b"
          style={{
            borderColor: 'var(--hy-border)',
            backgroundColor: 'var(--hy-surface-muted)',
          }}
        >
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--hy-text)' }}>{title}</h3>
            {description && (
              <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--hy-text-muted)' }}>{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            type="button"
            className="hy-icon-btn p-2 sm:p-1.5 rounded-lg cursor-pointer shrink-0"
            style={{ color: 'var(--hy-text-muted)' }}
            aria-label="بستن پنجره"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div
          className="p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 overflow-y-auto grow space-y-4 text-sm"
          style={{ color: 'var(--hy-text)' }}
        >
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
};
