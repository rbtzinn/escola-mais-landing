# Planilha da matrícula (Google Sheets + Apps Script)

São **duas planilhas**, cada uma com o seu script: uma para o Integrado ("2027 Matrícula Integrado ETE Chico Science", a que já existe) e outra para o Subsequente ("2027.1 Matrícula Subsequente ETE Chico Science"). Faça o passo a passo abaixo uma vez para cada planilha, com o **mesmo** `Code.js`.

Passo a passo (uns 10 minutos), feito na conta Google que vai ser **dona** das planilhas e do script (pode ser a de quem cuida do sistema). Quem só usa recebe a planilha compartilhada e o acesso ao painel: nunca precisa abrir o Apps Script nem refazer implantações. Os dados são de menores de idade e incluem saúde e cor/raça: compartilhe só com a direção e a secretaria.

1. **Planilha:** não precisa criar. Com o script feito direto no script.new, o `setup` cria a planilha no seu Google Planilhas, com o nome pelo `PERIODO` (`2027.1` → "2027.1 Matrícula Subsequente ETE Chico Science"), e se liga a ela sozinho. A do Integrado já existe: só troque o nome para "2027 Matrícula Integrado ETE Chico Science".
2. **Abrir o editor:** abra https://script.new (no celular, pelo Chrome com "Site para computador"). Também dá para abrir por uma planilha que já existe, em **Extensões > Apps Script**.
3. **Colar o script:** apague o que estiver no editor, cole todo o conteúdo de [`Code.js`](./Code.js) e salve.
4. **Propriedades do script:** em **Configurações do projeto** (engrenagem) > **Propriedades do script**, adicione:
   - `SHEET_ID`: não precisa; o `setup` preenche quando cria a planilha. Só crie à mão para ligar o script a uma planilha que já existe (pode ser o link inteiro);
   - `FORM_TOKEN` = um código qualquer contra spam, por exemplo `ete-2026-x7k2`, igual ao `VITE_FORM_TOKEN` da Vercel;
   - `ADMIN_SENHA` = a senha de emergência do painel (login `admin`). Use uma senha forte e guarde bem;
   - `PERIODO` (opcional, só na primeira vez) = `2027` na do Integrado e `2027.1` na do Subsequente: o `setup` copia para a aba **Config** e já cria a aba do período. Depois, o ano se troca pelo painel (aba **Período**).
5. **Criar as abas:** escolha a função `setup` e clique em **Executar**. Autorize com a conta da escola. Na planilha aparecem a aba do período (ex.: **2027**), **Resumo por curso**, **Aprovados** e **Config** (e as escondidas **Usuários** e **Locais**). Na planilha do Integrado, a aba antiga **Matrículas** vira **2026**, com tudo dentro. O `setup` também começa a calcular a distância das matrículas antigas; se faltar alguma, rode `calcularDistancias`.
   - **Permissão nova:** a distância usa o serviço de mapas do Google, então o Google pede autorização de novo. Pode aceitar.
   - **Aprovados (opcional):** se tiver a lista, cole aqui. Só **CPF** e **Data de nascimento** (dd/mm/aaaa) são obrigatórios; **Modalidade** e **Curso** servem para conferir o curso escolhido. A lista **não bloqueia ninguém**: é um checklist.
   - **Config:** se quiser, preencha **Início da matrícula** e **Fim da matrícula** (dd/mm/aaaa). Em branco, o formulário fica aberto. A linha **Ano/semestre da matrícula** diz em que aba as matrículas entram; troque pelo painel.
6. **Publicar:** **Implantar > Nova implantação**, tipo **App da Web**:
   - _Executar como:_ **Eu** (a conta dona da planilha);
   - _Quem pode acessar:_ **Qualquer pessoa** (os alunos não fazem login; quem grava é o script).

   Copie a **URL do app da Web** (termina em `/exec`).

7. **Ligar o formulário:** na Vercel, em **Settings > Environment Variables**, crie a URL do passo 6: `VITE_APPS_SCRIPT_URL` na planilha do Integrado e `VITE_APPS_SCRIPT_URL_SUBSEQUENTE` na do Subsequente; e `VITE_FORM_TOKEN` (o código do passo 4; se usar códigos diferentes, `VITE_FORM_TOKEN_INTEGRADO` e `VITE_FORM_TOKEN_SUBSEQUENTE`). Depois, faça um **Redeploy**.
8. **Compartilhar:** em **Compartilhar**, dê acesso de **Editor** só à direção e à secretaria. Como o script roda como "Eu", quem grava é sempre a conta dona.
9. **Painel:** abra `/admin` (ex.: `https://…vercel.app/admin`) e escolha a modalidade no seletor. Cada planilha tem os seus usuários; crie o mesmo login e senha nas duas para entrar nas duas de uma vez. Entre com o login `admin` e a `ADMIN_SENHA`. Na aba **Usuários**, crie um usuário para cada pessoa (direção ou coordenação) e passe o login e a senha para ela. Depois disso, use o `admin` só em emergência.

## Painel (/admin)

- **Direção** vê e faz tudo; **coordenação** só vê as matrículas e muda o status.
- **Visão geral:** matrículas ativas, matriculados, pendentes e cancelados; gráfico por curso e envios por dia; lista dos pendentes com o motivo.
- **Matrículas:** busca por nome, CPF ou protocolo, filtro por curso e status, ficha completa do aluno e **Baixar planilha (CSV)**, que abre no Excel.
- **Status:** toda matrícula entra como **Matriculado**. A coordenação pode marcar **Pendente** ou **Cancelado**, os dois com motivo obrigatório (ex.: "Documentação errada"). Cancelada, a linha **sai da aba do ano e vai para a aba Cancelados** (uma só, com a coluna **Período**), e a aba do ano fica só com quem vale para montar as turmas. O CPF cancelado fica **bloqueado** no período até a coordenação abrir a ficha e tocar em **Liberar novo envio** (grava quem liberou e quando na coluna **Liberado para reenviar** da aba Cancelados). Voltando para Matriculado ou Pendente pelo painel, a linha volta para o fim da aba do ano com o mesmo protocolo. O protocolo tem contador próprio e nunca repete. As matrículas que já estavam canceladas nas abas dos anos vão para Cancelados sozinhas na primeira vez que o painel abre depois de atualizar o script. Fica registrado quem mudou e quando.
- **Período:** as datas de início e fim (vão para a aba **Config**).
- **Exceções:** libera um aluno específico (CPF + nascimento) a se matricular **fora do período**, **uma vez só, até o prazo**.
- **Aprovados:** cole a lista direto da planilha da seleção; o painel mostra o que está certo e o que foi recusado antes de salvar.
- **Diploma:** na ficha do aluno, SISTEC, registro, folha, livro, data de conclusão (se for diferente da do curso) e semestres e frequências (Enfermagem), em colunas novas da aba Matrículas e o botão que baixa o .docx; na aba Diploma do painel (direção), a configuração, guardada na aba **Diploma** da planilha (não edite à mão).
- **Usuários:** criar, trocar senha e desativar. As senhas ficam embaralhadas na aba **Usuários** (escondida e protegida): ninguém consegue ler.
- Login vale por 8 horas. Depois de 5 senhas erradas, o login fica bloqueado por 15 minutos.

## O que o script faz

- **Uma aba por período:** grava na aba do ano ou semestre da linha "Ano/semestre da matrícula" da **Config** (trocada pelo painel, que já cria a aba). Com a linha em branco, vale o que o site mandou (`2027`, `2027.1`) e a aba nasce no primeiro envio. A coluna "Ano de ingresso" segue a aba. O protocolo leva o período (`MAT-2027.1-0001`). O **Resumo por curso** mostra todos os períodos e o total do mais novo. Config, Aprovados, Exceções, Usuários e Diploma valem para todos.
- **Cabeçalho ligado às perguntas:** cada cabeçalho das abas de período tem uma nota com a pergunta dele. Mudar o nome na planilha muda o texto da pergunta no site, pelo gatilho de edição que o `setup` instala. Fica no Histórico como "Planilha (e-mail)". Nas colunas que o sistema lê, o cabeçalho volta ao nome; nas colunas do sistema, num cabeçalho apagado ou num nome repetido, também volta, com um aviso.
- **Formulário editado no painel:** a aba escondida **Formulário** guarda uma linha por versão publicada (versão, data, quem, o que mudou e o formulário). A última é a que vale. Não edite à mão. Ao publicar, as colunas cujo texto mudou são renomeadas em todas as abas de período. Só a direção publica.
- **Distância da escola:** coluna "Distância da escola (km)", em linha reta, pelo bairro e pela cidade (sem bairro achado, pela cidade). Cada bairro é buscado uma vez no serviço de mapas do Google e fica na aba escondida **Locais**; se um bairro ficar errado, apague a linha dele lá e rode `calcularDistancias`. A escola é buscada pelo endereço (troque com a propriedade `ESCOLA_ENDERECO`).

- **Lista de aprovados como checklist:** ninguém é barrado por não estar na lista. Cada matrícula ganha a coluna **Lista de aprovados**: **Sim**, **Não** (amarelo), **Sim, curso diferente** (amarelo: o curso escolhido não bate com o da lista) ou **Sem lista** (aba Aprovados vazia).
- **Período:** no começo do formulário (CPF e nascimento) e no envio, fora das datas da aba **Config**, recusa e mostra o período. Uma exceção libera um aluno.
- **Muitos alunos ao mesmo tempo:** só a reserva da linha entra na fila (um contador nas propriedades do script); a gravação é em paralelo e o resumo se atualiza a cada 5 minutos. O limite de verdade é do Google: uma conta comum roda uns 30 scripts ao mesmo tempo, e o excesso recebe uma página de erro. O site trata isso como "congestionado" e tenta de novo sozinho (até 5 vezes, em tempos sorteados), mostrando "Muita gente enviando agora…". Teste de carga real (dezembro de 2026): 200 alunos com 50 enviando juntos, todos gravaram (espera típica de 13 s); 400 com 100 apertando Enviar no mesmo instante, 94,5% gravaram e o resto viu "Tentar de novo" com as respostas salvas no aparelho.
- **Limites:** mais de 300 pedidos por minuto no total (umas 150 matrículas, porque cada uma faz a conferência e o envio) são recusados por um minuto; o aluno vê "Muitas tentativas" e as respostas continuam salvas no aparelho.
- **Status:** toda matrícula entra como **Matriculado**; **Pendente** fica amarelo e **Cancelado** fica cinza (sai do resumo; o CPF fica bloqueado até liberar no painel). Mude pelo painel (só ele move a linha para a aba Cancelados; marcar Cancelado direto na planilha deixa a linha onde está até o próximo cancelamento pelo painel); o **Resumo por curso** se atualiza sozinho.
- Confere de novo o CPF e o formato do envio (quem chama o script direto não passa pelo formulário).
- **CPF repetido:** se o CPF já tem matrícula no período atual que não está **Cancelado**, o formulário avisa logo depois do CPF ("Você já mandou a matrícula com esse CPF (em dd/mm/aaaa). Se não foi você, ou se mandou algo errado, fale com a coordenação") e não deixa enviar de novo. Se a matrícula desse CPF foi **cancelada**, o aviso é outro ("Sua matrícula com esse CPF foi cancelada pela coordenação. Para saber mais, fale com a coordenação"), sem mostrar o motivo, e o envio também fica bloqueado. Para o aluno mandar de novo, a coordenação abre a ficha da matrícula cancelada no painel e toca em **Liberar novo envio**. Uma nova tentativa automática do mesmo envio (resposta perdida na rede) recebe o mesmo protocolo, sem aviso.
- Impede que uma resposta vire fórmula (texto que começa com `=`, `+`, `-` ou `@`).
- Grava uma linha por aluno, com data e hora, protocolo (`MAT-2026-0001`) e CPF só com números. Tudo é gravado como texto, para não perder zeros à esquerda.
- Se o formulário ganhar perguntas novas, as colunas novas entram no fim, sem bagunçar as antigas.

## Velocidade

O Apps Script sempre tem uma espera mínima por pedido (em geral cerca de 1 segundo), mas o script evita o resto:

- **Uma viagem por ação do painel:** a resposta de status, período, exceção, aprovados e usuários já traz o painel atualizado.
- **Lê só o que precisa:** a conferência de CPF lê duas colunas (CPF e Status), não a matrícula inteira; o resumo lê três colunas e não refaz a formatação.
- **Conferência sem fila:** a conferência do começo do formulário só lê, então não espera as gravações dos outros alunos.
- **Aquecimento:** o formulário e a tela de login do painel mandam um `ping` ao abrir, para o script já estar acordado.

Para ver quanto cada pedido levou, abra o editor do Apps Script e entre em **Execuções**.

## Mudou o script?

Depois de editar o `Code.js`, cole de novo no editor, rode `setup` de novo (ele não apaga nada; cria o que faltar, refaz a formatação do resumo e pode pedir uma nova autorização) e use **Implantar > Gerenciar implantações > Editar (lápis) > Versão: Nova versão**. Assim a URL continua a mesma.
