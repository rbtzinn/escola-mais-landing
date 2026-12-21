import { onlyDigits } from './cpf';

/** Recusas da planilha que valem tanto na conferência do começo quanto no envio. */
export type Blocked =
  | { status: 'fora_do_periodo'; inicio: string; fim: string }
  | { status: 'muitas_tentativas' }
  /** Esse CPF já tem matrícula valendo no período (só a coordenação cancela). */
  | { status: 'ja_enviado'; enviadoEm: string }
  /** Matrícula desse CPF cancelada pela coordenação no período (só ela libera, reativando). */
  | { status: 'cancelado' }
  | { status: 'sem_configuracao' }
  | { status: 'erro'; message: string };

/** Envio gravado: protocolo, data e hora e os próximos passos (para o comprovante). */
export type SubmitResult =
  | {
      status: 'ok';
      protocolo: string;
      enviadoEm: string;
      proximos: string;
      /** Aba em que a matrícula entrou (o ano escolhido no painel). */
      periodo: string;
    }
  | Blocked;

/** A matrícula está aberta para esse aluno (no período ou com exceção). */
export type CheckResult = { status: 'ok' } | Blocked;

export interface Payload {
  token: string;
  /** Ano ou semestre da matrícula ("2027", "2027.1"): a aba da planilha. */
  periodo: string;
  cpf: string;
  columns: string[];
  row: string[];
  /** Pergunta de cada coluna (liga o cabeçalho da planilha à pergunta: mudar um muda o outro). */
  ids?: string[];
}

export type Reply = {
  status?: string;
  protocolo?: string;
  enviadoEm?: string;
  proximos?: string;
  periodo?: string;
  message?: string;
  inicio?: string;
  fim?: string;
};

/**
 * POST para o app da web do Apps Script. Usa text/plain de propósito: assim o navegador não faz
 * a checagem prévia de CORS, que o Apps Script não responde.
 */
export async function post<T = Reply>(
  url: string,
  body: object,
  fetcher: typeof fetch = fetch,
): Promise<T | null> {
  try {
    const res = await fetcher(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function blocked(data: Reply | null): Blocked {
  if (!data) return { status: 'erro', message: 'Sem conexão com a planilha.' };
  switch (data.status) {
    case 'muitas_tentativas':
      return { status: data.status };
    case 'fora_do_periodo':
      return { status: 'fora_do_periodo', inicio: data.inicio ?? '', fim: data.fim ?? '' };
    case 'ja_enviado':
      return { status: 'ja_enviado', enviadoEm: data.enviadoEm ?? '' };
    case 'cancelado':
      return { status: 'cancelado' };
    default:
      return { status: 'erro', message: data.message ?? 'Resposta inesperada da planilha.' };
  }
}

/** O que a planilha diz ao abrir: o ano ou semestre e o formulário editado no painel. */
export interface PingInfo {
  /** '' se a planilha não disse (ou não respondeu). */
  periodo: string;
  /** null: a planilha não respondeu; versão 0: vale o formulário de fábrica. */
  formulario: { versao: number; dados: string } | null;
  /** Período de inscrição hoje (null: a planilha não disse). */
  matricula?: Janela | null;
}

/** Situação do período de inscrição: antes de abrir, aberto ou encerrado. */
export interface Janela {
  status: 'antes' | 'aberto' | 'depois';
  inicio: string;
  fim: string;
}

/**
 * Acorda o script da planilha: o Apps Script "dorme" quando ninguém o usa e o primeiro pedido
 * paga a espera. Chamado ao abrir a página, para o pedido de verdade já encontrar o script pronto.
 * Não envia dado nenhum e ignora falhas. Devolve o ano ou semestre da matrícula e o formulário
 * escolhidos no painel.
 */
export async function warmUp(url: string, fetcher: typeof fetch = fetch): Promise<PingInfo> {
  if (!url) return { periodo: '', formulario: null };
  const data = await post<
    Reply & { formulario?: { versao?: number; dados?: string }; matricula?: Partial<Janela> }
  >(url, { action: 'ping' }, fetcher);
  if (!data) return { periodo: '', formulario: null };
  const f = data.formulario;
  const m = data.matricula;
  return {
    matricula:
      m && (m.status === 'antes' || m.status === 'aberto' || m.status === 'depois')
        ? { status: m.status, inicio: String(m.inicio ?? ''), fim: String(m.fim ?? '') }
        : null,
    periodo: typeof data.periodo === 'string' ? data.periodo : '',
    formulario:
      f && typeof f.dados === 'string'
        ? { versao: Number(f.versao) || 0, dados: f.dados }
        : { versao: 0, dados: '' },
  };
}

/** Falha que vale tentar de novo: sem resposta ou a planilha não conseguiu gravar a tempo. */
const congestionado = (d: Reply | null) =>
  !d || (d.status === 'erro' && /Falha ao gravar/.test(d.message ?? ''));

/**
 * POST com novas tentativas. Uma conta Google comum roda uns 30 scripts ao mesmo tempo: além
 * disso, o Google devolve uma página de erro (vira null aqui). As esperas são sorteadas em volta
 * de `waits`, para os alunos não voltarem todos no mesmo instante.
 */
async function postRetrying(
  url: string,
  body: object,
  fetcher: typeof fetch,
  waits: number[],
  onRetry?: () => void,
): Promise<Reply | null> {
  let data = await post(url, body, fetcher);
  for (const ms of waits) {
    if (!congestionado(data)) break;
    onRetry?.();
    await new Promise((r) => setTimeout(r, ms * (0.6 + Math.random() * 0.8)));
    data = await post(url, body, fetcher);
  }
  return data;
}

/**
 * Confere, antes do aluno preencher o resto, se a matrícula está aberta para esse CPF e
 * nascimento (período ou exceção). A lista de aprovados não bloqueia: vira checklist na planilha.
 */
export async function checkInicio(
  url: string,
  input: { token: string; periodo: string; cpf: string; nascimento: string },
  fetcher: typeof fetch = fetch,
  /** Esperas antes de cada nova tentativa (ms). */
  waits: number[] = [1500, 4000, 8000, 15000],
  /** Avisado a cada nova tentativa (a tela diz "Muita gente agora…"). */
  onRetry?: () => void,
): Promise<CheckResult> {
  if (!url) return { status: 'sem_configuracao' };
  const body = { ...input, action: 'check', cpf: onlyDigits(input.cpf) };
  // Planilha congestionada ou rede instável: tenta de novo sozinho, como no envio.
  const data = await postRetrying(url, body, fetcher, waits, onRetry);
  if (data?.status === 'ok') return { status: 'ok' };
  return blocked(data);
}

/** Envia a matrícula. A planilha confere tudo de novo antes de gravar. */
export async function submitMatricula(
  url: string,
  payload: Payload,
  fetcher: typeof fetch = fetch,
  /** Esperas antes de cada nova tentativa (ms). */
  waits: number[] = [2000, 4000, 8000, 15000, 25000],
  /** Avisado a cada nova tentativa (a tela diz "Muita gente enviando agora…"). */
  onRetry?: () => void,
): Promise<SubmitResult> {
  if (!url) return { status: 'sem_configuracao' };
  // O código do envio é o mesmo nas novas tentativas: se uma delas já gravou, a planilha devolve
  // o mesmo protocolo (e não o aviso de CPF que já tem matrícula).
  const body = { ...payload, cpf: onlyDigits(payload.cpf), envio: newEnvioId() };
  // Planilha congestionada (muitos alunos ao mesmo tempo) ou rede instável: tenta de novo sozinho.
  const data = await postRetrying(url, body, fetcher, waits, onRetry);
  if (data?.status === 'ok' && data.protocolo)
    return {
      status: 'ok',
      protocolo: data.protocolo,
      enviadoEm: data.enviadoEm ?? '',
      proximos: data.proximos ?? '',
      periodo: data.periodo ?? payload.periodo,
    };
  return blocked(data);
}

/** Código único de um clique em Enviar. */
function newEnvioId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Mensagem para o aluno. */
export function blockedMessage(r: Blocked): string {
  switch (r.status) {
    case 'fora_do_periodo':
      return r.inicio && r.fim
        ? `As matrículas estão fechadas. O período é de ${r.inicio} a ${r.fim}.`
        : r.inicio
          ? `As matrículas abrem em ${r.inicio}.`
          : 'As matrículas estão encerradas. Procure a secretaria.';
    case 'ja_enviado':
      return `Você já mandou a matrícula com esse CPF${r.enviadoEm ? ` (em ${r.enviadoEm})` : ''}. Se não foi você, ou se mandou algo errado, fale com a coordenação.`;
    case 'cancelado':
      return 'Sua matrícula com esse CPF foi cancelada pela coordenação. Para saber mais, fale com a coordenação.';
    case 'muitas_tentativas':
      return 'Muitas tentativas agora. Espere alguns minutos e tente de novo.';
    case 'sem_configuracao':
      return 'Demonstração: a planilha da escola ainda não foi ligada a este formulário.';
    case 'erro':
      return `Não foi possível conferir agora (${r.message}). Tente de novo em instantes.`;
  }
}
