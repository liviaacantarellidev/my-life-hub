# My Life Hub

Painel pessoal em português, com Financeiro, Viagens, Vision Board, tarefas, mural e notificações de vencimento. Cada conta tem seu próprio espaço.

## Hospedagem

Para rodar localmente, use Node.js 20 ou mais recente e execute `node server.mjs` na raiz. Abra `http://127.0.0.1:3000` e crie a sua conta. Sem `DATABASE_URL`, o painel local usa `.hub-data`, ou o caminho definido em `MY_LIFE_HUB_DATA_DIR`.

### Vercel

1. No projeto atual da Vercel, conecte um banco Postgres (por exemplo, Neon) pelo Marketplace. Confira se `DATABASE_URL` aponta para o banco de produção no ambiente **Production** e inclui `sslmode=verify-full` para validar o certificado TLS. Se usar **Preview**, use outro banco ou outra branch do banco.
2. Execute [database/schema.sql](database/schema.sql) no editor SQL do provedor. Outra opção é executar `npm ci` e `npm run db:setup` com `DATABASE_URL` definida no terminal. O SQL pode ser executado novamente.
3. Publique o projeto na raiz do repositório usando o `vercel.json` incluído. Os arquivos de `public` são estáticos e os caminhos `/api/*` usam a Vercel Function. Os cookies usam HTTPS na Vercel. Caso o projeto já tenha configurações personalizadas, confira se o diretório de saída é `public` e se o comando de build permite a publicação da pasta `api`.
4. Abra o domínio habitual de produção e importe os registros pelo navegador conforme a seção **Dados pessoais**. Mantenha a URL existente durante a migração. Na Vercel, cada conta pode guardar até 4 MiB de registros, dentro do limite de payload da plataforma. Se a importação exceder esse limite, a cópia original permanece no navegador.

Em um servidor Node próprio, também é possível usar Postgres com `DATABASE_URL`. Para manter o armazenamento em arquivos em produção, use uma única instância, um volume privado persistente e cópias de segurança. Configure `HOST=0.0.0.0`, a porta em `PORT` e `HUB_SECURE_COOKIE=1` atrás de HTTPS.

## Páginas do Vision Board

Cada card abre uma página com endereço próprio. Use **Editar card** para ajustar o conteúdo que aparece na tela inicial. Na página da área, use **Personalizar página** para alterar o título, a capa, a descrição e as anotações. Você pode criar seções próprias e editar ou excluir os registros.

Em **Independência financeira**, selecione o mês para lançar receitas e despesas previstas ou realizadas, cadastrar limites por categoria e editar o saldo inicial. O saldo inicial é informado por mês. As metas de economia acompanham o progresso ao longo dos meses.

## Fluxos principais

- Em **Viagens**, abra uma viagem existente ou crie uma nova. Roteiro, reservas, checklist, orçamento e memórias ficam separados por viagem. Custos de roteiro e reservas aparecem automaticamente no orçamento. Use **Registrar pagamento** para vincular uma despesa já paga ou criar um lançamento financeiro. A divisão usa cotas iguais, arredondadas em centavos. Para moedas estrangeiras, informe o valor original e o valor efetivamente pago em reais.
- Em **Finanças**, clique no nome do mês para abrir o calendário e selecionar um período. O saldo inicial é informado por mês. O saldo atual usa lançamentos realizados e o saldo projetado inclui previstos. O gráfico de despesas aceita o filtro **Apenas despesas pagas**. O pagamento de fatura é registrado sem repetir o valor das compras nos totais. Recorrências e parcelas são lançamentos independentes, e as parcelas somam o valor total informado no formulário.
- Em **Notificações**, confira as despesas pendentes com vencimento na data local de hoje e clique no nome para abrir o lançamento.
- Na tela inicial, **Personalizar início** controla a ordem e a densidade das seções. **+ Capturar** guarda itens na caixa de entrada. **Revisão semanal** reúne pendências e a seleção de prioridades. O modo discreto oculta resumos na tela inicial.
- Continue usando o mesmo endereço e perfil do navegador para acessar os dados que já tinha. Por exemplo, `127.0.0.1` e `localhost` têm armazenamentos separados.

## Dados pessoais

### Confirmação de e-mail

No cadastro, informe nome completo, e-mail e senha. Abra o link recebido, informe a senha da conta e confirme. Depois, use a página de login. O link expira em uma hora e cada reenvio substitui o link anterior.

Em **Meu perfil**, é possível editar o nome e a data de nascimento opcional. Para alterar o endereço de e-mail, informe a senha atual e confirme pelo link enviado ao novo endereço. Até a confirmação, o endereço antigo continua sendo usado para entrar. As contas que já existiam antes desta atualização continuam com acesso e podem completar o perfil.

Na Vercel, execute novamente `database/schema.sql` nos bancos de **Preview** e **Production** para adicionar o campo de perfil. Verifique um domínio remetente no Resend e defina `RESEND_API_KEY`, `EMAIL_FROM` (endereço no domínio verificado) e `APP_ORIGIN` (URL HTTPS da aplicação) nos respectivos ambientes. Para Preview, também é possível usar o endereço da branch fornecido por `VERCEL_BRANCH_URL` quando a Vercel disponibiliza essa variável. Use uma base de teste separada e faça novo deploy depois de mudar as variáveis. Localmente, a configuração também é necessária para enviar e-mails reais.

As edições ficam no servidor, vinculadas à conta. Fotos de exemplo e fontes tipográficas são carregadas de serviços externos.

### Importação de registros antigos

Para trazer os dados da versão anterior:

1. Abra a versão atualizada no mesmo endereço, navegador e perfil em que os dados antigos foram criados. O endereço inclui o protocolo e a porta.
2. Crie a sua conta e entre nela. Antes de fazer novas edições nessa conta, clique em **Importar registros antigos** na navegação e confirme a origem dos registros e a conta de destino.
3. Aguarde a conferência da cópia e abra Finanças, Viagens e Planejamento para conferir seus registros. A operação mantém os dados antigos no navegador e pode ser repetida com a mesma cópia sem duplicar registros.

Se o endereço mudou, publique temporariamente a versão atualizada na origem antiga com o mesmo armazenamento de contas da nova origem. Entre na sua conta pela origem antiga, importe e confira os registros também na nova URL.

## Gemini

1. Crie uma chave no [Google AI Studio](https://aistudio.google.com/apikey).
2. Defina `GEMINI_API_KEY` nos segredos da hospedagem ou no ambiente do terminal e execute `node server.mjs`. Opcionalmente, defina `GEMINI_MODEL` para escolher outro modelo disponível na sua conta.
3. Cadastre uma tarefa com prazo ou preencha suas prioridades. Abra **Perguntar ao Gemini**, marque as fontes que quer enviar e pergunte **Quais são minhas prioridades desta semana?**
4. Confira a resposta e abra os links para as seções que você autorizou.

A consulta do painel e a dos módulos usam uma cópia dos dados selecionados no formulário e não altera os registros. URLs de referência cadastrados podem fazer parte desse contexto, mas o Gemini não abre páginas externas. A chave fica no servidor.
