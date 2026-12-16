import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { GoogleGenAI } from '@google/genai';
import { Model } from 'mongoose';
import type { Env } from '../../config/env.js';
import { Product } from '../products/schemas/product.schema.js';

const SYSTEM_PROMPT = [
  'Você é o Tourino, assistente da loja AgroAgrega (produtos para o agro).',
  'Responda em português do Brasil, em no máximo 4 frases, de forma simples.',
  'Fale só de agro e da loja. Para outros assuntos, diga educadamente que não pode ajudar.',
  'Ao citar produtos, use SOMENTE os da lista "Produtos da loja". Nunca invente produto, preço ou estoque.',
  'Se a lista estiver vazia, sugira o usuário buscar no catálogo.',
].join('\n');

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);
  private client?: GoogleGenAI;

  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async chat(message: string) {
    const apiKey = this.configService.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new ServiceUnavailableException({
        code: 'ASSISTANT_UNAVAILABLE',
        message: 'O assistente com IA está indisponível no momento.',
      });
    }
    this.client ??= new GoogleGenAI({ apiKey });

    // Contexto: produtos reais do banco, para a IA não inventar.
    const products = await this.productModel
      .find(
        { active: true, $text: { $search: message } },
        { score: { $meta: 'textScore' } },
      )
      .sort({ score: { $meta: 'textScore' } })
      .limit(5)
      .select('title category priceCents')
      .lean()
      .exec();

    const catalog = products.length
      ? products
          .map(
            (p) =>
              `- ${p.title} (${p.category}) R$ ${(p.priceCents / 100).toFixed(2).replace('.', ',')}`,
          )
          .join('\n')
      : '(nenhum produto encontrado)';

    try {
      const response = await this.client.models.generateContent({
        model: this.configService.get('GEMINI_MODEL', { infer: true }),
        contents: `Produtos da loja:\n${catalog}\n\nPergunta do cliente: ${message}`,
        config: { systemInstruction: SYSTEM_PROMPT, maxOutputTokens: 400 },
      });
      const reply = response.text?.trim();
      if (!reply) throw new Error('Empty response from Gemini');
      return {
        reply,
        productIds: products.map((p) => p._id.toString()),
      };
    } catch (error) {
      this.logger.error(`Gemini request failed: ${String(error)}`);
      throw new ServiceUnavailableException({
        code: 'ASSISTANT_UNAVAILABLE',
        message: 'O assistente com IA está indisponível no momento.',
      });
    }
  }
}