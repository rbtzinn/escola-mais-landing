import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { Listbox } from '@/components/ui/Listbox';
import { hideCpf } from '@/lib/cpf';
import {
  courseKey,
  filterRecords,
  sortRecords,
  toCsv,
  type Rec,
  type Sort,
  type SortKey,
} from '@/lib/adminData';
import { Button, StatusBadge, TextField } from './ui';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const ATIVAS = 'Ativas';
const ABAS = [
  { id: ATIVAS, label: 'Ativas' },
  { id: 'Matriculado', label: 'Matriculadas' },
  { id: 'Pendente', label: 'Pendentes' },
  { id: 'Cancelado', label: 'Canceladas' },
];
const naAba = (r: Rec, aba: string) =>
  aba === ATIVAS ? r.status !== 'Cancelado' : r.status === aba;

const ORDENS = [
  { value: 'envio-desc', label: 'Mais recentes' },
  { value: 'envio-asc', label: 'Mais antigas' },
  { value: 'nome-asc', label: 'Nome (A a Z)' },
  { value: 'nome-desc', label: 'Nome (Z a A)' },
  { value: 'curso-asc', label: 'Curso (A a Z)' },
  { value: 'curso-desc', label: 'Curso (Z a A)' },
];

// O CPF só entra a partir de 1280 px, para o nome não ficar cortado.
const COLUNAS =
  'lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_7rem_6rem] lg:items-center lg:gap-4 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_8rem_8rem_7rem]';

export function Students({
  recs,
  header,
  abaInicial,
  onOpen,
  onDiploma,
}: {
  recs: Rec[];
  header: string[];
  /** Status que abre primeiro (quem clicou num número da Visão geral). */
  abaInicial?: string;
  onOpen: (r: Rec) => void;
  /** Baixa o diploma (ou abre a ficha, se faltar algo). */
  onDiploma?: (r: Rec) => Promise<void>;
}) {
  const [gerando, setGerando] = useState('');
  const [busca, setBusca] = useState('');
  const [curso, setCurso] = useState('');
  // Quem chega com o filtro "Cancelado" dos gráficos já cai na aba das canceladas.
  const [aba, setAba] = useState(
    () =>
      abaInicial ??
      (recs.length > 0 && recs.every((r) => r.status === 'Cancelado') ? 'Cancelado' : ATIVAS),
  );
  const [ordem, setOrdem] = useState<Sort>({ key: 'envio', desc: true });
  const cursos = useMemo(() => [...new Set(recs.map(courseKey))].sort(), [recs]);
  const achados = useMemo(
    () => sortRecords(filterRecords(recs, { busca, curso, status: '' }), ordem),
    [recs, busca, curso, ordem],
  );
  const list = achados.filter((r) => naAba(r, aba));
  const outras = achados.length - list.length;
  // A planilha baixada serve para montar as turmas: só quem está Matriculado.
  const matriculados = achados.filter((r) => r.status === 'Matriculado');
  // Uma modalidade só (o normal no painel): o nome dela em toda linha não diz nada.
  const umaModalidade = new Set(recs.map((r) => r.modalidade)).size === 1;
  const cursoDe = (r: Rec) => (umaModalidade && r.curso) || courseKey(r);

  const coluna = (key: SortKey, label: string) => {
    const on = ordem.key === key;
    return (
      <button
        type="button"
        aria-pressed={on}
        aria-label={`Ordenar por ${label.toLowerCase()}${on ? (ordem.desc ? ', decrescente' : ', crescente') : ''}`}
        onClick={() => setOrdem({ key, desc: on ? !ordem.desc : key === 'envio' })}
        className={clsx(
          '-mx-2 flex min-h-9 items-center gap-1 justify-self-start rounded-lg px-2 hover:bg-muted hover:text-fg',
          on && 'text-fg',
        )}
      >
        {label}
        <span aria-hidden="true" className={clsx(!on && 'opacity-0')}>
          {ordem.desc ? '↓' : '↑'}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="col-span-2 sm:col-span-1">
          <TextField
            id="busca"
            label="Buscar"
            value={busca}
            onChange={setBusca}
            placeholder="Nome, CPF ou protocolo"
            type="search"
          />
        </div>
        <Listbox
          id="filtro-curso"
          name="filtro-curso"
          label="Curso"
          value={curso}
          onChange={setCurso}
          options={[
            { value: '', label: 'Todos' },
            ...cursos.map((c) => ({
              value: c,
              label: umaModalidade ? c.split(' · ').slice(1).join(' · ') || c : c,
            })),
          ]}
        />
        {/* No computador a ordem muda clicando no nome da coluna. */}
        <div className="lg:hidden">
          <Listbox
            id="ordem"
            name="ordem"
            label="Ordem"
            value={`${ordem.key}-${ordem.desc ? 'desc' : 'asc'}`}
            onChange={(v) => {
              const [key, dir] = v.split('-');
              setOrdem({ key: key as SortKey, desc: dir === 'desc' });
            }}
            options={ORDENS}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div
          role="group"
          aria-label="Status"
          className="grid grid-cols-4 border-b border-fg/10 sm:flex"
        >
          {ABAS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={aba === t.id}
              onClick={() => setAba(t.id)}
              className={clsx(
                '-mb-px flex min-h-11 flex-col-reverse items-center justify-center border-b-3 pb-1 text-xs font-semibold transition-colors sm:flex-row sm:gap-2 sm:px-4 sm:pb-0 sm:text-base',
                aba === t.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-fg-muted hover:text-fg',
              )}
            >
              {t.label}{' '}
              <span className="text-lg tabular-nums sm:text-sm">
                {achados.filter((r) => naAba(r, t.id)).length}
              </span>
            </button>
          ))}
        </div>
        <Button
          variant="ghost"
          icon="download"
          className="max-lg:order-last"
          disabled={matriculados.length === 0}
          title="Só os alunos com status Matriculado (sem pendentes e cancelados), para montar as turmas"
          onClick={() =>
            download(
              'matriculados.csv',
              toCsv(
                header,
                matriculados.map((r) => r.row),
              ),
            )
          }
        >
          Baixar matriculados (CSV)
        </Button>

        <div className="lg:col-span-2">
          <p role="status" className="sr-only">
            {list.length} {list.length === 1 ? 'matrícula' : 'matrículas'} na lista
          </p>
          {list.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-fg/20 p-6 text-center text-fg-muted">
              <p>Nenhuma matrícula aqui com essa busca.</p>
              {outras > 0 && (
                <button
                  type="button"
                  onClick={() => setAba(achados[0].status === 'Cancelado' ? 'Cancelado' : ATIVAS)}
                  className="mt-1 min-h-11 font-semibold text-primary underline underline-offset-4"
                >
                  {achados[0].status === 'Cancelado' ? 'Ver nas canceladas' : 'Ver nas ativas'}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border-2 border-fg/15 bg-surface">
              <div className="hidden border-b-2 border-fg/10 text-sm font-semibold text-fg-muted lg:flex">
                <div className={clsx('min-w-0 flex-1 px-5 py-1', COLUNAS)}>
                  {coluna('nome', 'Aluno')}
                  {coluna('curso', 'Curso')}
                  <span className="hidden xl:block">CPF</span>
                  <span>Status</span>
                  {coluna('envio', 'Envio')}
                </div>
                {onDiploma && (
                  <span className="flex w-20 shrink-0 items-center justify-center">Diploma</span>
                )}
              </div>
              <ul>
                {list.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-stretch border-b border-fg/10 transition-colors last:border-0 hover:bg-muted"
                  >
                    <button
                      type="button"
                      onClick={() => onOpen(r)}
                      className={clsx(
                        'block min-w-0 flex-1 px-4 py-3 text-left lg:px-5 lg:py-3.5',
                        COLUNAS,
                      )}
                    >
                      <span className="block truncate font-semibold">{r.nome || '(sem nome)'}</span>
                      <span className="block truncate text-sm text-fg-muted">{cursoDe(r)}</span>
                      <span className="hidden text-sm text-fg-muted tabular-nums xl:block">
                        {hideCpf(r.cpf)}
                      </span>
                      <span className="mt-1.5 flex items-center gap-3 lg:contents">
                        <span className="flex">
                          <StatusBadge status={r.status} />
                        </span>
                        <span title={r.enviadoEm} className="text-sm text-fg-muted tabular-nums">
                          {r.enviadoEm.split(/[ ,]/)[0]}
                        </span>
                      </span>
                    </button>
                    {onDiploma && (
                      <span className="flex w-14 shrink-0 items-center justify-center lg:w-20">
                        {r.status !== 'Cancelado' && (
                          <button
                            type="button"
                            aria-label={`Diploma de ${r.nome || r.protocolo}`}
                            title="Baixar diploma"
                            disabled={gerando === r.id}
                            onClick={async () => {
                              setGerando(r.id);
                              await onDiploma(r);
                              setGerando('');
                            }}
                            className="flex size-11 items-center justify-center rounded-full text-primary hover:bg-primary/15 disabled:opacity-60"
                          >
                            <Icon
                              name={gerando === r.id ? 'refresh' : 'download'}
                              size={20}
                              className={gerando === r.id ? 'motion-safe:animate-spin' : undefined}
                            />
                          </button>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
