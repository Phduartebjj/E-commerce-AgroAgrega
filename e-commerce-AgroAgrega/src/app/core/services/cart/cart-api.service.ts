import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';
import type { CartItemModel } from '../../../models/cartItem';
import { mapApiProduct, type ProductApiRecord } from '../product/product.service';

type CartResponse = ApiSuccessResponse<{
  items: { product: ProductApiRecord; quantity: number }[];
}>;

function readCart(response: CartResponse): CartItemModel[] {
  return response.data.items.map(({ product, quantity }) => ({
    product: mapApiProduct(product),
    quantity,
  }));
}

@Injectable({ providedIn: 'root' })
export class CartApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/cart`;

  load(guest: CartItemModel[]) {
    return guest.length
      ? this.save(guest, true)
      : this.http.get<CartResponse>(this.url).pipe(map(readCart));
  }

  save(cart: CartItemModel[], merge = false) {
    const ids = cart.length ? forkJoin(cart.map((item) => this.resolveId(item))) : of([]);
    return ids.pipe(
      switchMap((productIds) => {
        const quantities = new Map<string, number>();
        productIds.forEach((id, index) => {
          quantities.set(id, Math.min(99, (quantities.get(id) ?? 0) + cart[index].quantity));
        });
        const items = Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
        return merge
          ? this.http.post<CartResponse>(`${this.url}/merge`, { items })
          : this.http.put<CartResponse>(this.url, { items });
      }),
      map(readCart),
    );
  }

  // The bundled catalog predates MongoDB. Never send its local IDs or prices.
  private resolveId({ product }: CartItemModel) {
    if (/^[a-f\d]{24}$/i.test(product.id)) return of(product.id.toLowerCase());

    return this.http
      .get<ApiSuccessResponse<{ items: ProductApiRecord[] }>>(`${environment.apiUrl}/products`, {
        params: { search: `"${product.title}"`, limit: 100 },
      })
      .pipe(
        map(({ data }) => {
          const matches = data.items.filter(
            (p) => p.title === product.title && p.category === product.category,
          );
          if (matches.length !== 1) throw new Error('Produto local sem correspondência única.');
          return matches[0].id;
        }),
      );
  }
}
