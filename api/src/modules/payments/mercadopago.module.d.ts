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
        notification_url: string;
      };
    }): Promise<{
      id: string;
      status: string;
      init_point: string;
      transaction_amount: number;
    }>;
  }
}
