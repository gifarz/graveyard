import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, List, X } from '@phosphor-icons/react';

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const isApp = location.pathname.startsWith('/app');

  const navItems = [
    { label: 'Overview', to: '/' },
    { label: 'Backtester', to: '/app?mode=backtest' },
    { label: 'LP Simulator', to: '/app?mode=lp' },
    { label: 'Launchpads', to: '/app?mode=launchpads' },
    { label: 'Wallet X-Ray', to: '/app?mode=xray' },
    { label: 'Methodology', to: '/methodology' },
  ];

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 bg-white text-black px-3 py-2 rounded-lg button-sm"
      >
        Skip to content
      </a>

      <header className="fixed top-4 left-0 right-0 z-40 flex justify-center px-4 pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto flex items-center gap-6 px-4 py-2 rounded-2xl bg-[#181818]/85 backdrop-blur-md border border-[#272727]"
        >
          <Link to="/" className="flex items-center gap-2 text-white">
            <img src="/favicon.svg" alt="Graveyard logo" className="w-6 h-6 rounded" />
            <span className="title-4 tracking-tight text-white">Graveyard</span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active =
                (item.to === '/' && location.pathname === '/') ||
                (item.to === '/methodology' && location.pathname === '/methodology') ||
                (item.to.includes('backtest') &&
                  isApp &&
                  (!location.search || location.search.includes('backtest'))) ||
                (item.to.includes('mode=lp') && isApp && location.search.includes('mode=lp')) ||
                (item.to.includes('launchpads') && isApp && location.search.includes('launchpads')) ||
                (item.to.includes('xray') && isApp && location.search.includes('xray'));

              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`px-3 py-2 rounded-lg title-4 transition-colors duration-300 quant-transition ${
                    active ? 'bg-[#272727] text-white' : 'text-[#9B9B9B] hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-3">
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white text-black button-sm hover:bg-[#e5e5e5] active:scale-[0.98] transition-all duration-300 quant-transition"
            >
              <span>Launch terminal</span>
              <ArrowUpRight size={14} weight="bold" />
            </Link>
          </div>

          <button
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#272727] text-white transition-transform duration-500 quant-transition"
          >
            {menuOpen ? <X size={18} weight="bold" /> : <List size={18} weight="bold" />}
          </button>
        </nav>
      </header>

      {/* Full-height mobile navigation overlay with staggered entrance */}
      <div
        className={`fixed inset-0 z-30 md:hidden bg-[#000000]/95 backdrop-blur-xl transition-opacity duration-500 quant-transition ${
          menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-col justify-center h-full px-8 gap-6">
          {navItems.map((item, idx) => (
            <Link
              key={item.label}
              to={item.to}
              onClick={() => setMenuOpen(false)}
              className="heading-3 text-white transition-all duration-500 quant-transition"
              style={{
                transitionDelay: menuOpen ? `${Math.min(idx * 60, 400)}ms` : '0ms',
                transform: menuOpen ? 'translateY(0)' : 'translateY(24px)',
                opacity: menuOpen ? 1 : 0,
              }}
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/app"
            onClick={() => setMenuOpen(false)}
            className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-white text-black button-md"
          >
            <span>Launch terminal</span>
            <ArrowUpRight size={18} weight="bold" />
          </Link>
        </div>
      </div>
    </>
  );
}
