import clsx from 'clsx';
import { useState } from 'react';
import { Icon } from '@/components/icons';
import {
  CUSTOM_KINDS,
  FIXED_COLUMN,
  KIND_LABEL,
  PROTECTED,
  hasOptions,
  moveField,
  optionEdits,
  patchField,
  renameOption,
  type CustomKind,
  type FormOverride,
} from '@/lib/formEdit';
import type { Cond, Field } from '@/lib/schema';
import { TextField } from '../ui';
import { Chips, IconButton, ListEditor, Switch, TextArea } from './parts';
import { RuleEditor, ruleSummary } from './RuleEditor';

type SetOv = (fn: (o: FormOverride) => FormOverride) => void;

const TEXT_KINDS = new Set(['text', 'longtext', 'name', 'email']);

function requiredText(f: Field): string {
  if (typeof f.required === 'function') return f.requiredRule ?? 'Obrigatória às vezes';
  return f.required === false ? 'Opcional' : 'Obrigatória';
}

export function QuestionCard({
  field: f,
  ov,
  setOv,
  stepId,
  open,
  onToggle,
  first,
  last,
  controllers,
  labelOf,
  hasSystemRule,
  sheetColumn,
  newColumn,
  dependents,
}: {
  field: Field;
  ov: FormOverride;
  setOv: SetOv;
  stepId: string;
  open: boolean;
  onToggle: () => void;
  first: boolean;
  last: boolean;
  controllers: Field[];
  labelOf: (id: string) => string | undefined;
  hasSystemRule: boolean;
  /** Nome da coluna hoje na planilha (versão publicada). */
  sheetColumn?: string;
  /** Nome que a coluna terá com o rascunho. */
  newColumn?: string;
  /** Perguntas que esta abre (somem junto se excluir). */
  dependents: Field[];
}) {
  const [askDelete, setAskDelete] = useState(false);
  const patch = ov.fields[f.id] ?? {};
  const locked = PROTECTED.has(f.id);
  const fixedCol = FIXED_COLUMN.has(f.id);
  const set = (p: Parameters<typeof patchField>[2]) => setOv((o) => patchField(o, f.id, p));
  const opts = optionEdits(ov, f);
  const domId = `q-${f.id}`;
  const remove = () => {
    if (dependents.length && !askDelete) return setAskDelete(true);
    setAskDelete(false);
    set({ removed: true });
  };

  return (
    <li
      className={clsx(
        'rounded-2xl border-2 bg-surface transition',
        open ? 'border-primary shadow-lg shadow-primary/10' : 'border-fg/15 hover:border-fg/40',
      )}
    >
      <div className="flex items-start gap-1 p-1.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${domId}-body`}
          onClick={onToggle}
          className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-left"
        >
          <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-fg-muted uppercase">
            {KIND_LABEL[f.kind]}
            <span aria-hidden="true">·</span>
            {requiredText(f)}
            {locked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-fg/10 px-2 py-0.5 normal-case">
                <Icon name="key" size={12} /> usada pelo sistema
              </span>
            )}
          </span>
          <span className="mt-0.5 block font-semibold break-words">
            {f.label || <em className="text-danger">Sem texto: clique para escrever a pergunta</em>}
          </span>
          {(f.when || f.showIf) && (
            <span className="mt-0.5 block text-sm text-fg-muted">{ruleSummary(f, labelOf)}</span>
          )}
          {!open && hasOptions(f.kind) && (f.options ?? []).length > 0 && (
            <span className="mt-1 block truncate text-sm text-fg-muted">
              {(f.options ?? []).join(' · ')}
            </span>
          )}
        </button>
        {!locked && (
          <IconButton icon="close" tone="danger" label={`Excluir “${f.label}”`} onClick={remove} />
        )}
      </div>

      {askDelete && (
        <div
          role="alert"
          className="mx-3 mb-3 rounded-xl border-2 border-danger/40 bg-danger/10 p-3"
        >
          <p className="text-sm font-semibold">
            Esta pergunta abre outras. Excluindo, somem junto:{' '}
            {dependents.map((d) => `“${d.label}”`).join(', ')}.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={remove}
              className="min-h-10 rounded-xl bg-danger px-3 font-semibold text-cream"
            >
              Excluir mesmo assim
            </button>
            <button
              type="button"
              onClick={() => setAskDelete(false)}
              className="min-h-10 rounded-xl border-2 border-fg/25 px-3 font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {open && (
        <div id={`${domId}-body`} className="space-y-5 border-t-2 border-fg/10 px-4 pt-4 pb-4">
          {locked && (
            <p className="rounded-xl bg-muted px-3 py-2 text-sm">
              O sistema usa esta pergunta (conferência, curso, distância ou diploma): dá para mudar
              só o texto e a dica.
            </p>
          )}
          <TextArea
            id={`${domId}-label`}
            label="Pergunta"
            rows={2}
            value={f.label}
            onChange={(label) => set({ label })}
            hint={
              fixedCol
                ? `Na planilha, a coluna continua “${f.column ?? sheetColumn ?? f.label}”: o sistema lê por ela.`
                : !sheetColumn
                  ? 'Pergunta nova: ganha uma coluna na planilha com este texto.'
                  : newColumn && sheetColumn !== newColumn
                    ? `Ao publicar, a coluna “${sheetColumn}” da planilha passa a se chamar “${newColumn}”.`
                    : 'Mudou o texto? A coluna da planilha muda junto quando publicar.'
            }
          />
          <TextField
            id={`${domId}-hint`}
            label="Dica (texto pequeno embaixo)"
            value={f.hint ?? ''}
            onChange={(hint) => set({ hint })}
            placeholder="Opcional"
          />
          {!locked && TEXT_KINDS.has(f.kind) && (
            <TextField
              id={`${domId}-ph`}
              label="Exemplo dentro do campo"
              value={f.placeholder ?? ''}
              onChange={(placeholder) => set({ placeholder })}
              placeholder="Opcional, ex.: Ex.: Maria da Silva"
            />
          )}

          {!locked && patch.custom && (
            <div>
              <p className="mb-1.5 font-semibold">Tipo de resposta</p>
              <Chips
                label="Tipo de resposta"
                value={[f.kind as CustomKind]}
                options={CUSTOM_KINDS.map((k) => ({ value: k.kind, label: k.label }))}
                onChange={([kind]) =>
                  set({
                    kind,
                    ...(hasOptions(kind) && !patch.options
                      ? { options: [{ text: 'Opção 1' }, { text: 'Opção 2' }] }
                      : {}),
                  })
                }
              />
            </div>
          )}

          {!locked && hasOptions(f.kind) && (
            <ListEditor
              id={`${domId}-opt`}
              label={f.kind === 'grid' ? 'Colunas (respostas)' : 'Opções'}
              items={opts.map((o) => o.text)}
              addLabel="Adicionar opção"
              onRename={(i, text) => setOv((o) => renameOption(o, f, i, text))}
              onRemove={(i) => set({ options: opts.filter((_, j) => j !== i) })}
              onAdd={() => set({ options: [...opts, { text: `Opção ${opts.length + 1}` }] })}
              onMove={(i, dir) => {
                const next = [...opts];
                [next[i], next[i + dir]] = [next[i + dir], next[i]];
                set({ options: next });
              }}
            />
          )}
          {!locked && f.kind === 'grid' && (
            <ListEditor
              id={`${domId}-rows`}
              label="Linhas (temas)"
              items={f.rows ?? []}
              addLabel="Adicionar linha"
              onRename={(i, text) =>
                set({ rows: (f.rows ?? []).map((r, j) => (j === i ? text : r)) })
              }
              onRemove={(i) => set({ rows: (f.rows ?? []).filter((_, j) => j !== i) })}
              onAdd={() => set({ rows: [...(f.rows ?? []), `Tema ${(f.rows ?? []).length + 1}`] })}
            />
          )}
          {!locked && (f.kind === 'choice' || f.kind === 'multi' || f.kind === 'select') && (
            <Switch
              label="Opção “Outro” com campo para escrever"
              checked={!!f.other}
              onChange={(other) => set({ other })}
            />
          )}
          {!locked && (
            <Switch
              label="Obrigatória"
              hint={
                typeof f.required === 'function'
                  ? `Hoje: ${f.requiredRule ?? 'depende da resposta'} Mexer aqui troca por sempre ou nunca.`
                  : undefined
              }
              checked={f.required !== false}
              onChange={(required) => set({ required })}
            />
          )}
          {!locked && (
            <RuleEditor
              id={domId}
              what="esta pergunta"
              item={f}
              overridden={patch.show !== undefined}
              hasSystemRule={hasSystemRule}
              controllers={controllers}
              labelOf={labelOf}
              onChange={(show: Cond | null | undefined) =>
                setOv((o) => {
                  const p = { ...o.fields[f.id] };
                  if (show === undefined) delete p.show;
                  else p.show = show;
                  return { ...o, fields: { ...o.fields, [f.id]: p } };
                })
              }
            />
          )}

          <div className="flex flex-wrap items-center gap-2 border-t-2 border-fg/10 pt-3">
            <MoveButtons
              label={f.label}
              first={first}
              last={last}
              onMove={(dir) => setOv((o) => moveField(o, stepId, f.id, dir))}
            />
            <span className="flex-1" />
            {!locked && (
              <button
                type="button"
                onClick={remove}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-danger/60 px-3 font-semibold text-danger hover:bg-danger/10"
              >
                <Icon name="trash" size={18} /> Excluir pergunta
              </button>
            )}
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-on-primary"
            >
              <Icon name="check" size={18} /> Pronto
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export function MoveButtons({
  label,
  first,
  last,
  onMove,
}: {
  label: string;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <IconButton
        icon="chevron"
        className="rotate-180"
        label={`Subir “${label}”`}
        disabled={first}
        onClick={() => onMove(-1)}
      />
      <IconButton
        icon="chevron"
        label={`Descer “${label}”`}
        disabled={last}
        onClick={() => onMove(1)}
      />
    </span>
  );
}
