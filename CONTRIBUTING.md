# Guia de contribuição

Como o time trabalha no AgroAgrega: branches, commits, tamanho de PR e revisão.
Vale para o front (`e-commerce-AgroAgrega/`) e para a API (`api/`).

---

## 1. Fluxo do Git

- **`main`**: versão entregue. Só recebe merge vindo do `dev`.
- **`dev`**: integração do time. É a base de toda branch nova.
- **Ninguém faz push direto no `dev` nem no `main`.** Toda mudança entra por Pull Request.

### Nome das branches

Sempre em minúsculas, com hífen, e com o número da task quando houver:

| Prefixo     | Uso                                   | Exemplo                        |
| :---------- | :------------------------------------ | :----------------------------- |
| `feat/`     | funcionalidade nova                   | `feat/t12-products-list`       |
| `fix/`      | correção de bug                       | `fix/cart-total-rounding`      |
| `test/`     | só testes                             | `test/t30-checkout-e2e`        |
| `refactor/` | reorganização sem mudar comportamento | `refactor/move-models-to-core` |
| `chore/`    | dependências, configuração            | `chore/audit-fix`              |
| `docs/`     | só documentação                       | `docs/api-contracts`           |

```bash
git checkout dev
git pull
git checkout -b feat/t12-products-list
```

---

## 2. Commits (Conventional Commits, em inglês)

```text
<tipo>(<escopo>): <descrição curta no imperativo, em inglês> (Txx)
```

Tipos: `feat`, `fix`, `test`, `refactor`, `chore`, `docs`, `ci`, `perf`.

Exemplos:

- `feat(products): add list endpoint with filters (T12)`
- `fix(cart): recalculate total after coupon removal (T17)`
- `test(orders): cover price tampering on create (T23)`
- `docs(api): document cart endpoints`

Um commit = uma ideia. Evite commits como `update`, `ajustes` ou `wip` no PR final.

---

## 3. Tamanho do PR

PR grande não é revisado de verdade: acima de ~400 linhas o revisor só passa o olho e os bugs passam junto.

| Linhas alteradas | O que acontece                                                   |
| :--------------- | :--------------------------------------------------------------- |
| até **400**      | ideal                                                            |
| 401 a **800**    | o CI deixa um aviso; explique no PR por que não deu para dividir |
| acima de **800** | o CI falha; divida o PR                                          |

Não entram na conta: `package-lock.json`, arquivos `.md`, `*.tsbuildinfo` e os dados do seed (`api/src/database/seed/data/`).

### Como dividir: um PR por camada

Exemplo da T12 (listagem de produtos):

1. **PR 1:** schema e DTOs Zod
2. **PR 2:** service com testes
3. **PR 3:** controller e Swagger
4. **PR 4 (front):** tela usando a API

Cada PR referencia a issue (`Refs #22`). Só o último fecha: `Closes #22`.

### Abra o PR cedo, como rascunho

Abra um **Draft PR** logo no primeiro commit. O revisor acompanha e corrige a direção antes de o PR virar uma montanha. Quando estiver pronto, clique em **Ready for review**.

### Usando IA

Peça **um arquivo ou uma camada por vez**, nunca "crie o módulo de pedidos inteiro". Revise e entenda o que a IA gerou antes de commitar: quem abre o PR responde pelo código.

---

## 4. Padrões de código

1. **Idioma:** código e commits em inglês; textos para o usuário em pt-BR.
2. **API:** siga a arquitetura do [`AI_PROJECT_CONTEXT.md`](AI_PROJECT_CONTEXT.md) (um módulo por domínio, controller fino, regra no service, DTO em Zod).
3. **Dinheiro em centavos inteiros**, com nomes terminando em `Cents`.
4. **Imports locais da API terminam em `.js`** (o projeto é ESM).
5. **Front:** CSS puro (sem SCSS); componentes chamam a API sempre por um service de `core/services/`.
6. **Formatação:** rode `npm run format` antes de commitar.

---

## 5. Checklist do PR

Antes de pedir revisão:

- [ ] A branch saiu do `dev` atualizado e o PR aponta para `dev`
- [ ] `npm run lint`, `npm test` e `npm run build` passam (o CI confere)
- [ ] O PR tem até 400 linhas, ou explica por que não
- [ ] Commits em inglês no padrão acima
- [ ] Nenhum `.env`, senha, token ou URI no código
- [ ] Testes novos para regra de negócio ou de acesso
- [ ] Swagger atualizado para endpoints novos ou alterados
- [ ] Descrição com `Refs #N` ou `Closes #N`

**Revisores:** Igor ou Gustavo Mendonça. É preciso **1 aprovação** para o merge. Quem abriu o PR não aprova o próprio PR.

## 6. Checklist de segurança

Antes de criar ou alterar rotas e recursos:

- [ ] Toda entrada (body, params e query) passa por um DTO Zod?
- [ ] Rotas autenticadas usam `JwtAuthGuard`? Rotas administrativas usam `@Roles('ADMIN')`?
- [ ] O usuário é obtido exclusivamente do JWT (`user.sub`), nunca de `userId` enviado pelo cliente?
- [ ] Toda busca por recurso privado filtra o ID do recurso e o ID do proprietário na mesma operação?
- [ ] Recursos inexistentes ou pertencentes a outra conta retornam 404, sem revelar sua existência com 403?
- [ ] Recursos aninhados também filtram pelo proprietário e pelo ID do recurso?
- [ ] Existem testes em que o usuário B tenta consultar, atualizar ou excluir recursos do usuário A?
- [ ] Favoritos e carrinho alteram somente documentos vinculados ao usuário autenticado?
- [ ] Respostas públicas usam mapeamento explícito de campos permitidos e nunca expõem CPF, e-mail, tokens ou dados privados?
- [ ] Rotas caras ou públicas usam `@Throttle` quando necessário?
- [ ] Pacotes novos estão declarados no `package.json`, e não apenas no lock?
- [ ] Erros usam o código HTTP adequado e não expõem detalhes internos?
- [ ] Webhooks validam a assinatura antes de processar eventos e mantêm segredos somente em variáveis de ambiente?
- [ ] Operações financeiras e mudanças de status garantem idempotência e proteção contra atualizações concorrentes?
