import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'neutral' | 'forest';

interface StatusBadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({
  children,
  variant = 'neutral',
  dot = false,
  className = '',
}: StatusBadgeProps) {
  const styles: Record<BadgeVariant, string> = {
    success: 'bg-[#E7F2EC] text-[#145338] border-[#C6DFD1]',
    forest: 'bg-[#145338] text-white border-[#145338]',
    warning: 'bg-[#FEF5E5] text-[#9A5B08] border-[#F6DCAC]',
    danger: 'bg-[#FDECEC] text-[#B42318] border-[#F6C8C6]',
    neutral: 'bg-[#F2F5F3] text-[#455149] border-[#E1E7E3]',
  };

  const dotStyles: Record<BadgeVariant, string> = {
    success: 'bg-[#145338]',
    forest: 'bg-[#7CE0B3]',
    warning: 'bg-[#D97706]',
    danger: 'bg-[#C0392B]',
    neutral: 'bg-[#6B7870]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[variant]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotStyles[variant]}`} />}
      {children}
    </span>
  );
}
