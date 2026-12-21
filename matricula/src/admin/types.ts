import type { ApiReply, Role } from '@/lib/adminApi';

export interface Exception {
  linha: number;
  cpf: string;
  nasc: string;
  nome: string;
  periodo: boolean;
  validade: string;
  criadaPor: string;
  criadaEm: string;
  usadaEm: string;
}

export interface PanelData {
  usuario: { nome: string; papel: Role };
  hoje: string;
  /** Ano ou semestre mostrado ("2027", "2027.1"); vazio se ainda não há matrícula. */
  periodo_aba?: string;
  /** Abas de período da planilha, da mais nova para a mais antiga. */
  periodos?: string[];
  /** [período, modalidade, curso, matrículas, pendentes] de todos os períodos. */
  comparativo?: unknown[][];
  /** Coordenadas dos bairros já buscados ({ "bairro|cidade|uf": [lat, lng] }; a escola em "escola"). */
  locais?: Record<string, [number, number]>;
  cabecalho: string[];
  linhas: string[][];
  periodo: { inicio: string; fim: string };
  /** Ano ou semestre em que as matrículas entram (aba Config); vazio: o padrão do site. */
  periodo_matricula?: string;
  /** Formulário editado no painel (última versão publicada), ou null: o de fábrica. */
  formulario?: { versao: number; dados: string } | null;
  aprovados?: { cpf: string; nasc: string; nome: string; modalidade: string; curso: string }[];
  excecoes?: Exception[];
  usuarios?: { nome: string; login: string; papel: Role; ativo: boolean }[];
  /** Configuração do diploma salva (null: ainda não salva; vale o padrão do modelo). */
  diploma?: unknown;
  /** Texto dos próximos passos do comprovante. */
  proximos?: string;
  /** Protocolos das canceladas cujo CPF já pode mandar o formulário de novo. */
  liberados?: string[];
}

/** Executa uma ação no Apps Script; com sucesso, o painel recarrega os dados. */
export type Run = (action: string, body: object) => Promise<ApiReply>;
