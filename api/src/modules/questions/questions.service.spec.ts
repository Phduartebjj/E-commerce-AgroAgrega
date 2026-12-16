import type { Model } from 'mongoose';
import { ProductsService } from '../products/products.service.js';
import type { User } from '../users/schemas/user.schema.js';
import { QuestionsService } from './questions.service.js';
import type { Question } from './schemas/question.schema.js';

const productId = '665f1a2b3c4d5e6f7a8b9c0d';
const userId = '665f1a2b3c4d5e6f7a8b9c0e';
const createdQuestion = {
  _id: { toString: () => '665f1a2b3c4d5e6f7a8b9c0f' },
  authorName: 'João Souza',
  email: 'usuario@example.test',
  cpf: '00000000000',
  text: 'Esse sensor funciona com energia solar?',
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
};

function makeService() {
  const findExec = vi.fn().mockResolvedValue([createdQuestion]);
  const findLean = vi.fn().mockReturnValue({ exec: findExec });
  const findLimit = vi.fn().mockReturnValue({ lean: findLean });
  const findSkip = vi.fn().mockReturnValue({ limit: findLimit });
  const findSort = vi.fn().mockReturnValue({ skip: findSkip });
  const find = vi.fn().mockReturnValue({ sort: findSort });
  const countExec = vi.fn().mockResolvedValue(1);
  const countDocuments = vi.fn().mockReturnValue({ exec: countExec });
  const create = vi.fn().mockResolvedValue(createdQuestion);

  const userExec = vi.fn().mockResolvedValue({ name: 'João Souza' });
  const userLean = vi.fn().mockReturnValue({ exec: userExec });
  const userSelect = vi.fn().mockReturnValue({ lean: userLean });
  const userFindById = vi.fn().mockReturnValue({ select: userSelect });

  const questionModel = { find, countDocuments, create };
  const userModel = { findById: userFindById };
  const productsService = {
    findById: vi.fn().mockResolvedValue({ id: productId }),
  };

  return {
    service: new QuestionsService(
      questionModel as unknown as Model<Question>,
      userModel as unknown as Model<User>,
      productsService as unknown as ProductsService,
    ),
    find,
    create,
  };
}

describe('QuestionsService', () => {
  it('lista perguntas paginadas do produto', async () => {
    const { service } = makeService();

    const result = await service.findByProduct(productId, {
      page: 1,
      limit: 10,
    });

    expect(result).toEqual({
      items: [
        {
          id: '665f1a2b3c4d5e6f7a8b9c0f',
          authorName: 'João Souza',
          text: 'Esse sensor funciona com energia solar?',
          answer: undefined,
          createdAt: createdQuestion.createdAt,
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
    });
  });

  it('cria pergunta associada ao usuário autenticado', async () => {
    const { service, create } = makeService();

    const result = await service.create(productId, userId, {
      text: 'Esse sensor funciona com energia solar?',
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        authorName: 'João Souza',
        text: 'Esse sensor funciona com energia solar?',
        productId: expect.objectContaining({ _bsontype: 'ObjectId' }),
        userId: expect.objectContaining({ _bsontype: 'ObjectId' }),
      }),
    );
    expect(result).toEqual({
      id: '665f1a2b3c4d5e6f7a8b9c0f',
      authorName: 'João Souza',
      text: 'Esse sensor funciona com energia solar?',
      createdAt: createdQuestion.createdAt,
    });
  });
});
