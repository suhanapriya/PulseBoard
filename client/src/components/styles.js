// Shared Tailwind class strings, so buttons, links and inputs look the same everywhere.

export const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm ' +
  'focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none ' +
  'aria-[invalid=true]:border-red-400 disabled:bg-slate-100';

const variants = {
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-300',
  secondary:
    'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:text-slate-400',
  danger: 'border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:text-red-300',
};

export function buttonClass(variant = 'primary', extra = '') {
  return (
    'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium ' +
    `transition-colors disabled:cursor-not-allowed ${variants[variant]} ${extra}`
  );
}
