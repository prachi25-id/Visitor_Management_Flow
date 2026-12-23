import React from 'react';
import { cn } from '@/lib/utils';

interface BrandProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
}

/**
 * Text-based corporate wordmark for Identiqa Technologies.
 * No invented graphical logo is used.
 */
export function IdentiqaBrand({ variant = 'dark', compact = false, className }: BrandProps) {
  const isLight = variant === 'light';

  return (
    <div className={cn('flex items-center gap-3 select-none', className)}>
      <div
        className={cn(
          'flex items-center justify-center rounded-lg border font-bold tracking-widest uppercase transition-colors',
          compact ? 'h-8 px-2 text-xs' : 'h-10 px-2.5 text-xs',
          isLight
            ? 'border-white/30 bg-white/10 text-white'
            : 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
        )}
      >
        IDQ
      </div>
      <div className="flex flex-col leading-tight min-w-0">
        <span
          className={cn(
            'font-bold tracking-tight truncate',
            compact ? 'text-sm' : 'text-base',
            isLight ? 'text-white' : 'text-slate-900 dark:text-slate-50'
          )}
        >
          Identiqa Technologies
        </span>
        <span
          className={cn(
            'text-[11px] font-medium tracking-wide truncate',
            isLight ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
          )}
        >
          Identiqa Visitor Management System
        </span>
      </div>
    </div>
  );
}

export function IdentiqaFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        'border-t border-slate-200/80 dark:border-slate-800 py-4 px-6 text-center text-xs text-slate-500 dark:text-slate-400',
        className
      )}
    >
      © {new Date().getFullYear()} Identiqa Technologies. All rights reserved. · Identiqa Visitor Management System
    </footer>
  );
}
