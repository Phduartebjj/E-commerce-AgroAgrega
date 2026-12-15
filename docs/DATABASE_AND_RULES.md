# Banco de dados e regras de modelagem

**Banco:** MongoDB Atlas (cluster `cluster0`, banco `agroagrega`) via `@nestjs/mongoose`
**Responsável:** Pedro Duarte (T02, T07, T08, T16) · Índices revisados por Nathan (T28)

> Este documento é o plano. A fonte da verdade são os arquivos `schemas/*.schema.ts` de cada módulo. Mudou um schema? Atualize aqui no mesmo PR.

---

## 1. Visão geral (7 coleções)

```text
                ┌──────────────┐
                │    users     │  endereços e favoritos embutidos
                └──────┬───────┘
         ┌─────────────┼───────────────┬──────────────┐
         ▼ 1:1         ▼ 1:N           ▼ 1:N          ▼ 1:N
   ┌──────────┐  ┌──────────┐    ┌──────────┐   ┌───────────┐
   │  carts   │  │  orders  │    │ reviews  │   │ questions │
   └────┬─────┘  └────┬─────┘    └────┬─────┘   └─────┬─────┘
        │ ref         │ cópia          │ ref           │ ref
        ▼             ▼                ▼               ▼
   ┌─────────────────────────────────────────────────────────┐
   │                        products                         │
   └─────────────────────────────────────────────────────────┘

   ┌──────────┐
   │ coupons  │  usado pelo pedido pelo código (copiado no pedido)
   └──────────┘
```

---

## 2. Regras gerais

1. Todo schema usa `{ timestamps: true }` (cria `createdAt` e `updatedAt`).
2. **Dinheiro em centavos inteiros**, campos terminando em `Cents`.
3. Nomes de campo em inglês e `camelCase`. Valores de status em inglês e `UPPER_CASE`; o front traduz para exibir.
4. **Embutir** quando o dado só existe junto do pai e é pequeno (endereços, favoritos, itens do carrinho).
5. **Referenciar** (`ObjectId` + `ref`) quando o dado tem vida própria (produto, usuário).
6. **Copiar** quando o histórico não pode mudar: o pedido guarda nome, imagem e preço de cada item e o endereço da entrega. Se o produto mudar de preço amanhã, o pedido de ontem continua igual.
7. Todo campo usado em filtro ou ordenação frequente tem índice (lista na seção 4).

---

## 3. Coleções

### 3.1 `users` (T07)

```ts
{
  name: string,
  email: string,              // único, minúsculo
  passwordHash?: string,       // bcrypt, select: false; ausente em conta só Google
  googleId?: string, // único, sparse
  role: 'USER' | 'ADMIN' | 'SELLER',   // padrão USER
  avatarPhoto?: string,            // data URL, até 200*1024 caracteres, select: false
  avatarPreset: 'farmer' | 'waving' | 'smiling' | 'thumbs-up' | 'pointing' | 'celebrating' | 'thinking' | 'winking' | 'sunglasses' | 'joyful' | 'welcoming' | 'confident' // padrão Farmer
  preferences?: notificationPreferences: { ordersNotification: boolean, promotionsNotification: boolean },  // padrão true
  addresses: [{               // embutido, até 5
    cep, address, number, complement?,fullName,
    neighborhood, city, state, referencePoint?
  }],// cep sem hífen, state com 2 caracteres UPPERCASE, cada endereço tem _id
  favorites: ObjectId[],      // ref products
  agroPlus: { active: boolean, activatedAt?: Date },
  refreshTokenHash?: string,  // select: false (T34)
  passwordReset?: { tokenHash, expiresAt },   // select: false (T11)
}
```

### 3.2 `products` (T07)

```ts
{
  title: string,
  description: string,
  priceCents: number,
  originalPriceCents?: number,        // preço "de" riscado
  category: 'Agricultura de Precisão' | 'Irrigação' | 'Pecuária' | 'Ferramentas' | 'Insumos',
  brand?: 'Biomatrix' | 'AgroSense' | 'MultiGrão' | 'SafraMax',
  images: string[],
  stock: number,
  rating: number,                     // média, recalculada a cada review (T22)
  reviewCount: number,
  weeklySales?: number,
  flashOffer?: { discountPercent: number, endsAt: Date },
  sellerId: ObjectId,                 // ref users (seed "AgroAgrega")
  originCep: string,                  // usado no cálculo de frete (T23)
  active: boolean,
}
```

Categoria e marca mantêm os valores que o front já usa hoje, para não precisar de tradução.

### 3.3 `coupons` (T07)

```ts
{
  code: string,               // único, maiúsculo
  discountPercent: number,
  validFrom?: Date,
  validUntil?: Date,
  membersOnly: boolean,       // cupom do Agro+
  active: boolean,
}
```

### 3.4 `carts` (T16)

```ts
{
  userId: ObjectId,           // ref users, único (um carrinho por usuário)
  items: [{ productId: ObjectId, quantity: number }],
}
```

O carrinho guarda só produto e quantidade. O preço é sempre lido do produto na hora.

### 3.5 `orders` (T16)

```ts
{
  userId: ObjectId,
  items: [{
    productId: ObjectId,
    sellerId: ObjectId,
    title: string, image: string,     // cópias
    unitPriceCents: number,           // cópia do preço no momento da compra
    quantity: number,
    subtotalCents: number,
  }],
  subtotalCents: number,
  discountCents: number,
  shippingCents: number,
  totalCents: number,
  couponCode?: string,
  shippingAddress: { ...cópia do endereço },
  paymentMethod: 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'MERCADO_PAGO', // Checkout Pro; o comprador escolhe o meio no Mercado Pago
  status: 'PENDING' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED',
  mercadoPagoPreferenceId?: string,  // ID da preference do Checkout Pro, não de pagamento aprovado
  mercadoPagoPreferenceRequestId?: string, // chave de idempotência para recuperação segura
}
```

### 3.6 `reviews` e 3.7 `questions` (T16)

```ts
// reviews
{ productId: ObjectId, userId: ObjectId, authorName: string, stars: 1-5, text: string }

// questions
{ productId: ObjectId, userId: ObjectId, authorName: string, text: string,
  answer?: { text: string, answeredAt: Date } }
```

Um usuário faz no máximo **uma avaliação por produto**.

---

## 4. Índices

| Coleção | Índice | Para quê |
| :--- | :--- | :--- |
| users | `{ email: 1 }` único | login e cadastro sem duplicar |
| users | `{ googleId: 1 }` único, sparse | login Google |
| products | `{ title: 'text', description: 'text' }` | busca |
| products | `{ active: 1, category: 1, priceCents: 1 }` | catálogo ativo: filtro por categoria + ordenação por preço |
| products | `{ active: 1, brand: 1 }` | catálogo ativo filtrado por marca |
| products | `{ sellerId: 1 }` | marketplace futuro |
| coupons | `{ code: 1 }` único | validar cupom |
| carts | `{ userId: 1 }` único | um carrinho por usuário |
| orders | `{ userId: 1, createdAt: -1 }` | "meus pedidos", mais recentes primeiro |
| orders | `{ status: 1, createdAt: -1 }` | admin filtrando por status |
| reviews | `{ productId: 1, createdAt: -1 }` | avaliações do produto |
| reviews | `{ productId: 1, userId: 1 }` único | uma avaliação por pessoa |
| questions | `{ productId: 1, createdAt: -1 }` | perguntas do produto |

Na T28, o Nathan confere com `explain()` que as consultas principais usam esses índices (nada de `COLLSCAN`).

### 4.1 Verificação local (T28)

Na pasta `api`, com o `.env` apontando para o banco de desenvolvimento/seed, executar:

```bash
npm run indexes:check
```

O comando usa `explain('executionStats')` nas consultas principais de produtos, pedidos, avaliações, perguntas e login por e-mail. Ele falha se encontrar `COLLSCAN` ou índices duplicados por chave. Não executar contra produção; a URI do Atlas não deve ser compartilhada em PR ou grupo.

---

## 5. Seed (T08)

- `npm run seed` (na pasta `api`) popula o banco com o vendedor "AgroAgrega", 1 admin, os 52 produtos de `e-commerce-AgroAgrega/src/app/core/data` (preços convertidos para centavos) e os cupons atuais.
- Pode rodar de novo sem duplicar (usa `upsert` pela chave natural: `email`, `code`, `title`).
- Nunca rodar o seed no banco de produção sem combinar com o time.
