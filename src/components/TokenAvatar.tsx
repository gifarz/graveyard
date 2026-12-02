import { useState } from 'react';

interface TokenAvatarProps {
  src?: string | null;
  symbol: string;
  size?: 'sm' | 'md' | 'lg';
}

export function TokenAvatar({ src, symbol, size = 'md' }: TokenAvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-5 h-5 text-[10px]'
      : size === 'lg'
        ? 'w-9 h-9 text-xs'
        : 'w-7 h-7 text-[11px]';

  const initials = (symbol || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${symbol} token logo`}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${dims} rounded-full object-cover shrink-0 bg-[#181818] border border-[#313131]`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-full shrink-0 bg-[#272727] border border-[#313131] text-white font-mono font-semibold inline-flex items-center justify-center`}
    >
      {initials}
    </span>
  );
}
