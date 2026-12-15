import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProductsService } from '../products/products.service.js';
import { User } from '../users/schemas/user.schema.js';
import type {
  CreateQuestionDto,
  ListQuestionsQueryDto,
} from './dto/create-question.dto.js';
import { Question } from './schemas/question.schema.js';

type QuestionRecord = Question & {
  _id: Types.ObjectId;
  createdAt: Date;
};

function toQuestionResponse(question: QuestionRecord) {
  return {
    id: question._id.toString(),
    authorName: question.authorName,
    text: question.text,
    answer: question.answer,
    createdAt: question.createdAt,
  };
}

@Injectable()
export class QuestionsService {
  constructor(
    @InjectModel(Question.name)
    private readonly questionModel: Model<Question>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
    private readonly productsService: ProductsService,
  ) {}

  async findByProduct(productId: string, query: ListQuestionsQueryDto) {
    await this.productsService.findById(productId);
    const filter = { productId: new Types.ObjectId(productId) };
    const skip = (query.page - 1) * query.limit;

    const [questions, total] = await Promise.all([
      this.questionModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<QuestionRecord[]>()
        .exec(),
      this.questionModel.countDocuments(filter).exec(),
    ]);

    return {
      items: questions.map(toQuestionResponse),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(productId: string, userId: string, dto: CreateQuestionDto) {
    await this.productsService.findById(productId);
    const user = await this.userModel
      .findById(userId)
      .select('name')
      .lean<{ name: string } | null>()
      .exec();

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    const question = (await this.questionModel.create({
      productId: new Types.ObjectId(productId),
      userId: new Types.ObjectId(userId),
      authorName: user.name,
      text: dto.text,
    })) as QuestionRecord;

    return toQuestionResponse(question);
  }
}
