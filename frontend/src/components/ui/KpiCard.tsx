import React from 'react';

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  variant?: 'default' | 'primary' | 'danger';
  valueClassName?: string;
}

export function KpiCard({
  label,
  value,
  subtitle,
  variant = 'default',
  valueClassName = '',
}: KpiCardProps) {
  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';

  return (
    <div
      className={`rounded-2xl p-5 transition-all ${
        isPrimary
          ? 'bg-[#145338] text-white shadow-sm'
          : isDanger
          ? 'bg-[#FDECEC] text-[#141A16] border border-[#F5C6C4]'
          : 'bg-white text-[#141A16] border border-[#E6ECE7] shadow-card'
      }`}
    >
      <div
        className={`text-[13px] font-medium ${
          isPrimary ? 'text-[#CBE3D6]' : 'text-[#525E56]'
        }`}
      >
        {label}
      </div>
      <div
        className={`mt-1.5 text-[28px] lg:text-[31px] font-extrabold tracking-tight leading-tight ${
          isPrimary ? 'text-white' : valueClassName || 'text-[#141A16]'
        }`}
      >
        {value}
      </div>
      {subtitle && (
        <div
          className={`mt-1.5 text-xs ${
            isPrimary ? 'text-[#9ED1B7]' : 'text-[#738077]'
          }`}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
}
