import { useState } from 'react';
import { api, replyMessage, type Session } from '@/lib/adminApi';
import { Button, Notice, TextField } from './ui';

export function Login({
  onLogin,
  url,
  urls,
  title = 'Entrar no painel',
}: {
  /** Chamado uma vez por planilha em que o login deu certo (`i`: posição em `urls`). */
  onLogin: (s: Session, i: number) => void;
  /** Planilha de outro formulário (padrão: a deste painel). */
  url?: string;
  /** Várias planilhas de uma vez (o /admin entra no Integrado e no Subsequente juntos). */
  urls?: string[];
  title?: string;
}) {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!login.trim() || !senha) {
      setError('Preencha o login e a senha.');
      return;
    }
    setBusy(true);
    setError('');
    const body = { login: login.trim().toLowerCase(), senha };
    const replies = await Promise.all(
      (urls ?? [url]).map((u) => api('login', body, undefined, fetch, u)),
    );
    setBusy(false);
    let ok = false;
    replies.forEach((r, i) => {
      if (r.status !== 'ok') return;
      ok = true;
      onLogin(
        {
          sessao: String(r.sessao),
          nome: String(r.nome),
          papel: r.papel as Session['papel'],
          exp: Number(r.exp),
        },
        i,
      );
    });
    // Nenhuma deu certo: mostra o erro mais útil (senha errada antes de "sem planilha").
    if (!ok)
      setError(
        replyMessage(
          replies.find((r) => r.status === 'login_invalido' || r.status === 'muitas_tentativas') ??
            replies[0],
        ),
      );
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void submit();
      }}
      className="mx-auto max-w-sm space-y-5 rounded-2xl border-2 border-fg/15 bg-surface p-6"
    >
      <h2 className="font-display text-3xl font-extrabold">{title}</h2>
      <TextField
        id="login"
        label="Login"
        value={login}
        onChange={setLogin}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
      />
      <TextField
        id="senha"
        label="Senha"
        type="password"
        value={senha}
        onChange={setSenha}
        autoComplete="current-password"
      />
      <Notice tone="error">{error}</Notice>
      <Button type="submit" className="w-full" disabled={busy} icon={busy ? 'refresh' : 'key'}>
        {busy ? 'Entrando…' : 'Entrar'}
      </Button>
      <p className="text-sm text-fg-muted">
        Esqueceu a senha? Peça para a direção trocar no painel.
      </p>
    </form>
  );
}
