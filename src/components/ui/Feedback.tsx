import type { ReactNode } from 'react';
import { Button } from './Button';

export function SkeletonCard() {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-hidden animate-pulse">
      <div className="aspect-[4/3] bg-[#F5F5F5]" />
      <div className="p-5 space-y-3">
        <div className="h-3 w-24 bg-[#F5F5F5] rounded" />
        <div className="h-5 w-3/4 bg-[#F5F5F5] rounded" />
        <div className="h-3 w-full bg-[#F5F5F5] rounded" />
        <div className="h-3 w-1/2 bg-[#F5F5F5] rounded" />
      </div>
    </div>
  );
}

export function SkeletonTableRows({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <tr key={idx} className="border-b border-[#E5E5E5]">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="px-4 py-3">
              <div className="h-4 bg-[#F5F5F5] rounded animate-pulse w-4/5" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
}) {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded-xl py-12 px-6 text-center max-w-lg mx-auto">
      {icon && <div className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#F5F5F5] text-[#252525] mb-4">{icon}</div>}
      <h3 className="text-base font-semibold text-[#252525]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#777777] leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button onClick={onAction}>{actionLabel}</Button>
        </div>
      )}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between pt-6 border-t border-[#E5E5E5]">
      <span className="text-xs text-[#777777] tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
