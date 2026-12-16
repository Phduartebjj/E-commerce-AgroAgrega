import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/product.module.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';

@Module({
    imports: [ProductsModule],
    controllers: [AssistantController],
    providers: [AssistantService],
})
export class AssistantModule { }