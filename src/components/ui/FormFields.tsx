import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

interface FieldProps {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({
  label,
  error,
  hint,
  className = '',
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const inputId = id || label?.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-[#252525] mb-1.5">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#252525] placeholder:text-[#777777] transition-colors focus:outline-none focus:border-[#252525] min-h-[40px] ${
          error ? 'border-[#252525]' : 'border-[#E5E5E5]'
        } ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-[#252525] font-medium">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#777777]">{hint}</p>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  className = '',
  id,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const inputId = id || label?.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-[#252525] mb-1.5">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#252525] placeholder:text-[#777777] transition-colors focus:outline-none focus:border-[#252525] ${
          error ? 'border-[#252525]' : 'border-[#E5E5E5]'
        } ${className}`}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-[#252525] font-medium">{error}</p>}
    </div>
  );
}

export function Select({
  label,
  error,
  className = '',
  id,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const inputId = id || label?.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-[#252525] mb-1.5">
          {label}
        </label>
      )}
      <select
        id={inputId}
        className={`w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-sm text-[#252525] transition-colors focus:outline-none focus:border-[#252525] min-h-[40px] ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1 text-xs text-[#252525] font-medium">{error}</p>}
    </div>
  );
}
