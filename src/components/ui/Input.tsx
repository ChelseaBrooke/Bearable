'use client';

import { cn } from '@/lib/utils';
import { forwardRef } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-sm font-semibold text-bear-700"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full rounded-bear border-2 border-bear-200 bg-white px-4 py-2.5',
            'text-bear-900 placeholder:text-bear-300',
            'transition-all duration-200',
            'hover:border-bear-300',
            'focus:border-bear-400 focus:ring-2 focus:ring-bear-400/20 focus:outline-none',
            error && 'border-coral-400 focus:border-coral-400 focus:ring-coral-400/20',
            className
          )}
          {...props}
        />
        {error && (
          <p className="mt-1 text-sm text-coral-500 flex items-center gap-1">
            <span aria-hidden>⚠</span> {error}
          </p>
        )}
        {hint && !error && (
          <p className="mt-1 text-sm text-bear-400">{hint}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;
