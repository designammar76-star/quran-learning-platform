import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { ListMessagesQueryDto, SendMessageDto } from './messaging.dto';
import { MessagingService } from './messaging.service';

@Controller('conversations')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @RequirePlatformRoles('teacher', 'student')
  @Get()
  list(@CurrentAuth() auth: AuthContext) {
    return this.messaging.listConversations(auth.subject);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Post('classrooms/:classroomId/open')
  openClassroom(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
  ) {
    return this.messaging.openClassroomConversation(auth.subject, classroomId);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Post('private/:userId/open')
  openPrivate(
    @CurrentAuth() auth: AuthContext,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.messaging.openPrivateConversation(auth.subject, userId);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Get(':conversationId/messages')
  listMessages(
    @CurrentAuth() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Query() query: ListMessagesQueryDto,
  ) {
    return this.messaging.listMessages(auth.subject, conversationId, query);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Post(':conversationId/messages')
  sendMessage(
    @CurrentAuth() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() input: SendMessageDto,
  ) {
    return this.messaging.sendMessage(auth.subject, conversationId, input);
  }
}
