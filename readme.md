# AgroAgrega

> E-commerce de produtos agropecuários: catálogo, carrinho, cupons, checkout com Mercado Pago, pedidos e o assistente de compras **Tourino**.

Projeto acadêmico do curso Autonomia e Renda Petrobras/SENAI.

**Site (front):** [phduartebjj.github.io/E-commerce-AgroAgrega](https://phduartebjj.github.io/E-commerce-AgroAgrega/)

---

## Funcionalidades

- Catálogo com busca, filtros, comparação de produtos, avaliações e perguntas
- Carrinho, cupons, cálculo de frete por CEP e checkout (Pix, boleto e cartão)
- Pedidos com comprovante em PDF
- Conta do cliente: endereços, favoritos, avatar e preferências
- Programa de membro Agro+
- Assistente de compras Tourino
- Painel administrativo de produtos e pedidos

O backend com banco real está sendo construído em `api/`. Até cada módulo ficar pronto, a tela correspondente do front ainda usa dados locais.

---

## Tecnologias

| Camada | Tecnologia |
| :--- | :--- |
| Front | Angular 21, TypeScript, CSS, Vitest |
| API | NestJS 12, Zod, Vitest |
| Banco | MongoDB Atlas, Mongoose |
| Pagamento | Mercado Pago |
| CI/CD | GitHub Actions, GitHub Pages |

---

## Estrutura

```text
E-commerce-AgroAgrega/
├── e-commerce-AgroAgrega/   # front em Angular
├── api/                     # API em NestJS
├── docs/                    # contratos da API e modelagem do banco
├── AI_PROJECT_CONTEXT.md    # regras, arquitetura e frentes do time
└── CONTRIBUTING.md          # branches, commits e PRs
```

---

## Como rodar

Pré-requisitos: [Git](https://git-scm.com/) e [Node.js](https://nodejs.org/) 22.

### Front

```bash
cd e-commerce-AgroAgrega
npm ci
npm start
```

Abre em `http://localhost:4200/`.

### API

```bash
cd api
npm ci
cp .env.example .env      # no Windows: copy .env.example .env
```

Preencha o `.env` (peça a URI do banco ao Duarte, nunca a coloque no git) e rode:

```bash
npm run start:dev
```

Teste em `http://localhost:3000/api/v1/health`.

Comandos úteis na pasta `api`: `npm test`, `npm run lint`, `npm run build`, `npm run format`.

---

## Documentação

- [`AI_PROJECT_CONTEXT.md`](AI_PROJECT_CONTEXT.md): regras do sistema, arquitetura e frentes do time (leia antes de codar ou de pedir código a uma IA)
- [`CONTRIBUTING.md`](CONTRIBUTING.md): fluxo do Git, commits, tamanho de PR e checklist
- [`docs/API_CONTRACTS_AND_SECURITY.md`](docs/API_CONTRACTS_AND_SECURITY.md): rotas, formato de resposta, permissões e segurança
- [`docs/DATABASE_AND_RULES.md`](docs/DATABASE_AND_RULES.md): coleções, campos e índices

---

## Equipe

| Nome | GitHub |
| :--- | :--- |
| Pedro Henrique Duarte (líder) | [@Phduartebjj](https://github.com/Phduartebjj) |
| Igor | [@Diaas2006](https://github.com/Diaas2006) |
| Gustavo Mendonça | [@GustavoOMendonca](https://github.com/GustavoOMendonca) |
| Lorran | [@Lorran-Ribeiro](https://github.com/Lorran-Ribeiro) |
| Gustavo Leite | [@gustavoleite3604-arch](https://github.com/gustavoleite3604-arch) |
| Yuri | [@Yuri-dev19](https://github.com/Yuri-dev19) |
| Nathan | [@Zaczin17](https://github.com/Zaczin17) |

---

## Licença

Projeto desenvolvido para fins estritamente acadêmicos.
