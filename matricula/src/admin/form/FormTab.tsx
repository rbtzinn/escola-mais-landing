import { useState } from 'react';
import { FORMULARIOS, type Modalidade } from '@/config';
import { Icon } from '@/components/icons';
import {
  clearSession,
  loadSession,
  saveSession,
  type ApiReply,
  type Session,
} from '@/lib/adminApi';
import { Login } from '../Login';
import { usePanelConfig } from '../panelConfig';
import { Notice } from '../ui';
import { FormEditor } from './FormEditor';

const MODALIDADES: Modalidade[] = ['Integrado', 'Subsequente'];

/**
 * Aba Formulário: editar o do Integrado ou o do Subsequente. Cada um fica na sua planilha: para o
 * outro, entra com o login daquela planilha (uma vez; fica guardado como o deste painel).
 */
export function FormTab({
  session,
  onExpired,
  onPublished,
  chosen,
  onChoose: setChosen,
}: {
  session: Session;
  /** Formulário aberto (vem do endereço /admin/formularios/formulario...). */
  chosen: Modalidade | null;
  onChoose: (m: Modalidade | null) => void;
  onExpired: () => void;
  onPublished: (r: ApiReply) => void;
}) {
  const CONFIG = usePanelConfig();
  const [other, setOther] = useState<Session | null>(() =>
    loadSession(
      Date.now(),
      FORMULARIOS[CONFIG.modalidade === 'Integrado' ? 'Subsequente' : 'Integrado'].slug,
    ),
  );
  const [msg, setMsg] = useState('');

  if (!chosen)
    return (
      <div className="space-y-4">
        <p className="text-fg-muted">
          Escolha o formulário. Você edita com calma e só vai para os alunos quando clicar em
          Publicar.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {MODALIDADES.map((m) => {
            const f = FORMULARIOS[m];
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMsg('');
                  setChosen(m);
                }}
                className="group rounded-2xl border-2 border-fg/15 bg-surface p-5 text-left transition hover:border-primary"
              >
                <Icon name="edit" className="text-primary" />
                <span className="mt-3 block font-display text-2xl font-extrabold">
                  Editar formulário {m}
                </span>
                <span className="mt-1 block text-sm text-fg-muted">
                  Link: /{f.slug}
                  {m === CONFIG.modalidade ? ' · planilha deste painel' : ' · outra planilha'}
                </span>
                {!f.appsScriptUrl && (
                  <span className="mt-2 block text-sm font-semibold text-danger">
                    Planilha ainda não ligada ao site.
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <Notice tone="error">{msg}</Notice>
      </div>
    );

  const same = chosen === CONFIG.modalidade;
  const { slug, appsScriptUrl } = FORMULARIOS[chosen];
  const back = () => setChosen(null);

  if (!appsScriptUrl)
    return (
      <div className="space-y-4">
        <button type="button" onClick={back} className="min-h-11 font-semibold text-primary">
          ← Formulários
        </button>
        <Notice tone="error">
          A planilha do {chosen} ainda não foi ligada a este site (variável{' '}
          {chosen === 'Subsequente' ? 'VITE_APPS_SCRIPT_URL_SUBSEQUENTE' : 'VITE_APPS_SCRIPT_URL'}{' '}
          na Vercel).
        </Notice>
      </div>
    );

  const s = same ? session : other;
  if (!s)
    return (
      <div className="space-y-4">
        <button type="button" onClick={back} className="min-h-11 font-semibold text-primary">
          ← Formulários
        </button>
        <p className="mx-auto max-w-sm text-sm text-fg-muted">
          O formulário {chosen} fica na planilha dele, com os usuários de lá. Entre uma vez com o
          seu login daquela planilha (o “admin” e a senha de lá também valem).
        </p>
        <Login
          url={appsScriptUrl}
          title={`Entrar no ${chosen}`}
          onLogin={(n) => {
            saveSession(n, slug);
            setOther(n);
          }}
        />
      </div>
    );

  if (s.papel !== 'direcao')
    return (
      <div className="space-y-4">
        <button type="button" onClick={back} className="min-h-11 font-semibold text-primary">
          ← Formulários
        </button>
        <Notice tone="error">Só a direção edita o formulário.</Notice>
      </div>
    );

  return (
    <FormEditor
      key={chosen}
      modalidade={chosen}
      sessao={s.sessao}
      onBack={back}
      onPublished={(r) => same && onPublished(r)}
      onExpired={() => {
        if (same) return onExpired();
        clearSession(slug);
        setOther(null);
        setMsg('');
      }}
    />
  );
}
