import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AssistantService } from './assistant.service.js';
import {
    assistantChatSchema,
    type AssistantChatDto,
} from './dto/assistant-chat.dto.js';

@Controller('assistant')
export class AssistantController {
    constructor(private readonly assistantService: AssistantService) { }

    @Post('chat')
    @HttpCode(200)
    @UseGuards(JwtAuthGuard)
    @Throttle({ default: { ttl: 60_000, limit: 10 } })
    chat(
        @Body(new ZodValidationPipe(assistantChatSchema)) dto: AssistantChatDto,
    ) {
        return this.assistantService.chat(dto.message);
    }
}