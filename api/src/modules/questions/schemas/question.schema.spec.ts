import { model, Types } from 'mongoose';
import { Question, QuestionSchema } from './question.schema.js';

const QuestionModel = model(Question.name, QuestionSchema);

const validQuestion = {
  productId: new Types.ObjectId(),
  userId: new Types.ObjectId(),
  authorName: 'João Souza',
  text: 'Esse sensor funciona com energia solar?',
};

const makeQuestion = (overrides: Record<string, unknown> = {}) =>
  new QuestionModel({ ...validQuestion, ...overrides });

const getErrors = async (overrides: Record<string, unknown>) => {
  const err = await makeQuestion(overrides)
    .validate()
    .catch((e) => e);
  return err?.errors;
};

describe('QuestionSchema', () => {
  it('aceita uma pergunta válida sem resposta', async () => {
    await expect(makeQuestion().validate()).resolves.toBeUndefined();
  });

  it('nasce sem resposta', () => {
    expect(makeQuestion().answer).toBeUndefined();
  });

  it('recusa sem texto', async () => {
    const errors = await getErrors({ text: undefined });
    expect(errors?.text).toBeDefined();
  });

  it('recusa texto com mais de 500 caracteres', async () => {
    const errors = await getErrors({ text: 'a'.repeat(501) });
    expect(errors?.text).toBeDefined();
  });

  it('recusa sem userId', async () => {
    const errors = await getErrors({ userId: undefined });
    expect(errors?.userId).toBeDefined();
  });

  it('aceita uma pergunta com resposta', async () => {
    const question = makeQuestion({
      answer: { text: 'Sim, tem painel solar embutido.' },
    });
    await expect(question.validate()).resolves.toBeUndefined();
  });

  it('preenche answeredAt sozinho ao responder', () => {
    const question = makeQuestion({ answer: { text: 'Sim.' } });
    expect(question.answer?.answeredAt).toBeInstanceOf(Date);
  });

  it('recusa resposta sem texto', async () => {
    const errors = await getErrors({ answer: { text: '' } });
    expect(errors?.['answer.text']).toBeDefined();
  });

  it('recusa resposta com mais de 500 caracteres', async () => {
    const errors = await getErrors({ answer: { text: 'a'.repeat(501) } });
    expect(errors?.['answer.text']).toBeDefined();
  });

  it('não cria _id na resposta', () => {
    const question = makeQuestion({ answer: { text: 'Sim.' } }).toObject();
    expect(question.answer).not.toHaveProperty('_id');
  });
});
