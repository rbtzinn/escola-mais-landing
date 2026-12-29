# Matrícula · Escola+

Formulário de matrícula da **ETE Chico Science**, feito para substituir o Google Forms e **diminuir os erros na origem**. É um projeto separado da landing do Escola+, com o mesmo visual (rosa, creme e azul), e grava numa planilha Google Sheets da escola por Apps Script. Em `/admin` fica o **painel** da direção e da coordenação (status das matrículas, período, exceções, aprovados e usuários); veja o [passo a passo da planilha](./apps-script/README.md#painel-admin).

## O que evita erro

- **CPF:** máscara e conferência dos dígitos verificadores. Barra quase todo erro de digitação, mas não diz de quem é o CPF (isso exigiria API paga da Receita). Também recusa o mesmo CPF para duas pessoas do formulário. Se o CPF já tem matrícula no período, avisa logo no começo e manda falar com a coordenação, que cancela se precisar. CPF com matrícula cancelada no período também fica bloqueado ("foi cancelada pela coordenação") até a coordenação tocar em **Liberar novo envio** na ficha.
- **Telefones:** máscara de celular `(81) 9 9999-9999` e fixo, conferindo o DDD.
- **Datas:** `dd/mm/aaaa`, recusando data que não existe, data no futuro, expedição do RG antes do nascimento e idade fora do esperado.
- **Endereço:** o CEP preenche rua, bairro, cidade e estado (ViaCEP, com a BrasilAPI de reserva). "Não sei meu CEP" busca pelo nome da rua.
- **Estado e cidade:** escolher o estado filtra as cidades (API do IBGE; as de Pernambuco já vêm no site, para internet fraca).
- **Nomes e e-mail:** nomes sem espaço duplo e com iniciais maiúsculas; sugestão de e-mail ("gmial.com" → "gmail.com").
- **Perguntas que se adaptam:**
  - mãe ou pai falecido ou "não consta na certidão" pula os dados dele;
  - o responsável só pede dados se for "outra pessoa";
  - "Outro" sempre abre um campo de texto.
- **Opções arrumadas:** sexo com as duas opções, cor/raça no padrão do Censo Escolar, tipo sanguíneo num campo só e faixas de renda pelo salário mínimo do ano.
- **Rascunho:** o que foi digitado fica salvo no aparelho até enviar. A revisão final tem "Editar" em cada etapa.

## Dois formulários: Integrado e Subsequente

São dois links no mesmo site, cada um gravando na **sua planilha**:

| Formulário | Link | Planilha |
| --- | --- | --- |
| 2027 Matrícula Integrado ETE Chico Science | `/integrado` (e o antigo `/`) | `VITE_APPS_SCRIPT_URL` (ou `VITE_APPS_SCRIPT_URL_INTEGRADO`) |
| 2027.1 Matrícula Subsequente ETE Chico Science | `/subsequente` | `VITE_APPS_SCRIPT_URL_SUBSEQUENTE` |

A modalidade vem do link (o aluno não escolhe) e só aparecem os cursos dela. O rascunho é separado por formulário.

O **painel é um link só**: `/admin`. O login entra nas duas planilhas de uma vez (se o usuário existir nas duas) e o seletor **Modalidade** (Integrado ou Subsequente) troca o painel todo, inclusive os gráficos. Se o login só valer numa planilha, ao escolher a outra o painel pede o login daquela. Os endereços antigos `/integrado/admin` e `/subsequente/admin` continuam funcionando e já abrem na modalidade deles. Cada aba tem o seu endereço, que dá para salvar ou mandar: `/admin/graficos`, `/admin/matriculas`, `/admin/periodo`, `/admin/formularios` (e `/admin/formularios/formulariointegrado` ou `/admin/formularios/formulariosubsequente` para abrir direto o editor), `/admin/excecoes`, `/admin/aprovados`, `/admin/diploma` e `/admin/usuarios`; o voltar do navegador volta de aba. Na aba **Gráficos**, clicar numa barra ou fatia (bairro, cidade, distância, idade, sexo, cor, renda, ensino médio) **filtra o painel todo**: gráficos, Visão geral e Matrículas mostram só esses alunos. Vários filtros somam, clicar de novo tira, e uma faixa no topo mostra os filtros com um ✕ em cada. O filtro fica no endereço (`/admin/graficos?bairro=Rio+Doce+·+Olinda&sexo=Feminino`), então dá para mandar o link. A aba também tem **Filtros** (busca por nome, CPF ou protocolo, curso e status; no celular, recolhidos num botão) e, embaixo dos gráficos, a tabela **Alunos** com quem bate com os filtros: clicar no curso, status, bairro, idade ou sexo filtra, e no nome abre a ficha. Como os gráficos, essa tabela esconde as canceladas (o botão "Ver N canceladas" ou o filtro de status mostra). Na **Visão geral**, clicar num número (ativas, matriculados, pendentes ou canceladas) abre Matrículas já naquele status. A aba **Matrículas** separa por status (Ativas, Matriculadas, Pendentes e Canceladas, com o número de cada) e abre com as mais recentes; clicar em Aluno, Curso ou Envio muda a ordem, e o ícone no fim da linha baixa o diploma. O botão **Baixar matriculados (CSV)** da aba Matrículas traz só quem está Matriculado (para montar as turmas). As contagens deixam claro o que é ativo: canceladas aparecem nas listas (histórico), mas não entram nos totais de matriculados nem nos gráficos. O token pode ser o mesmo (`VITE_FORM_TOKEN`) ou um por formulário (`VITE_FORM_TOKEN_INTEGRADO`, `VITE_FORM_TOKEN_SUBSEQUENTE`).

Na planilha, cada **ano** (Integrado: `2027`) ou **semestre** (Subsequente: `2027.1`, depois `2027.2`) tem a sua aba; a aba antiga "Matrículas" vira `2026`. O painel abre no período mais novo e tem botões para ver os anteriores.

## Virada de ano ou semestre

Não precisa mexer em código nem criar planilha. No painel, aba **Período**, cartão **Ano da matrícula** (ou **Semestre**, no Subsequente), qualquer usuário (direção ou coordenação) troca para o próximo (`2028`, `2027.2`…):

- o valor fica na aba **Config** da planilha (linha "Ano/semestre da matrícula");
- a aba nova já nasce na hora, vazia e formatada; as antigas continuam lá;
- o formulário lê o ano ao abrir (no "ping" que acorda o script) e o título acompanha ("2028 Matrícula Integrado ETE Chico Science");
- quem estava com a página aberta antes da troca também cai na aba nova: quem decide é a planilha.

O nome do arquivo da planilha no Drive não muda sozinho: renomeie à mão se quiser.

## Configuração

Em [`src/config.ts`](./src/config.ts):

- período padrão de cada formulário (`FORMULARIOS`: `2027` e `2027.1`), usado só enquanto a aba Config está em branco;
- escola e logo (`public/logo-ete.webp`);
- cursos por modalidade (Integrado: Nutrição e Dietética, Farmácia; Subsequente: Farmácia, Enfermagem);
- salário mínimo (hoje R$ 1.518).

## Editar o formulário (painel, aba Formulário)

Só a direção. A aba mostra **Editar formulário Integrado** e **Editar formulário Subsequente**; o do outro formulário pede o login daquela planilha uma vez (cada um fica na sua planilha).

- **Clicou no card, edita:** texto da pergunta, dica, exemplo dentro do campo, opções (renomear, tirar, adicionar, mudar a ordem), "Outro", obrigatória ou não e **quando aparece** ("só quando a pergunta X for Y": as regras "se escolher X, abre Y").
- **✕ exclui** a pergunta ou a etapa. Ela vai para "Excluídas", com **Restaurar**. Se ela abria outras, avisa antes, porque as outras somem junto.
- **Pergunta e etapa novas**, e setas para mudar a ordem.
- **Perguntas que o sistema usa** (CPF, nascimento, modalidade, curso, nome, CEP, bairro, estado e cidade do endereço, consentimento): só o texto e a dica mudam.
- **Rascunho e Publicar:** o que você edita fica guardado no aparelho e só vai para os alunos ao clicar em **Publicar**, que mostra a lista do que muda. **Ver como o aluno vê** abre o formulário com o rascunho, sem enviar nada.
- **Histórico:** cada publicação guarda quem fez (pelo login), quando e o que mudou. **Voltar para esta versão** publica uma versão antiga de novo; também dá para voltar ao formulário original.
- **Duas pessoas ao mesmo tempo:** quem publica depois é avisado e escolhe entre ver a versão nova ou publicar por cima.
- **Planilha:** mudou o texto da pergunta, a coluna muda de nome junto, em todas as abas de ano, e as respostas continuam nela. Pergunta nova ganha coluna nova. As colunas que o sistema e os gráficos leem (Data de nascimento, Curso, Bairro, Cidade e Estado do endereço, nome, Sexo, Cor ou raça, Renda, Essa escola era) mantêm o nome, para nada quebrar.

**E pela planilha:** mudar o nome de uma coluna (o cabeçalho) de uma aba de ano muda o texto da pergunta no site. Vira uma versão nova no Histórico, como "Planilha (e-mail de quem mexeu)", e a mesma coluna é renomeada nas abas dos outros anos.

- Nas colunas que o sistema lê, o texto no site muda, mas o cabeçalho volta ao nome de antes.
- Nas colunas do sistema (Protocolo, Status, CPF do aluno…), num cabeçalho apagado ou num nome repetido, o nome volta sozinho e aparece um aviso no canto da planilha.
- Cada cabeçalho tem uma nota (passe o mouse) que diz a pergunta ligada a ele. A ligação nasce no primeiro envio de cada aba, ou ao publicar pelo painel.

Como funciona: o formulário "de fábrica" está no código (`src/lib/schema.ts`). A planilha guarda só o que mudou (`src/lib/formEdit.ts`), na aba escondida **Formulário**, uma linha por versão. O site lê a versão atual ao abrir; ela fica guardada no aparelho para abrir rápido na próxima vez.

## Gráficos do painel

Aba **Gráficos** (direção e coordenação), do período escolhido, só matrículas ativas. No computador ela usa a largura toda da tela (como a aba Matrículas), com os gráficos em duas ou três colunas. Ao filtrar, os cartões não mudam de tamanho: as barras se mexem e as zeradas ficam no lugar. Na barra fica só o número; a porcentagem aparece ao passar o mouse:

- **Onde moram:** por cidade e por bairro;
- **Distância da escola:** faixas (até 2, 2 a 5, 5 a 10, 10 a 20 e mais de 20 km), a média e um mapa simples (a escola no centro, anéis de distância e um círculo por bairro). A distância é em linha reta, pelo bairro e pela cidade, calculada pelo script da planilha (coluna "Distância da escola (km)");
- **Perfil:** idade, sexo, cor ou raça, renda e escola do ensino médio (Subsequente);
- **Comparar anos:** matrículas por curso em cada ano ou semestre.

## Integrado e Subsequente: o que muda no formulário

Cada link mostra só os cursos da sua modalidade.

As perguntas seguem os formulários do Google Forms que a escola usava:

- **Integrado:** o questionário completo; "Outro" em Sexo e "Sozinho(a)" em "Com quem você mora?".
- **Subsequente:** mais curto, como o formulário de 2026.1. Não tem tipo sanguíneo, telefone fixo, atividade física, exposições, a grade "quero aprender ou compartilhar", trabalho em grupo nem a etapa "Seu futuro". Dos pais, só nome, situação (viva, falecida…) e profissão. Tem "Pública e particular" em onde fez o ensino médio, e o nome do aluno vai para a planilha em MAIÚSCULAS. No **Integrado** aparece a etapa "Seu ensino fundamental" (escola, cidade, estado e ano de conclusão), que vai para o diploma.

No **Subsequente**, para quem já terminou o ensino médio:

- a idade aceita vai até 70 anos;
- aparece a etapa "Seu ensino médio": escola, pública ou particular, cidade e ano de conclusão.

Para **maiores de 18 anos**, em qualquer modalidade:

- a etapa do responsável some;
- dos dados da mãe e do pai, só o nome é obrigatório.

A aba "Resumo por curso" da planilha conta por modalidade e curso.

## Diploma

O painel gera o diploma em Word (.docx) no modelo do curso do aluno, sem a coordenação digitar os dados dele. Cada curso usa o modelo enviado pela escola (em `public/`):

| Curso | Modelo |
| --- | --- |
| Farmácia e Nutrição e Dietética (Integrado) | `diploma-integrado.docx` (4 blocos: FGB, IF-AC e dois IF-EPT) |
| Farmácia (Subsequente) | `diploma-farmacia-subsequente.docx` (3 módulos com total) |
| Enfermagem (Subsequente) | `diploma-enfermagem-subsequente.docx` (4 módulos com semestre e frequência, quadro de estágio) |

- **Do formulário:** nome, filiação (o nome da mãe e do pai é pedido mesmo se falecidos), naturalidade, nacionalidade, nascimento, RG e órgão, CPF, curso e a escola anterior (ensino fundamental no Integrado, ensino médio no Subsequente). Tudo sai no mesmo formato em todos os cursos: nacionalidade BRASILEIRA, órgão como o aluno escreveu (ex.: SDS-PE) e nascimento em dd/mm/aaaa.
- **Na ficha do aluno (painel, abas Matrícula, Diploma e Dados), o que só a escola tem:** código SISTEC, registro escolar, folha e livro (o registro vem sugerido e a folha calculada, 3 por folha; registro repetido é recusado), a data de conclusão (vem a do curso; dá para trocar só para aquele aluno) e, em Enfermagem, semestre e % de frequência de cada módulo. "Salvar e baixar" grava e baixa de uma vez.
- **Um clique na lista:** o botão "Diploma" em cada matrícula baixa direto quando os dados da escola já estão salvos; se faltar algo, abre a ficha mostrando o quê.
- **Na aba Diploma (direção):** cidade, cabeçalho, secretária e diretor, numeração do livro e, por curso, o modelo, a data de conclusão da turma, o texto da conclusão, a portaria, as disciplinas com C.H., os totais, o perfil e (Enfermagem) o quadro de estágio. Contas que não fecham geram aviso. Curso novo, sem modelo, começa como rascunho.

Os modelos foram gerados dos arquivos da escola por `scripts/diploma_modelo.py` (troca a mala direta por marcadores `{{chave}}` e tira os objetos OLE de ~7 MB). Se a escola trocar um modelo, rode o script de novo (instruções no topo dele).

## Rodar

```bash
cd matricula
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest (lógica, telas e funções do Apps Script)
npm run build      # checa tipos e gera dist/
npm run lint
```

Sem `VITE_APPS_SCRIPT_URL`, o envio fica em modo de demonstração e oferece baixar as respostas em CSV.

## Deploy na Vercel

Crie um **projeto novo** na Vercel a partir deste mesmo repositório, com **Root Directory = `matricula`** (framework Vite). Configure as variáveis do [passo a passo da planilha](./apps-script/README.md).

## Estrutura

- `src/lib/`: funções puras e testadas:
  - `cpf`, `masks`, `names`, `email`: validações e máscaras;
  - `cep`, `ibge`: CEP, cidades e estados;
  - `schema`: etapas, campos e regras de exibição;
  - `validate`: erros por etapa;
  - `row`: linha da planilha;
  - `draft`: rascunho no aparelho;
  - `submit`: envio e conferência do período;
  - `adminApi`, `adminData`: sessão, chamadas e números do painel;
  - `diploma`, `diplomaConfig`: dados, numeração e preenchimento do diploma.
- `charts`: números dos gráficos do painel;
- `src/admin/`: o painel `/admin` (carregado à parte; quem só se matricula não baixa).
- `src/components/`: `FieldView` (desenha cada tipo de campo), `Choices` (opções em botões) e `ui/` (lista e busca acessíveis, copiadas do Escola+).
- `apps-script/Code.js`: o script da planilha (cole no editor do Google).
