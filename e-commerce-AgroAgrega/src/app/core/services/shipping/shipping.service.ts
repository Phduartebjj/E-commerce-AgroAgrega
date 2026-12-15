import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError, timeout } from 'rxjs';

import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';
import type { ProductModel } from '../../../models/product';
import type { ShippingQuote } from '../../../models/shipping';

import { forkJoin } from 'rxjs';
import type { CartItemModel } from '../../../models/cartItem';
import type { ShippingOption, ShippingOptionId } from '../../../models/shipping';

interface ShippingQuoteApiOption {
  id: string;
  carrier: string;
  service: string;
  priceCents: number;
  deliveryDays: {
    min: number;
    max: number;
  };
}

interface ShippingQuoteApiData {
  productId: string;
  quantity: number;
  destinationPostalCode: string;
  destinationLabel: string;
  originPostalCode: string;
  simulated: true;
  packageEstimated: boolean;
  options: ShippingQuoteApiOption[];
}

function isShippingOptionId(value: string): value is ShippingOptionId {
  return value === 'economic' || value === 'express';
}

@Injectable({ providedIn: 'root' })
export class ShippingService {
  quoteCart(items: CartItemModel[], postalCode: string): Observable<ShippingOption[]> {
    if (!items.length) {
      return throwError(() => new Error('O carrinho não possui produtos para calcular o frete.'));
    }

    return forkJoin(items.map((item) => this.quote(item.product, item.quantity, postalCode))).pipe(
      map((quotes) => {
        const optionIds = ['economic', 'express'] as const;

        return optionIds.map((optionId) => {
          const selectedOptions = quotes.map((quote) =>
            quote.options.find((option) => option.id === optionId),
          );

          if (selectedOptions.some((option) => !option)) {
            throw new Error(`A API não retornou a modalidade de frete ${optionId}.`);
          }

          const validOptions = selectedOptions as ShippingOption[];

          return {
            id: optionId,
            carrier: validOptions[0].carrier,
            service: validOptions[0].service,
            price: validOptions.reduce((total, option) => total + option.price, 0),
            deliveryDays: {
              min: Math.max(...validOptions.map((option) => option.deliveryDays.min)),
              max: Math.max(...validOptions.map((option) => option.deliveryDays.max)),
            },
          };
        });
      }),
    );
  }
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl.replace(/\/+$/, '')}/orders/shipping-quote`;

  quote(product: ProductModel, quantity: number, postalCode: string): Observable<ShippingQuote> {
    const cep = postalCode.replace(/\D/g, '');

    if (!/^\d{8}$/.test(cep) || /^0{8}$/.test(cep)) {
      return throwError(() => new Error('Informe um CEP válido com 8 dígitos.'));
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return throwError(() => new Error('Simule o frete de 1 a 100 unidades por consulta.'));
    }

    if (!/^[0-9a-fA-F]{24}$/.test(product.id)) {
      return throwError(
        () =>
          new Error(
            'O produto não possui um identificador válido da API. Atualize o catálogo e tente novamente.',
          ),
      );
    }

    return this.http
      .post<ApiSuccessResponse<ShippingQuoteApiData>>(this.apiUrl, {
        productId: product.id,
        quantity,
        destinationCep: cep,
      })
      .pipe(
        timeout(12000),
        map((response) => {
          if (
            response?.success !== true ||
            !response.data ||
            !Array.isArray(response.data.options)
          ) {
            throw new Error('A API retornou uma cotação de frete inválida.');
          }

          const { options, ...quote } = response.data;

          return {
            ...quote,
            options: options.map((option): ShippingOption => {
              if (!isShippingOptionId(option.id)) {
                throw new Error(
                  `A API retornou uma modalidade de frete desconhecida: ${option.id}.`,
                );
              }

              return {
                id: option.id,
                carrier: option.carrier,
                service: option.service,
                price: option.priceCents / 100,
                deliveryDays: option.deliveryDays,
              };
            }),
          };
        }),
        catchError((error: unknown) => throwError(() => new Error(this.getErrorMessage(error)))),
      );
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 404) {
        return 'Produto não encontrado ou indisponível para entrega.';
      }

      if (error.status === 400) {
        return (
          error.error?.error?.message ??
          'Não foi possível calcular o frete. Confira os dados informados.'
        );
      }

      if (error.status === 429) {
        return 'Muitas consultas de frete. Aguarde um pouco e tente novamente.';
      }

      return 'Não foi possível consultar o frete. Verifique sua conexão e tente novamente.';
    }

    if (error instanceof Error && error.name === 'TimeoutError') {
      return 'A consulta do frete demorou para responder. Tente novamente.';
    }

    return error instanceof Error ? error.message : 'Não foi possível calcular o frete.';
  }
}
