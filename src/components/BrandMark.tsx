import React from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const dims =
    size === 'sm' ? 'h-7 w-7 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-8 w-8 rounded-lg';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center bg-slate-900 text-white dark:bg-teal-600 ${dims} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-4.5 w-4.5'}
      >
        <path
          d="M6.5 18.5V5.5H13.2C15.5 5.5 17 6.9 17 9.1C17 11.2 15.5 12.6 13.2 12.6H6.5M12.5 12.6L17.5 18.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
