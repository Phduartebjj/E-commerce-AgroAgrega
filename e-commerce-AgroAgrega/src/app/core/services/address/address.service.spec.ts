import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { environment } from '../../../../environments/environment';
import { AddressService } from './address.service';

// Verifica o salvamento, a leitura e o tratamento de endereços do usuário.
describe('AddressService', () => {
  let service: AddressService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AddressService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('deve carregar e salvar endereços pela API', async () => {
    const url = `${environment.apiUrl}/users/me/addresses`;
    const addresses = [{
      id: 'address-1',
      fullName: 'Cliente',
      cep: '12345-678',
      address: 'Rua A',
      number: '10',
      neighborhood: 'Centro',
      city: 'São Paulo',
      state: 'SP',
    }];

    const loaded = firstValueFrom(service.getAddresses());
    http.expectOne({ method: 'GET', url }).flush({ success: true, data: addresses });
    expect(await loaded).toEqual(addresses);

    const { id, ...address } = addresses[0];
    const created = firstValueFrom(service.createAddress(address));
    const post = http.expectOne({ method: 'POST', url });
    expect(post.request.body).toEqual(address);
    post.flush({ success: true, data: { id, ...address } });
    expect(await created).toEqual(addresses[0]);
  });
});
