import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import type { ApiSuccessResponse } from '@core/models/api-response.model';
import { environment } from '../../../../environments/environment';
import { AddressModel } from '@models/address.model';

  @Injectable({
    providedIn: 'root',
  })
  export class AddressService {
    private readonly http = inject(HttpClient);
    private readonly url = `${environment.apiUrl}/users/me/addresses`;

    getAddresses(): Observable<AddressModel[]> {
      return this.http
        .get<ApiSuccessResponse<AddressModel[]>>(this.url)
        .pipe(map(({ data }) => data));
    }

    createAddress(address: Omit<AddressModel, 'id'>): Observable<AddressModel> {
      return this.http
        .post<ApiSuccessResponse<AddressModel>>(this.url, address)
        .pipe(map(({ data }) => data));
    }

    updateAddress(id: string, address: Omit<AddressModel, 'id'>): Observable<AddressModel> {
      return this.http
        .patch<ApiSuccessResponse<AddressModel>>(`${this.url}/${id}`, address)
        .pipe(map(({ data }) => data));
    }
  }
