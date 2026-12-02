import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface MagneticButtonProps {
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary';
  className?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
}

export function MagneticButton({
  children,
  to,
  onClick,
  variant = 'primary',
  className = '',
  type = 'button',
  disabled = false,
}: MagneticButtonProps) {
  const elRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover)').matches) return;

    const el = elRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.22;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22;
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  };

  const handleMouseLeave = () => {
    const el = elRef.current;
    if (!el) return;
    el.style.transform = 'translate3d(0, 0, 0)';
  };

  const baseStyles =
    variant === 'primary'
      ? 'bg-white text-black hover:bg-[#e5e5e5] active:scale-[0.98] border border-white'
      : 'bg-[#181818] text-white hover:bg-[#272727] active:scale-[0.98] border border-[#313131]';

  const innerClasses = `inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 button-md transition-all duration-300 quant-transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${baseStyles} ${className}`;

  return (
    <div
      ref={elRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="inline-block transition-transform duration-500 quant-transition will-change-transform"
    >
      {to ? (
        <Link to={to} className={innerClasses}>
          {children}
        </Link>
      ) : (
        <button type={type} onClick={onClick} disabled={disabled} className={innerClasses}>
          {children}
        </button>
      )}
    </div>
  );
}
