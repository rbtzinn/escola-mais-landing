import clsx from 'clsx';

/** Marca do Escola+ (E com o mais), para fundo azul. O ícone da aba é o public/icon.svg. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="11 14 42 36" aria-hidden="true" className={clsx('shrink-0', className)}>
      <path className="fill-cream" d="M11 14h22v8H20v6h8v8h-8v6h13v8H11z" />
      <path className="fill-pink-soft" d="M39 21.5h7v7h7v7h-7v7h-7v-7h-7v-7h7z" />
    </svg>
  );
}

/** Marca com o nome ao lado, para fundo azul. */
export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <p
      className={clsx(
        'flex items-center leading-none font-bold tracking-tight',
        compact ? 'gap-2 text-xl' : 'gap-2.5 text-2xl',
      )}
    >
      <BrandMark className={compact ? 'h-6 w-auto' : 'h-8 w-auto'} />
      <span>
        Escola
        <span aria-hidden="true" className="text-pink-soft">
          +
        </span>
        <span className="sr-only">mais</span>
      </span>
    </p>
  );
}

/** Assinatura de quem fez o sistema. A cor segue o texto ao redor. */
export function Credit({ className }: { className?: string }) {
  return (
    <a
      href="https://rbtlabs.com.br"
      target="_blank"
      rel="noopener noreferrer"
      className={clsx('inline-flex min-h-11 items-center gap-2 text-sm', className)}
    >
      Desenvolvido por
      <svg
        viewBox="0 0 2197 503"
        role="img"
        aria-label="leirbaG"
        className="h-4 w-auto fill-current"
      >
        <path d="M280 0H564C594.9 0 620 25.1 620 56V292C620 322.9 594.9 348 564 348H428V447C428 477.9 402.9 503 372 503H56C25.1 503 0 477.9 0 447V235C0 204.1 25.1 179 56 179H404V271H180V402H334C336.2 402 338 400.2 338 398V389H233V312H458V137H224V56C224 25.1 249.1 0 280 0Z" />
        <g transform="translate(720 78.0) scale(0.4937) translate(-57 703)">
          <path d="M69 -703H171C177.6 -703 183 -697.6 183 -691V-132C183 -123.2 190.2 -116 199 -116H256C261.5 -116 266 -111.5 266 -106V-12C266 -5.4 260.6 0 254 0H172C108.5 0 57 -51.5 57 -115V-691C57 -697.6 62.4 -703 69 -703Z" />
          <path d="M461 -508H590C672.8 -508 740 -440.8 740 -358V-226H429V-154C429 -137.4 442.4 -124 459 -124H730V-48.7C715 -19.8 684.8 0 650 0H481C381.6 0 301 -80.6 301 -180V-348C301 -436.4 372.6 -508 461 -508ZM478 -402C450.4 -402 428 -379.6 428 -352V-325H622V-352C622 -379.6 599.6 -402 572 -402Z" />
          <path d="M817 -508H913C919.6 -508 925 -502.6 925 -496V-12C925 -5.4 919.6 0 913 0H817C810.4 0 805 -5.4 805 -12V-496C805 -502.6 810.4 -508 817 -508ZM814 -703H910C916.6 -703 922 -697.6 922 -691V-597C922 -590.4 916.6 -585 910 -585H814C807.4 -585 802 -590.4 802 -597V-691C802 -697.6 807.4 -703 814 -703Z" />
          <path d="M1109 -508H1132V-438C1132 -476.7 1163.3 -508 1202 -508H1277C1283.6 -508 1289 -502.6 1289 -496V-417C1289 -410.4 1283.6 -405 1277 -405H1222C1172.3 -405 1132 -364.7 1132 -315V-12C1132 -5.4 1126.6 0 1120 0H1021C1014.4 0 1009 -5.4 1009 -12V-408C1009 -463.2 1053.8 -508 1109 -508Z" />
          <path d="M1347 -703H1448C1454.6 -703 1460 -697.6 1460 -691V-463.4C1466.8 -489.1 1490.2 -508 1518 -508H1659C1747.4 -508 1819 -436.4 1819 -348V-180C1819 -80.6 1738.4 0 1639 0H1347C1340.4 0 1335 -5.4 1335 -12V-691C1335 -697.6 1340.4 -703 1347 -703ZM1540 -405C1495.8 -405 1460 -369.2 1460 -325V-124H1602C1651.7 -124 1692 -164.3 1692 -214V-315C1692 -364.7 1651.7 -405 1602 -405Z" />
          <path d="M1934 -508H2153C2235.8 -508 2303 -440.8 2303 -358V-12C2303 -5.4 2297.6 0 2291 0H2189V-45C2189 -20.1 2168.9 0 2144 0H1979C1912.7 0 1859 -53.7 1859 -120V-192C1859 -263.8 1917.2 -322 1989 -322H2189V-402H1922V-496C1922 -502.6 1927.4 -508 1934 -508ZM2012 -224C1992.7 -224 1977 -208.3 1977 -189V-144C1977 -121.9 1994.9 -104 2017 -104H2109C2147.7 -104 2179 -135.3 2179 -174V-224Z" />
          <path d="M2562 -703H2940C2995.2 -703 3040 -658.2 3040 -603V-560H2586C2536.3 -560 2496 -519.7 2496 -470V-198C2496 -159.3 2527.3 -128 2566 -128H2902V-278H2675V-402H3040V-128H3040C3038.9 -57.1 2981.1 0 2910 0H2582C2460.5 0 2362 -98.5 2362 -220V-503C2362 -613.5 2451.5 -703 2562 -703Z" />
        </g>
      </svg>
      <span className="sr-only">(abre em outra aba)</span>
    </a>
  );
}
