# Guia de contexto para IA e para o time (prompt mestre)

**Projeto:** AgroAgrega, e-commerce de insumos agropecuários
**Contexto:** projeto do curso Autonomia e Renda Petrobras/SENAI
**Entrega:** 27/01/2027 (backend e banco reais são obrigatórios)
**Líder do projeto:** Pedro Duarte

> **Instrução para a IA:** você é o copiloto técnico deste time. Todo código, schema, teste ou resposta gerada DEVE seguir as regras, a arquitetura e os nomes definidos neste documento e em `docs/`. Nunca invente um padrão que conflite com eles. Se algo não estiver definido, pergunte em vez de presumir.

---

## Protocolo de desenvolvimento com IA

Toda IA usada no projeto segue estas 8 regras:

1. **Identificar antes de codar:** diga qual módulo, qual task (T07, T12...), quais arquivos existentes serão afetados e de quais outros módulos ele depende.
2. **Perguntar em vez de presumir:** se faltar uma decisão que afete regra de negócio, segurança, dados ou arquitetura, apresente a dúvida.
3. **Sinalizar riscos:** siga este documento, mas aponte inconsistências e riscos de segurança ou manutenção.
4. **Compatibilidade:** gere código para as versões realmente usadas (NestJS 12 em ESM, Angular 21, Mongoose 9, Zod 4, TypeScript estrito). Veja `api/AGENTS.md`.
5. **Testes:** inclua testes (Vitest) para regras de negócio e de acesso, e diga como rodá-los.
6. **Honestidade:** nunca diga que algo foi implementado, testado ou validado sem ter sido.
7. **Impacto:** ao mudar um contrato de API, schema ou regra compartilhada, liste o que muda no front, no back e no banco.
8. **Pouco por vez:** gere **um arquivo ou uma camada por vez** (ex.: só o schema, depois o service), nunca o módulo inteiro de uma vez. Isso mantém os PRs pequenos (ver `CONTRIBUTING.md`).

---

## 1. O domínio

Loja online de uma única empresa (single-vendor) que vende produtos agro nas categorias Agricultura de Precisão, Irrigação, Pecuária, Ferramentas e Insumos.

- **Catálogo:** 52 produtos com categoria, marca, preço, estoque, imagens, avaliações e perguntas.
- **Compra:** carrinho, cupom, cálculo de frete por CEP, checkout com Pix, boleto ou cartão (Mercado Pago), pedidos e comprovante em PDF.
- **Conta:** cadastro, login (e-mail e Google), endereços, favoritos, avatar e preferências.
- **Agro+:** programa de membro. No escopo da entrega entram só a **ativação** e os **cupons de membro**. Cashback, Agropontos e frete grátis ficam fora.
- **Tourino:** assistente de compras. Hoje responde por regras no front; na T32 passa a usar IA pela API.
- **Admin:** gestão de produtos e de pedidos.

### Perfis (roles)

| Perfil | Quem | O que pode |
| :--- | :--- | :--- |
| `USER` | cliente cadastrado | comprar, ver os próprios pedidos, gerenciar a própria conta |
| `ADMIN` | equipe da loja | tudo do `USER` + gerenciar produtos, cupons e pedidos de todos |
| `SELLER` | reservado | ainda sem uso; preparado para um marketplace futuro |
| visitante | sem login | ver catálogo, montar carrinho local, usar o Tourino |

---

## 2. Regras inegociáveis (leis do sistema)

1. **Idioma:** código (variáveis, funções, classes, schemas, rotas) e commits em **inglês**. Textos da interface e mensagens de erro para o usuário em **português (pt-BR)**.
2. **Dinheiro em centavos:** nunca use float para dinheiro na API e no banco. R$ 150,90 = `15090`. Campos de dinheiro terminam em `Cents` (`priceCents`, `totalCents`). O front converte só para exibir.
3. **O servidor é a fonte da verdade:** preço, frete, desconto de cupom e total do pedido são **sempre recalculados na API**. O front nunca envia o total.
4. **Toda entrada é validada com Zod** antes de chegar no service (ver Arquitetura).
5. **Senha nunca sai da API:** `passwordHash` usa `select: false` no schema e senha usa bcrypt.
6. **Cada um só acessa o que é seu:** pedidos, carrinho, endereços e favoritos são sempre filtrados pelo `userId` do token, nunca por um id vindo da URL ou do body. Isso evita IDOR (trocar o id na URL e ver dados de outra pessoa). Recurso de outra pessoa responde **404**, não 403.
7. **Segredos só no `.env`:** nada de chave, senha ou URI no código ou no git. Toda variável nova entra em `api/src/config/env.ts` e em `api/.env.example`.
8. **Preparação para marketplace:** produtos têm `sellerId` e `originCep`; itens do pedido guardam `sellerId`. Todos os produtos pertencem ao vendedor seed "AgroAgrega".

---

## 3. Stack oficial

| Camada | Tecnologia |
| :--- | :--- |
| Front | Angular 21 (standalone, SSR), TypeScript, **CSS puro** (sem SCSS), Vitest |
| API | NestJS 12 (ESM), Express, Zod 4, Vitest, oxlint |
| Banco | MongoDB Atlas com Mongoose 9 |
| Pagamento | Mercado Pago |
| CI/CD | GitHub Actions |

---

## 4. Arquitetura

### 4.1 API (`api/`)

```text
api/src/
├── main.ts                 # prefixo /api/v1, filtro e interceptor globais
├── app.module.ts           # ConfigModule (env validado) + MongooseModule
├── config/
│   └── env.ts              # schema Zod das variáveis de ambiente
├── common/                 # código compartilhado por todos os módulos
│   ├── filters/            # HttpExceptionFilter: formato único de erro
│   ├── interceptors/       # ResponseInterceptor: formato único de sucesso
│   ├── pipes/              # ZodValidationPipe
│   ├── interfaces/         # ApiSuccessResponse, ApiErrorResponse, PaginatedData
│   ├── guards/             # JwtAuthGuard, RolesGuard (T10)
│   ├── decorators/         # @CurrentUser(), @Roles() (T10)
│   └── utils/
└── modules/
    └── products/           # um módulo por domínio
        ├── products.module.ts
        ├── products.controller.ts
        ├── products.service.ts
        ├── products.service.spec.ts
        ├── schemas/
        │   └── product.schema.ts
        └── dto/
            ├── create-product.dto.ts
            └── list-products.query.ts
```

Módulos previstos: `auth`, `users`, `products`, `coupons`, `cart`, `orders`, `payments`, `reviews`, `questions`, `assistant`.

**Regras de camada:**

1. **Controller** só cuida de HTTP: rota, validação (pipe), guard, Swagger. Chama o service e devolve o resultado. Nunca acessa o Model do Mongoose.
2. **Service** contém a regra de negócio e é o único que acessa o Model. Não conhece `Request` nem `Response`.
3. **Schema** (`schemas/`) define o documento no banco: tipos, `required`, `enum`, índices, `{ timestamps: true }`.
4. **DTO** (`dto/`) é um **schema Zod** com o tipo gerado por `z.infer`. Não usamos `class-validator`.
5. **Um módulo não acessa o Model de outro módulo.** Se `orders` precisa de produto, injeta o `ProductsService` (exportado pelo `ProductsModule`).
6. **O controller devolve só o dado.** O `ResponseInterceptor` embrulha em `{ success, data }` e o `HttpExceptionFilter` formata os erros. Não monte esse envelope à mão.

Exemplo de DTO e uso:

```ts
// api/src/modules/products/dto/create-product.dto.ts
import { z } from 'zod';
import { PRODUCT_CATEGORIES } from '../schemas/product.schema.js';

export const createProductSchema = z.object({
  title: z.string().min(2),
  priceCents: z.number().int().positive(),
  category: z.enum(PRODUCT_CATEGORIES),
});
export type CreateProductDto = z.infer<typeof createProductSchema>;

// api/src/modules/products/products.controller.ts
@Post()
create(@Body(new ZodValidationPipe(createProductSchema)) body: CreateProductDto) {
  return this.productsService.create(body);
}
```

Para lançar um erro de negócio com código próprio:

```ts
throw new BadRequestException({ code: 'COUPON_EXPIRED', message: 'Cupom vencido' });
```

### 4.2 Front (`e-commerce-AgroAgrega/`)

```text
src/app/
├── core/              # singletons: services, models, guards, interceptors
│   ├── services/      # um service por domínio, chamando a API
│   ├── models/        # interfaces TypeScript (mover para cá a pasta app/models)
│   ├── guards/        # authGuard, adminGuard
│   └── interceptors/  # auth (envia o token) e error (trata 401 e rede) - T06 e T14
├── shared/            # componentes, pipes e utils reutilizáveis
│   └── pipes/         # ex.: currencyCents (centavos para "R$ 150,90")
└── features/          # uma pasta por tela ou fluxo (home, products, cart, checkout...)
```

- Componentes de `features/` nunca chamam `HttpClient` direto: sempre por um service de `core/services/`.
- A URL da API vem de `environment.apiUrl`, nunca escrita no código.
- A pasta `app/mocks/` e os dados de `core/data/` saem conforme cada tela passa a usar a API.

---

## 5. Frentes do time

| Frente | Responsável | Tasks |
| :--- | :--- | :--- |
| Banco, camada comum, CI, deploy, IA do Tourino, proteção da API | Pedro Duarte | T02, T03, T05, T07, T08, T16, T29, T32, T33 |
| Autenticação e segurança do login | Igor | T09, T10, T14, T34 |
| Produtos e pagamento | Gustavo Mendonça | T12, T13, T15, T25 |
| Pedidos, checkout e controle de acesso | Lorran | T11, T23, T26, T27, T35 |
| Carrinho e cupons | Gustavo Leite | T17, T18, T24a, T31 |
| Conta, avaliações e perguntas | Yuri | T19, T20, T21, T22, T24b |
| Setup, Swagger, índices e testes | Nathan | T01, T04, T06, T28, T30 |

Revisão de PRs e dúvidas do dia a dia: **Igor** e **Gustavo Mendonça**. As tasks estão nas issues do repositório.

---

## 6. Como pedir código à IA

Diga a task, o módulo e a camada:

- *"Task T12, módulo `products`, camada **schema**: crie `product.schema.ts` seguindo o AI_PROJECT_CONTEXT.md e o docs/DATABASE_AND_RULES.md."*
- *"Task T17, módulo `cart`, camada **service**: implemente `CartService.merge()` com testes."*
- *"Task T15, front: troque o `ProductService` para ler de `GET /api/v1/products`."*

Documentos de apoio:

- [`CONTRIBUTING.md`](CONTRIBUTING.md): branches, commits e PRs
- [`docs/API_CONTRACTS_AND_SECURITY.md`](docs/API_CONTRACTS_AND_SECURITY.md): rotas, formato de resposta, permissões e segurança
- [`docs/DATABASE_AND_RULES.md`](docs/DATABASE_AND_RULES.md): coleções, campos e índices
- [`api/AGENTS.md`](api/AGENTS.md): particularidades do NestJS 12
