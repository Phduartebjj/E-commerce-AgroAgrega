# Contratos da API e segurança

**Base:** `/api/v1` · **Swagger:** `/api/v1/docs` (T04) · **Health check:** `GET /api/v1/health`

Este documento é o contrato entre front e API. Mudou uma rota, um campo ou uma regra de acesso? Atualize aqui no mesmo PR.

---

## 1. Formato de resposta

Todas as rotas respondem no mesmo envelope. O controller devolve só o dado: o `ResponseInterceptor` e o `HttpExceptionFilter` (em `api/src/common/`) montam o resto.

### Sucesso (`200`, `201`)

```json
{
  "success": true,
  "data": { "id": "665f...", "title": "Sensor de umidade", "priceCents": 15090 }
}
```

Listas paginadas:

```json
{
  "success": true,
  "data": { "items": [], "total": 52, "page": 1, "limit": 12 }
}
```

### Erro

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados inválidos",
    "details": [{ "field": "priceCents", "message": "Too small: expected number to be >0" }]
  }
}
```

| Status | `code` padrão | Quando |
| :--- | :--- | :--- |
| 400 | `VALIDATION_ERROR` | o Zod recusou o body, a query ou o param |
| 400 | `BAD_REQUEST` ou código próprio | regra de negócio (ex.: `COUPON_EXPIRED`, `OUT_OF_STOCK`) |
| 401 | `UNAUTHORIZED` | sem token, token inválido ou expirado |
| 403 | `FORBIDDEN` | logado, mas sem o perfil necessário (ex.: rota de admin) |
| 404 | `NOT_FOUND` | não existe **ou pertence a outra pessoa** |
| 409 | `CONFLICT` | duplicado (ex.: e-mail já cadastrado) |
| 429 | `TOO_MANY_REQUESTS` | passou do limite de requisições |
| 500 | `INTERNAL_SERVER_ERROR` | erro inesperado; o detalhe vai só para o log |

O front decide o que mostrar pelo `code`, nunca comparando o texto de `message`.

---

## 2. Perfis e permissões

| Rota | Visitante | `USER` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| Catálogo, detalhe, avaliações e perguntas (leitura) | ✅ | ✅ | ✅ |
| `POST /assistant/chat` (Tourino) | ✅ | ✅ | ✅ |
| Cadastro, login, Google, recuperação de senha | ✅ | ✅ | ✅ |
| `/auth/me`, `/users/me/*` (conta, endereços, favoritos) | ❌ | ✅ só o seu | ✅ só o seu |
| Carrinho na API | ❌ | ✅ só o seu | ✅ só o seu |
| Validar cupom | ❌ | ✅ | ✅ |
| Criar pedido, listar e cancelar os seus | ❌ | ✅ só os seus | ✅ só os seus |
| Avaliar e perguntar | ❌ | ✅ | ✅ |
| CRUD de produtos e cupons | ❌ | ❌ 403 | ✅ |
| Listar todos os pedidos e mudar status | ❌ | ❌ 403 | ✅ |
| Webhook do Mercado Pago | só com assinatura válida | | |

"Só o seu" = a API filtra pelo `userId` do token. Pedir o pedido de outra pessoa devolve **404** (não 403), para não confirmar que ele existe.

---

## 3. Rotas por módulo

Prefixo `/api/v1` omitido. 🔒 = exige login · 👑 = exige `ADMIN`.

### Auth (T09, T11, T34) - Igor, Lorran

| Método | Rota | Body / retorno |
| :--- | :--- | :--- |
| POST | `/auth/register` | `{ name, email, password }` → `{ accessToken, refreshToken, user }` |
| POST | `/auth/login` | `{ email, password }` → `{ accessToken, refreshToken, user }` |
| POST | `/auth/google` | `{ idToken }` → igual ao login |
| POST | `/auth/refresh` | `{ refreshToken }` → novos tokens |
| POST | `/auth/logout` 🔒 | invalida o refresh token |
| POST | `/auth/forgot-password` | `{ email }` → sempre 200 (não revela se o e-mail existe) |
| POST | `/auth/reset-password` | `{ token, password }` |
| GET | `/auth/me` 🔒 | usuário logado, sem `passwordHash` |

### Products (T12, T13) - Gustavo Mendonça

| Método | Rota | Observação |
| :--- | :--- | :--- |
| GET | `/products` | query: `search`, `category`, `brand`, `minPriceCents`, `maxPriceCents`, `sort` (`relevant`, `price-asc`, `price-desc`), `page`, `limit` |
| GET | `/products/:id` | detalhe |
| POST | `/products` 👑 | criar |
| PATCH | `/products/:id` 👑 | editar |
| DELETE | `/products/:id` 👑 | excluir (some também dos favoritos) |

### Reviews e questions (T22) - Yuri

| Método | Rota | Observação |
| :--- | :--- | :--- |
| GET | `/products/:id/reviews` | lista paginada (`page`, `limit`; padrão 1 e 10, máximo 100), inclui distribuição por estrelas |
| POST | `/products/:id/reviews` 🔒 | `{ stars (1-5), text (10-1000 caracteres) }`; uma avaliação por usuário; retorna avaliação e resumo atualizado de nota e quantidade |
| GET | `/products/:id/questions` | lista paginada (`page`, `limit`; padrão 1 e 10, máximo 100) |
| POST | `/products/:id/questions` 🔒 | `{ text (1-500 caracteres) }` |

### Users/me (T19, T20, T21) - Yuri

| Método | Rota | Observação |
| :--- | :--- | :--- |
| PATCH | `/users/me` 🔒 | `{ name?, avatar? (até 200 KB), preferences? }` |
| GET | `/users/me/addresses` 🔒 | lista os endereços da conta autenticada |
| POST | `/users/me/addresses` 🔒 | cria endereço; limite de 5 por conta |
| PATCH | `/users/me/addresses/:addressId` 🔒 | atualiza parcialmente um endereço da conta autenticada |
| DELETE | `/users/me/addresses/:addressId` 🔒 | remove um endereço da conta autenticada |
| GET | `/users/me/favorites` 🔒 | |
| POST / DELETE | `/users/me/favorites/:productId` 🔒 | |

O CEP enviado ao criar ou atualizar endereço aceita 8 dígitos, com ou sem hífen, e é armazenado sem hífen.

### Cart (T17) - Gustavo Leite

| Método | Rota | Observação |
| :--- | :--- | :--- |
| GET | `/cart` 🔒 | carrinho com preços atuais |
| PUT | `/cart` 🔒 | `{ items: [{ productId, quantity }] }`, substitui o carrinho |
| POST | `/cart/merge` 🔒 | junta o carrinho de visitante ao logar |

As três rotas retornam `data.items` com `{ productId, quantity, product }` e
`data.subtotalCents`. O produto segue o formato do catálogo. A API consulta os
preços atuais e omite produtos inativos ou excluídos na leitura.

PUT e POST recebem o mesmo corpo. Cada produto deve aparecer uma única vez,
com ObjectId válido e quantidade inteira de 1 a 99. Produtos inexistentes ou
inativos na entrada geram 404 antes da gravação. PUT com `{ "items": [] }`
esvazia o carrinho. O POST soma quantidades até 99 por produto e mantém os
demais itens da conta. O cliente envia os itens do visitante ao iniciar a
sessão e remove a cópia local após a confirmação. Cada POST soma novamente.

Para testar a persistência, execute `npm run build` na pasta `api`, defina
`CART_TEST_MONGODB_URI` com a URI de um MongoDB local de teste e execute
`node --test test/cart.integration.mjs`. O teste cria e remove um banco
temporário com nome aleatório.

### Coupons (T18) - Gustavo Leite

| Método | Rota | Observação |
| :--- | :--- | :--- |
| POST | `/coupons/validate` 🔒 | `{ code, subtotalCents }` → `{ code, discountCents }` |
| POST | `/coupons` 👑 | criar cupom |
| POST | `/users/me/agro-plus` 🔒 | ativar Agro+ (libera cupons de membro) |

### Orders (T23, T26) - Lorran

| Método | Rota | Observação |
| :--- | :--- | :--- |
| POST | `/orders` 🔒 | `{ items: [{ productId, quantity }], addressId, couponCode?, paymentMethod }`; **a API recalcula preço, frete, desconto e total** |
| GET | `/orders` 🔒 | meus pedidos |
| GET | `/orders/:id` 🔒 | só se for meu (senão 404) |
| POST | `/orders/:id/cancel` 🔒 | só se ainda estiver `PENDING` |
| GET | `/admin/orders` 👑 | todos os pedidos, com filtro por status |
| PATCH | `/admin/orders/:id/status` 👑 | `{ status }` |
| GET | `/shipping/quote` | `?cep=&productIds=` → opções de frete |

### Payments (T25) - Gustavo Mendonça

| Método | Rota | Observação |
| :--- | :--- | :--- |
| POST | `/payments/:orderId` 🔒 | sem body; cria uma preference a partir do pedido autenticado → `{ preferenceId, init_point }` |

Pedidos alheios retornam 404; somente `PENDING` sem preference é elegível. `paymentMethod` usa `MERCADO_PAGO` até o comprador escolher o meio na página do provedor; isso não confirma pagamento. `preferenceId` não é pagamento aprovado; `external_reference` é o ID do pedido. `init_point` inicia o Checkout Pro; `back_urls` apontam a `/orders` e retornos do browser não alteram status. `notification_url` permanece ausente até a T35 expor a API. Para habilitar o front, configure `paymentApiUrl` com `/api/v1/payments` e `MP_ACCESS_TOKEN` no servidor; vazio mantém a demonstração.

T26 e T35 deverão chamar `OrdersService.updateStatus(orderId, nextStatus)`: `PENDING → CONFIRMED/CANCELLED`, `CONFIRMED → SHIPPED/CANCELLED`, `SHIPPED → DELIVERED`; `DELIVERED` e `CANCELLED` são finais. Webhooks repetidos no mesmo estado são idempotentes; cancelamento repõe estoque uma única vez na mesma transação. Pagamentos não replica essa regra.

### Assistant (T32) - Duarte

| Método | Rota | Observação |
| :--- | :--- | :--- |
| POST | `/assistant/chat` | `{ message, history? }` → `{ reply, productIds }`; chave da IA só no servidor; se a IA falhar, o front usa as regras atuais |

---

## 4. Segurança

| Medida | Onde | Task |
| :--- | :--- | :--- |
| Variáveis de ambiente validadas com Zod na subida | `api/src/config/env.ts` | T02 ✅ |
| Toda entrada validada com Zod (`ZodValidationPipe`) | `api/src/common/pipes/` | T03 ✅ |
| Erro inesperado sem detalhe interno na resposta | `HttpExceptionFilter` | T03 ✅ |
| Senha com bcrypt; `passwordHash` com `select: false` | módulo `auth` / schema `users` | T07, T09 |
| JWT de acesso curto (15 min) + refresh token com rotação | módulo `auth` | T09, T34 |
| `JwtAuthGuard` e `RolesGuard` | `api/src/common/guards/` | T10 |
| Senha forte no cadastro (mín. 8, letra e número) | DTO de registro | T34 |
| Limite de login: **5 tentativas por minuto por IP** | `@nestjs/throttler` | T34 |
| Rate limit global e headers de segurança (`helmet`) | `main.ts` | T33 |
| CORS só para o `FRONTEND_URL` | `main.ts` | T33 |
| Dono do recurso: filtro por `userId` do token; outra pessoa = 404 | services de orders, cart, users | T35 |
| CPF e e-mail nunca em resposta pública | serialização | T35 |
| Webhook do Mercado Pago com assinatura verificada | módulo `payments` | T35 (futuro; ainda não implementado) |
| Preço, frete e total sempre recalculados no servidor | `OrdersService` | T23 |
