'use client';

import { cn } from '@/lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export default function Button({
  children,
  className,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center font-semibold rounded-bear transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-bear-400 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants = {
    primary:
      'bg-bear-400 text-white hover:bg-bear-500 active:bg-bear-600 shadow-soft hover:shadow-soft-lg',
    secondary:
      'bg-white text-bear-700 border-2 border-bear-200 hover:border-bear-300 hover:bg-bear-50 shadow-soft',
    ghost: 'text-bear-600 hover:bg-bear-100 hover:text-bear-800',
    danger:
      'bg-coral-400 text-white hover:bg-coral-500 active:bg-coral-500',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-5 py-2.5 text-base',
    lg: 'px-7 py-3.5 text-lg',
  };

  return (
    <button
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <span className="mr-2 flex gap-1">
          <span className="paw-1 text-xs">🐾</span>
        </span>
      )}
      {children}
    </button>
  );
}
