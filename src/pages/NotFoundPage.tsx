import { Link } from 'react-router-dom';
import { ArrowLeft, Skull } from '@phosphor-icons/react';

export function NotFoundPage() {
  return (
    <main
      id="main-content"
      className="min-h-screen bg-[#000000] text-white flex items-center justify-center px-4"
    >
      <div className="max-w-md w-full rounded-2xl bg-[#181818] border border-[#272727] p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#272727] border border-[#313131] flex items-center justify-center mx-auto mb-4">
          <Skull size={24} className="text-[#EF4444]" />
        </div>
        <p className="caption-4 font-mono text-[#9B9B9B] mb-2">404</p>
        <h1 className="heading-4 text-white mb-3">Pool not found</h1>
        <p className="body-6 text-[#9B9B9B] mb-6">
          This route drained to zero liquidity. Head back to the Graveyard terminal or overview.
        </p>
        <div className="flex items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#272727] text-white button-sm hover:bg-[#313131] transition-colors duration-300"
          >
            <ArrowLeft size={16} />
            <span>Overview</span>
          </Link>
          <Link
            to="/app"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white text-black button-sm hover:bg-[#e5e5e5] transition-colors duration-300"
          >
            <span>Open terminal</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
