import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(function () {
    return { models: { generateContent } };
  }),
}));

const { AssistantService } = await import('./assistant.service.js');

function setup(apiKey: string | undefined, products: unknown[] = []) {
  const exec = vi.fn().mockResolvedValue(products);
  const query = {
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnThis(),
    exec,
  };
  const productModel = { find: vi.fn().mockReturnValue(query) };
  const config = {
    get: vi.fn((key: string) =>
      key === 'GEMINI_API_KEY' ? apiKey : 'gemini-test-model',
    ),
  };
  const service = new AssistantService(productModel as never, config as never);
  return { service, productModel };
}

const milho = {
  _id: { toString: () => '6b184ee09c0572bf08231d15' },
  title: 'Adubo NPK para Milho',
  category: 'Insumos',
  priceCents: 12990,
};

describe('AssistantService', () => {
  beforeEach(() => generateContent.mockReset());

  it('responde 503 sem GEMINI_API_KEY e não chama o Gemini', async () => {
    const { service } = setup(undefined);
    await expect(service.chat('oi')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('manda os produtos do banco no prompt e devolve resposta e ids', async () => {
    generateContent.mockResolvedValue({
      text: ' Use o Adubo NPK para Milho. ',
    });
    const { service, productModel } = setup('key', [milho]);

    const result = await service.chat('adubo para milho');

    expect(productModel.find).toHaveBeenCalledWith(
      { active: true, $text: { $search: 'adubo para milho' } },
      expect.anything(),
    );
    const request = generateContent.mock.calls[0][0];
    expect(request.model).toBe('gemini-test-model');
    expect(request.contents).toContain(
      'Adubo NPK para Milho (Insumos) R$ 129,90',
    );
    expect(request.contents).toContain('Pergunta do cliente: adubo para milho');
    expect(request.config.systemInstruction).toContain('Nunca invente');
    expect(result).toEqual({
      reply: 'Use o Adubo NPK para Milho.',
      productIds: ['6b184ee09c0572bf08231d15'],
    });
  });

  it('avisa a IA quando nenhum produto foi encontrado', async () => {
    generateContent.mockResolvedValue({ text: 'Busque no catálogo.' });
    const { service } = setup('key', []);
    const result = await service.chat('trator');
    expect(generateContent.mock.calls[0][0].contents).toContain(
      '(nenhum produto encontrado)',
    );
    expect(result.productIds).toEqual([]);
  });

  it('transforma falha do Gemini em 503', async () => {
    generateContent.mockRejectedValueOnce(new Error('quota exceeded'));
    const { service } = setup('key', [milho]);
    await expect(service.chat('milho')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('transforma resposta vazia em 503', async () => {
    generateContent.mockResolvedValue({ text: '   ' });
    const { service } = setup('key', []);
    await expect(service.chat('milho')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});