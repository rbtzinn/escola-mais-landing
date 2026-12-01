import { Listbox } from '@/components/ui/Listbox';
import type { Cond, Field } from '@/lib/schema';
import { Chips } from './parts';

const q = (s: string) => `“${s}”`;

/** "Aparece quando “Sua mãe” for “Viva” ou “Falecida”" (e a regra do código, se houver). */
export function ruleSummary(
  item: { when?: Cond; rule?: string; showIf?: unknown },
  labelOf: (id: string) => string | undefined,
): string {
  const parts: string[] = [];
  if (item.when) {
    const name = labelOf(item.when.field);
    if (!name) return 'Nunca aparece: a pergunta que abria esta foi excluída.';
    if (!item.when.values.length)
      return `Nunca aparece: falta marcar qual resposta de ${q(name)} abre.`;
    parts.push(`quando ${q(name)} for ${item.when.values.map(q).join(' ou ')}`);
  }
  if (item.rule) {
    const r = item.rule.replace(/\.$/, '');
    parts.push(r[0].toLowerCase() + r.slice(1));
  } else if (item.showIf) parts.push('regra do sistema');
  return parts.length ? `Aparece ${parts.join(' e ')}.` : 'Sempre aparece.';
}

/**
 * "Quando aparece": sempre, ou só quando outra pergunta tiver certas respostas ("se escolher X,
 * abre esta"). `onChange(undefined)` volta para a regra de fábrica.
 */
export function RuleEditor({
  id,
  item,
  overridden,
  hasSystemRule,
  controllers,
  labelOf,
  onChange,
  what,
}: {
  id: string;
  item: { when?: Cond; rule?: string; showIf?: unknown };
  /** A regra já foi mudada no painel. */
  overridden: boolean;
  /** Tem regra de fábrica para poder voltar a ela. */
  hasSystemRule: boolean;
  /** Perguntas de escolha que vêm antes (as que podem abrir esta). */
  controllers: Field[];
  labelOf: (id: string) => string | undefined;
  onChange: (show: Cond | null | undefined) => void;
  /** "esta pergunta" ou "esta etapa". */
  what: string;
}) {
  const mode = item.when || item.showIf ? 'cond' : 'always';
  const ctrl = controllers.find((c) => c.id === item.when?.field);
  const usable = controllers.filter((c) => (c.options ?? []).length > 0);

  return (
    <fieldset className="space-y-3 rounded-xl border-2 border-fg/10 p-3">
      <legend className="px-1 font-semibold">Quando {what} aparece</legend>
      <p className="text-sm text-fg-muted">{ruleSummary(item, labelOf)}</p>
      <Chips
        label={`Quando ${what} aparece`}
        value={[mode]}
        options={[
          { value: 'always', label: 'Sempre' },
          { value: 'cond', label: 'Só quando…' },
        ]}
        onChange={([v]) => {
          if (v === 'always') onChange(null);
          else if (!item.when) {
            // A pergunta de escolha mais perto (a de cima, normalmente).
            const near = usable.at(-1);
            if (near) onChange({ field: near.id, values: [] });
          }
        }}
      />
      {usable.length === 0 && !item.when && (
        <p className="text-sm text-fg-muted">
          “Só quando…” precisa de uma pergunta de escolha (bolinhas, caixas ou lista) antes desta.
        </p>
      )}
      {item.rule && !item.when && !overridden && (
        <p className="text-sm text-fg-muted">
          Esta é uma regra do sistema. Escolha “Sempre” para tirar, ou uma pergunta abaixo para
          trocar.
        </p>
      )}
      {mode === 'cond' && usable.length > 0 && (
        <div className="space-y-3">
          <Listbox
            id={`${id}-ctrl`}
            name={`${id}-ctrl`}
            label="Pergunta que abre"
            placeholder="Escolha a pergunta"
            options={usable.map((c) => ({ value: c.id, label: c.label }))}
            value={item.when?.field ?? ''}
            onChange={(field) => onChange({ field, values: [] })}
          />
          {ctrl && (
            <div>
              <p className="mb-1.5 font-semibold">Abre quando a resposta for</p>
              <Chips
                multi
                label="Respostas que abrem"
                value={item.when?.values ?? []}
                options={(ctrl.options ?? []).map((o) => ({ value: o, label: o }))}
                onChange={(values) => onChange({ field: ctrl.id, values })}
              />
              {!item.when?.values.length && (
                <p className="mt-1.5 text-sm font-semibold text-danger">
                  Marque pelo menos uma resposta; sem nenhuma, {what} nunca aparece.
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {overridden && hasSystemRule && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="text-sm font-semibold text-primary underline underline-offset-2"
        >
          Voltar para a regra original
        </button>
      )}
    </fieldset>
  );
}
