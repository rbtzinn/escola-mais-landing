import { useState } from 'react';
import { periodoValido, proximoPeriodo, tituloFor } from '@/config';
import { replyMessage } from '@/lib/adminApi';
import { usePanelConfig } from './panelConfig';
import type { Run } from './types';
import { Button, Card, Notice, TextField } from './ui';

/**
 * Ano (Integrado) ou semestre (Subsequente) em que as matrículas entram. Fica na aba Config da
 * planilha; o formulário lê ao abrir e o título acompanha. Salvar já cria a aba nova.
 */
export function EnrollmentYear({ atual, run }: { atual: string; run: Run }) {
  const CONFIG = usePanelConfig();
  const SUB = CONFIG.modalidade === 'Subsequente';
  const NOME = SUB ? 'semestre' : 'ano';
  const vigente = atual || CONFIG.periodo;
  const [valor, setValor] = useState(proximoPeriodo(CONFIG.modalidade, vigente));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const invalido =
    valor && !periodoValido(CONFIG.modalidade, valor)
      ? SUB
        ? 'Use o ano e o semestre, por exemplo 2028.1.'
        : 'Use só o ano, por exemplo 2028.'
      : undefined;

  const save = async () => {
    if (!valor || invalido) return;
    setBusy(true);
    setMsg(null);
    // periodo vazio: o painel volta já mostrando a aba nova.
    const r = await run('ano_matricula', { ano: valor, periodo: '' });
    setBusy(false);
    if (r.status === 'ok') {
      setMsg({ tone: 'ok', text: `Pronto. As novas matrículas entram na aba ${valor}.` });
      setValor(proximoPeriodo(CONFIG.modalidade, valor));
    } else setMsg({ tone: 'error', text: replyMessage(r) });
  };

  return (
    <Card title={SUB ? 'Semestre da matrícula' : 'Ano da matrícula'}>
      <p className="mb-4 rounded-xl bg-muted px-4 py-3">
        Agora: <strong>{vigente}</strong>
        {!atual && (
          <span className="text-fg-muted"> (padrão do site; ainda não salvo na planilha)</span>
        )}
        <span className="mt-1 block text-sm text-fg-muted">
          Título do formulário: “{tituloFor(CONFIG.modalidade, vigente)}”
        </span>
      </p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="space-y-4"
      >
        <TextField
          id="ano-matricula"
          label={SUB ? 'Novo semestre' : 'Novo ano'}
          value={valor}
          onChange={(v) => setValor(v.replace(SUB ? /[^\d.]/g : /\D/g, '').slice(0, SUB ? 6 : 4))}
          inputMode="decimal"
          placeholder={SUB ? '2028.1' : '2028'}
          error={invalido}
          hint={`As matrículas antigas ficam na aba de cada ${NOME}. Salvar já cria a aba nova na planilha.`}
        />
        <Notice tone={msg?.tone}>{msg?.text}</Notice>
        <Button
          type="submit"
          disabled={busy || !valor || !!invalido || valor === atual}
          icon="calendar"
        >
          {busy ? 'Salvando…' : `Mudar para ${valor || '…'}`}
        </Button>
      </form>
    </Card>
  );
}
