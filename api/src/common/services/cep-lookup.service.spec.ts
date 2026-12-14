import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CepLookupService } from './cep-lookup.service.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CepLookupService', () => {
  it('consulta primeiro o ViaCEP', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          localidade: 'Rio de Janeiro',
          uf: 'RJ',
        }),
        { status: 200 },
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    const service = new CepLookupService();
    const result = await service.findByCep('20000-000');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      cep: '20000000',
      city: 'Rio de Janeiro',
      state: 'RJ',
    });
  });

  it('utiliza BrasilAPI quando o ViaCEP falha', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Timeout'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            city: 'São Paulo',
            state: 'sp',
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const service = new CepLookupService();
    const result = await service.findByCep('01000-000');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.state).toBe('SP');
    expect(result.city).toBe('São Paulo');
  });

  it('rejeita CEP não encontrado nos dois provedores', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ erro: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    vi.stubGlobal('fetch', fetchMock);

    const service = new CepLookupService();

    await expect(service.findByCep('00000000')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('retorna indisponibilidade quando os dois provedores falham', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('Network error'));

    vi.stubGlobal('fetch', fetchMock);

    const service = new CepLookupService();

    await expect(service.findByCep('20000000')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('rejeita CEP malformado sem consultar os provedores', async () => {
    const fetchMock = vi.fn();

    vi.stubGlobal('fetch', fetchMock);

    const service = new CepLookupService();

    await expect(service.findByCep('123')).rejects.toThrow(BadRequestException);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
