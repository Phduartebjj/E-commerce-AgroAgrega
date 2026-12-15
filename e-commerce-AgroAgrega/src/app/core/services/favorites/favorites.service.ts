import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import type { ApiSuccessResponse } from '@core/models/api-response.model';
import type { FavoriteProduct } from '@models/favorite';
import type { ProductModel } from '@models/product';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Auth } from '../auth/auth.service';

type CatalogFavorite = Pick<ProductModel, 'id' | 'title' | 'category' | 'images'> & {
  priceCents: number;
};
type FavoriteAction = { id: FavoriteProduct['id']; action: 'add' | 'remove' | 'toggle' };
type FavoritesSession = { userId: string; pending: Promise<void> };

@Injectable({
  providedIn: 'root',
})
export class FavoritesService {
  private readonly auth = inject(Auth);
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/users/me/favorites`;
  private session: FavoritesSession | null = null;

  readonly favorites = signal<FavoriteProduct[]>([]);
  readonly count = () => this.favorites().length;

  constructor() {
    effect((onCleanup) => {
      const userId = this.auth.currentUserId();
      this.clear();
      if (!userId) return;

      this.session = { userId, pending: Promise.resolve() };
      onCleanup(() => {
        this.session = null;
      });
      this.reload();
    });
  }

  isFavorite(id: FavoriteProduct['id']): boolean {
    return this.favorites().some((product) => product.id === id);
  }

  add(product: FavoriteProduct): void {
    this.enqueue({ id: product.id, action: 'add' });
  }

  remove(id: FavoriteProduct['id']): void {
    this.enqueue({ id, action: 'remove' });
  }

  toggle(product: FavoriteProduct): void {
    this.enqueue({ id: product.id, action: 'toggle' });
  }

  clear(): void {
    this.favorites.set([]);
  }

  reload(): void {
    this.enqueue(null);
  }

  private enqueue(action: FavoriteAction | null): void {
    const session = this.session;
    if (!session) return;

    session.pending = session.pending
      .then(async () => {
        if (!this.isCurrentSession(session)) return;
        const { data } = await firstValueFrom(this.request(action));
        if (!this.isCurrentSession(session)) return;

        this.favorites.set(
          data.map(({ id, title, category, priceCents, images }) => ({
            id,
            name: title,
            category,
            price: priceCents / 100,
            image: images[0] ?? '',
          })),
        );
      })
      .catch((error: unknown) => {
        if (this.isCurrentSession(session)) {
          console.warn('Não foi possível sincronizar os favoritos.', error);
        }
      });
  }

  private isCurrentSession(session: FavoritesSession): boolean {
    return (
      this.session === session &&
      this.auth.currentUserId() === session.userId &&
      this.auth.isLoggedIn()
    );
  }

  private request(action: FavoriteAction | null) {
    type Response = ApiSuccessResponse<CatalogFavorite[]>;
    if (!action) return this.http.get<Response>(this.url);

    const url = `${this.url}/${encodeURIComponent(action.id)}`;
    const remove =
      action.action === 'remove' || (action.action === 'toggle' && this.isFavorite(action.id));
    return remove ? this.http.delete<Response>(url) : this.http.post<Response>(url, null);
  }
}
