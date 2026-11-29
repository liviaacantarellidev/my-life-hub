# My Life Hub

Painel pessoal em português, com Vision Board editável, páginas favoritas, visão geral, foco, tarefas e mural. O projeto funciona sem conta ou dependências de frontend.

## Hospedagem

- **Site estático** · publique o conteúdo da pasta `public` em qualquer hospedagem estática. O painel funciona em um servidor estático local ou publicado.
- **Site com Gemini** · em uma hospedagem que execute Node.js 20 ou mais recente, use `node server.mjs` como comando de inicialização. Configure `HOST=0.0.0.0` para receber conexões externas e use a porta fornecida pelo provedor em `PORT`. Proteja o acesso ao serviço com a autenticação ou a rede privada oferecida pelo provedor antes de disponibilizá-lo com uma chave do Gemini.

Para abrir localmente com Node.js, execute `node server.mjs` e acesse `http://127.0.0.1:3000`.

## Páginas do Vision Board

Cada card abre uma página com endereço próprio. Use **Editar card** para ajustar o conteúdo que aparece na tela inicial. Na página da área, use **Personalizar página** para alterar o título, a capa, a descrição e as anotações. Você pode criar seções próprias e editar ou excluir os registros.

Em **Independência financeira**, selecione o mês para lançar receitas e despesas previstas ou realizadas, cadastrar limites por categoria e editar o saldo inicial. O saldo inicial é informado por mês. As metas de economia acompanham o progresso ao longo dos meses.

## Fluxos principais

- Em **Viagens**, abra uma viagem existente ou crie uma nova. Roteiro, reservas, checklist, orçamento e memórias ficam separados por viagem. Custos de roteiro e reservas aparecem automaticamente no orçamento. Use **Registrar pagamento** para vincular uma despesa já paga ou criar um lançamento financeiro. A divisão usa cotas iguais, arredondadas em centavos. Para moedas estrangeiras, informe o valor original e o valor efetivamente pago em reais.
- Em **Finanças**, clique no nome do mês para abrir o calendário e selecionar um período. O saldo inicial é informado por mês. O pagamento de fatura é registrado sem repetir o valor das compras nos totais. Recorrências e parcelas são lançamentos independentes que podem ser editados. As parcelas somam o valor total informado no formulário.
- Na tela inicial, **Personalizar início** controla a ordem e a densidade das seções. **+ Capturar** guarda itens na caixa de entrada. **Revisão semanal** reúne pendências e a seleção de prioridades. O modo discreto oculta resumos na tela inicial.
- Continue usando o mesmo endereço e perfil do navegador para acessar os dados que já tinha. Por exemplo, `127.0.0.1` e `localhost` têm armazenamentos separados.

## Dados pessoais

O painel salva as edições no armazenamento local do navegador, por endereço do site. A mesma URL aberta em outro navegador, aparelho ou perfil terá seus próprios dados. Limpar o armazenamento do navegador apaga os registros. Fotos de exemplo e fontes tipográficas são carregadas de serviços externos. Os atalhos ficam disponíveis após cadastrar os URLs que você usa.

## Gemini

1. Crie uma chave no [Google AI Studio](https://aistudio.google.com/apikey).
2. Defina `GEMINI_API_KEY` nos segredos da hospedagem ou no ambiente do terminal e execute `node server.mjs`. Opcionalmente, defina `GEMINI_MODEL` para escolher outro modelo disponível na sua conta.
3. Cadastre uma tarefa com prazo ou preencha suas prioridades. Abra **Perguntar ao Gemini**, marque as fontes que quer enviar e pergunte **Quais são minhas prioridades desta semana?**
4. Confira a resposta e abra os links para as seções que você autorizou.

A consulta do painel e a dos módulos usam uma cópia dos dados selecionados no formulário e não altera os registros. URLs de referência cadastrados podem fazer parte desse contexto, mas o Gemini não abre páginas externas. A chave fica no servidor.
