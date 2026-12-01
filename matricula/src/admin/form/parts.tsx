import clsx from 'clsx';
import { useId, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons';
import { fieldClasses } from '@/components/ui/Field';

/** Interruptor liga/desliga (botão com role="switch"). */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p id={id} className="font-semibold">
          {label}
        </p>
        {hint && <p className="text-sm text-fg-muted">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={clsx(
          'relative mt-0.5 h-7 w-12 shrink-0 rounded-full border-2 transition disabled:opacity-50',
          checked ? 'border-primary bg-primary' : 'border-fg/30 bg-fg/10',
        )}
      >
        <span
          aria-hidden="true"
          className={clsx(
            'absolute top-0.5 size-5 rounded-full bg-surface shadow transition-[left] motion-reduce:transition-none',
            checked ? 'left-[1.4rem]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  );
}

/** Botão só com ícone (com nome para leitor de tela). */
export function IconButton({
  icon,
  label,
  onClick,
  disabled,
  tone = 'default',
  className,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={clsx(
        'flex size-10 shrink-0 items-center justify-center rounded-full transition disabled:opacity-30',
        tone === 'danger'
          ? 'text-danger hover:bg-danger/10'
          : 'text-fg-muted hover:bg-fg/10 hover:text-fg',
        className,
      )}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

/** Caixa de texto de várias linhas no visual dos campos. */
export function TextArea({
  id,
  label,
  value,
  onChange,
  hint,
  rows = 3,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  rows?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={clsx(fieldClasses(false), 'min-h-20 resize-y py-2.5')}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-fg-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Lista editável de textos (opções, linhas da grade): cada um com ✕, e "+ Adicionar". */
export function ListEditor({
  id,
  label,
  items,
  onRename,
  onRemove,
  onAdd,
  onMove,
  addLabel,
  minItems = 1,
}: {
  id: string;
  label: string;
  items: string[];
  onRename: (i: number, text: string) => void;
  onRemove: (i: number) => void;
  onAdd: () => void;
  onMove?: (i: number, dir: -1 | 1) => void;
  addLabel: string;
  minItems?: number;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{label}</legend>
      <ol className="space-y-2">
        {items.map((t, i) => (
          <li key={i} className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="w-6 shrink-0 text-right text-sm text-fg-muted tabular-nums"
            >
              {i + 1}.
            </span>
            <input
              id={`${id}-${i}`}
              aria-label={`${label}: item ${i + 1}`}
              value={t}
              onChange={(e) => onRename(i, e.target.value)}
              className={clsx(fieldClasses(!t.trim()), 'min-w-0 flex-1')}
            />
            {onMove && (
              <>
                <IconButton
                  icon="chevron"
                  className="rotate-180"
                  label={`Subir “${t}”`}
                  disabled={i === 0}
                  onClick={() => onMove(i, -1)}
                />
                <IconButton
                  icon="chevron"
                  label={`Descer “${t}”`}
                  disabled={i === items.length - 1}
                  onClick={() => onMove(i, 1)}
                />
              </>
            )}
            <IconButton
              icon="close"
              tone="danger"
              label={`Tirar “${t || `item ${i + 1}`}”`}
              disabled={items.length <= minItems}
              onClick={() => onRemove(i)}
            />
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onAdd}
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-primary hover:bg-primary/10"
      >
        <Icon name="plus" size={18} />
        {addLabel}
      </button>
    </fieldset>
  );
}

/** Botões que se comportam como opções (aria-pressed), sem <select>. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  multi,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (v: T[]) => void;
  multi?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                multi ? (on ? value.filter((x) => x !== o.value) : [...value, o.value]) : [o.value],
              )
            }
            className={clsx(
              'inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-semibold transition',
              on ? 'border-primary bg-primary text-on-primary' : 'border-fg/20 hover:border-fg/60',
            )}
          >
            {on && multi && <Icon name="check" size={16} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
