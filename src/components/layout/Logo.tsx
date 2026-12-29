import clsx from 'clsx';

/** Marca do Escola+: o livro aberto com o mais no meio e o nome, na cor do texto ao redor. */
export function Logo({
  className,
  onPink = false,
}: {
  className?: string;
  /** Sobre fundo rosa: as páginas rosa viram azuis para não sumir. */
  onPink?: boolean;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-[0.35em] font-sans text-[1.75rem] leading-none font-bold tracking-[-0.02em]',
        className,
      )}
    >
      <svg viewBox="38 175 1178 890" aria-hidden="true" className="h-[1.3em] w-auto shrink-0">
        <path
          className="fill-current"
          d="M183 222Q183 183 224 183C340 186 572 310 572 465V582Q572 601 552 601L387 603Q381 603 376 599Q310 550 218 538Q183 531 183 500ZM400 718H560Q575 718 575 733V960L540 940ZM1071 222Q1071 183 1030 183C914 186 682 310 682 465V582Q682 601 702 601L867 603Q873 603 878 599Q944 550 1036 538Q1071 531 1071 500ZM854 718H694Q679 718 679 733V960L714 940Z"
        />
        <path
          className={onPink ? 'fill-blue' : 'fill-pink-soft'}
          d="M50 655Q38 608 82 608C340 598 540 790 577 962L553 988C430 870 290 830 135 849Q110 850 102 826ZM1204 655Q1216 608 1172 608C914 598 714 790 677 962L701 988C824 870 964 830 1119 849Q1144 850 1152 826Z"
        />
        <path
          className="fill-yellow"
          d="M603 941Q627 925 651 941L687 973Q703 994 687 1013L651 1047Q627 1065 603 1047L567 1013Q551 994 567 973Z"
        />
      </svg>
      <span>
        Escola<span aria-hidden="true">+</span>
        <span className="sr-only">mais</span>
      </span>
    </span>
  );
}
