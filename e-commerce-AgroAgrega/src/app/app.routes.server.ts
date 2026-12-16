import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  ...['admin', 'checkout', 'account', 'orders', 'orders/:id', 'products/:id'].map(
    (path): ServerRoute => ({ path, renderMode: RenderMode.Client }),
  ),
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
