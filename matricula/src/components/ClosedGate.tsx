import { useState } from 'react';
import { CONFIG } from '@/config';
import { Icon } from '@/components/icons';
import { TextField } from '@/components/ui/TextField';
import { isValidCpf, maskCpf } from '@/lib/cpf';
import { maskDate, parseDate } from '@/lib/masks';
import { blockedMessage, checkInicio, type Janela } from '@/lib/submit';

/**
 * Formulário fora do período: avisa logo ao abrir, antes de o aluno preencher qualquer coisa.
 * Quem foi liberado pela escola (exceção no painel) confere CPF e nascimento e entra.
 */
export function ClosedGate({
  janela,
  periodo,
  onLiberado,
}: {
  janela: Janela;
  periodo: string;
  onLiberado: (cpf: string, nascimento: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [cpf, setCpf] = useState('');
  const [nasc, setNasc] = useState('');
  const [tentou, setTentou] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const errCpf = tentou && !isValidCpf(cpf) ? 'Confira o CPF.' : undefined;
  const errNasc = tentou && !parseDate(nasc) ? 'Use dd/mm/aaaa.' : undefined;

  const antes = janela.status === 'antes';
  const titulo = antes ? 'As matrículas ainda não abriram' : 'As matrículas estão encerradas';
  const texto = antes
    ? `Abrem em ${janela.inicio}${janela.fim ? ` e vão até ${janela.fim}` : ''}. Volte nesse dia por este mesmo link.`
    : `O período foi${janela.inicio ? ` de ${janela.inicio}` : ''}${janela.fim ? ` até ${janela.fim}` : ''}. Dúvidas, procure a secretaria da escola.`;

  const conferir = async () => {
    setTentou(true);
    if (!isValidCpf(cpf) || !parseDate(nasc)) return;
    setBusy(true);
    setMsg('');
    const r = await checkInicio(CONFIG.appsScriptUrl, {
      token: CONFIG.token,
      periodo,
      cpf,
      nascimento: nasc,
    });
    setBusy(false);
    if (r.status === 'ok' || r.status === 'sem_configuracao') return onLiberado(cpf, nasc);
    setMsg(
      r.status === 'fora_do_periodo'
        ? 'Não achamos liberação para esse CPF e data de nascimento. Confira os dados ou fale com a secretaria.'
        : blockedMessage(r),
    );
  };

  return (
    <section
      aria-labelledby="fechado-titulo"
      className="mx-auto max-w-xl space-y-5 rounded-3xl border-2 border-fg/15 bg-surface p-6 sm:p-8"
    >
      <Icon name="calendar" size={36} className="text-primary" />
      <h2 id="fechado-titulo" className="font-display text-3xl font-extrabold text-balance">
        {titulo}
      </h2>
      <p className="text-lg">{texto}</p>

      {!aberto ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="min-h-11 text-left font-semibold text-primary underline underline-offset-4"
        >
          Fui liberado pela escola
        </button>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void conferir();
          }}
          className="space-y-4 border-t-2 border-fg/10 pt-5"
        >
          <p className="text-fg-muted">
            Se a escola liberou sua matrícula fora do período, confirme seus dados para entrar.
          </p>
          <TextField
            id="liberado-cpf"
            label="Seu CPF"
            value={cpf}
            onChange={(v) => setCpf(maskCpf(v))}
            inputMode="numeric"
            autoComplete="off"
            error={errCpf}
          />
          <TextField
            id="liberado-nasc"
            label="Data de nascimento"
            value={nasc}
            onChange={(v) => setNasc(maskDate(v))}
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            autoComplete="bday"
            error={errNasc}
          />
          <div role="status" aria-live="polite">
            {msg && (
              <p className="rounded-xl border-2 border-danger/50 bg-danger/10 px-4 py-3 font-semibold">
                {msg}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-on-primary disabled:opacity-60"
          >
            {busy ? 'Conferindo…' : 'Conferir e entrar'}
          </button>
        </form>
      )}
    </section>
  );
}
