/** Логотип в цветах темы. Рисунок тот же, что в public/logo.svg: тот файл остался значком вкладки. */
export const Logo = ({ className }: { className: string }) => (
  <svg aria-hidden viewBox="0 0 512 512" className={className}>
    <rect width="512" height="512" rx="116" className="fill-brand" />
    <path className="fill-on-brand" d="M116 92H452L408 204H324V352L188 456V204H72Z" />
    <path className="stroke-brand" strokeWidth="44" strokeLinecap="round" d="M256 250v66" />
  </svg>
);
