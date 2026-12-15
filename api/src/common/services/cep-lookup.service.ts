import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

interface ViaCepResponse {
  erro?: boolean;
  localidade?: string;
  uf?: string;
}

interface BrasilApiResponse {
  city?: string;
  state?: string;
}

export interface CepLocation {
  cep: string;
  city: string;
  state: string;
}

@Injectable()
export class CepLookupService {
  async findByCep(input: string): Promise<CepLocation> {
    const cep = input.replace(/\D/g, '');

    if (!/^\d{8}$/.test(cep)) {
      throw new BadRequestException('CEP inválido.');
    }

    let notFoundCount = 0;

    try {
      const location = await this.lookupViaCep(cep);

      if (location) return location;
      notFoundCount++;
    } catch {
      // Tenta o provedor alternativo.
    }

    try {
      const location = await this.lookupBrasilApi(cep);

      if (location) return location;
      notFoundCount++;
    } catch {
      // Os dois provedores falharam.
    }

    if (notFoundCount === 2) {
      throw new BadRequestException('CEP de destino não encontrado.');
    }

    throw new ServiceUnavailableException(
      'Não foi possível consultar o CEP. Tente novamente.',
    );
  }

  private async lookupViaCep(cep: string): Promise<CepLocation | null> {
    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.timeout(4000),
    });

    if (response.status === 400 || response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error('Falha na consulta ViaCEP.');
    }

    const data = (await response.json()) as ViaCepResponse;

    if (data.erro) return null;

    return this.normalizeLocation(cep, data.localidade, data.uf);
  }

  private async lookupBrasilApi(cep: string): Promise<CepLocation | null> {
    const response = await fetch(`https://brasilapi.com.br/api/cep/v1/${cep}`, {
      signal: AbortSignal.timeout(4000),
    });

    if (response.status === 404 || response.status === 400) {
      return null;
    }

    if (!response.ok) {
      throw new Error('Falha na consulta BrasilAPI.');
    }

    const data = (await response.json()) as BrasilApiResponse;

    return this.normalizeLocation(cep, data.city, data.state);
  }

  private normalizeLocation(
    cep: string,
    city?: string,
    state?: string,
  ): CepLocation {
    if (!city?.trim() || !state?.trim() || !/^[A-Z]{2}$/i.test(state.trim())) {
      throw new Error('Resposta de CEP inválida.');
    }

    return {
      cep,
      city: city.trim(),
      state: state.trim().toUpperCase(),
    };
  }
}
