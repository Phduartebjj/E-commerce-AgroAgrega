declare module 'mercadopago' {
  export class MercadoPagoConfig {
    constructor(config: { accessToken: string });
  }
  export class Preference {
    constructor(client: MercadoPagoConfig);
    create(options: {
      body: {
        items: Array<{
          id: string;
          title: string;
          quantity: number;
          unit_price: number;
          currency_id: string;
        }>;
        external_reference: string;
        back_urls: {
          success: string;
          failure: string;
          pending: string;
        };
      };
      requestOptions: { idempotencyKey: string };
    }): Promise<{
      id?: string;
      init_point?: string;
    }>;
  }
}
