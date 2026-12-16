import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

test('checkout with demo Pix appears in My orders', async ({ page }) => {
  const email = 'checkout-' + randomUUID() + '@example.com';
  const password = 'Aa1!' + randomUUID();
  const name = 'Cliente Teste';
  const field = (key: string) => page.locator('[formControlName="' + key + '"]');
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  async function submit(path: string, action: () => Promise<void>, method = 'POST') {
    const [response] = await Promise.all([
      page.waitForResponse(
        (res) => res.request().method() === method && res.url().endsWith('/api/v1/' + path),
      ),
      action(),
    ]);
    expect(response.ok(), method + ' ' + path + ' returned ' + response.status()).toBe(true);
    return (await response.json()).data;
  }

  await page.goto('/register');
  await field('name').fill(name);
  await field('email').fill(email);
  await field('password').fill(password);
  await field('passwordConfirmation').fill(password);
  await page.getByText('Concordo com os').click();
  await submit('auth/register', () => button('Criar minha conta').click());

  // Registration starts a session. Sign out to exercise password login.
  await button('Abrir menu da minha conta').click();
  await submit('auth/logout', () => page.getByRole('menuitem', { name: 'Sair da conta' }).click());
  await page.goto('/login?returnUrl=%2Fproducts');
  await field('email').fill(email);
  await field('password').fill(password);
  const session = await submit('auth/login', () => button('Entrar na minha conta').click());
  expect(session.user.email).toBe(email);

  await expect(page).toHaveURL('/products');
  const product = page.locator('#catalog-product-grid').getByRole('heading', { level: 2 }).first();
  const title = await product.innerText();
  await product.click();
  const cart = await submit('cart', () => button('Adicionar ao carrinho').click(), 'PUT');
  expect(cart.items).toMatchObject([{ quantity: 1, product: { title } }]);
  await page.getByRole('link', { name: 'Carrinho de Compras' }).click();
  await expect(page.getByRole('region', { name: 'Produtos no carrinho' })).toContainText(title);
  await page.getByRole('link', { name: 'Continuar (1)' }).click();

  await expect(page).toHaveURL('/checkout');
  await submit('orders/shipping-quote', () => field('cep').fill('01310100'));
  await field('fullName').fill(name);
  await field('cellPhone').fill('11999990000');
  await field('address').fill('Avenida Paulista');
  await field('number').fill('1000');
  await field('neighborhood').fill('Bela Vista');
  await field('city').fill('São Paulo');
  await field('state').selectOption('SP');
  await page.getByText('Pix', { exact: true }).click();
  await expect(page.getByLabel('Código Pix copia e cola')).toHaveValue(/PIX-DEMONSTRACAO/);

  const order = await submit('orders', () => button('Finalizar Compra').click());
  expect(order).toMatchObject({
    _id: expect.stringMatching(/^[0-9a-f]{24}$/),
    items: [{ productId: cart.items[0].productId, title, quantity: 1 }],
    paymentMethod: 'PIX',
    status: 'PENDING',
  });

  await expect(page).toHaveURL('/orders');
  const row = page.getByRole('row').filter({ hasText: order._id });
  await expect(row).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Meus pedidos' })).toBeVisible();
  await expect(row).toContainText('Pix');
  await expect(row).toContainText('Aguardando pagamento');
});
