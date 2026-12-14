import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { AddressModel } from '@models/address.model';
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

  it('deve carregar e salvar endereços pela API', () => {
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

    let loaded: AddressModel[] | undefined;
    service.getAddresses().subscribe((result) => (loaded = result));
    const getRequest = http.expectOne((request) => request.url.endsWith('/users/me/addresses'));
    expect(getRequest.request.method).toBe('GET');
    getRequest.flush({ success: true, data: addresses });
    expect(loaded).toEqual(addresses);

    let created: AddressModel | undefined;
    service.createAddress(addresses[0]).subscribe((result) => (created = result));
    const postRequest = http.expectOne((request) => request.url.endsWith('/users/me/addresses'));
    expect(postRequest.request.method).toBe('POST');
    postRequest.flush({ success: true, data: addresses[0] });
    expect(created).toEqual(addresses[0]);
  });
});
