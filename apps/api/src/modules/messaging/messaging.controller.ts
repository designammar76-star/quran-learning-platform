import { Body, Controller, DefaultValuePipe, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { SendMessageDto } from './dto/send-message.dto';
import { MessagingService } from './messaging.service';
@Controller('messaging')
@RequirePlatformRoles('teacher', 'student')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}
  @Get('contacts') listContacts(@CurrentAuth() auth: AuthContext) { return this.messaging.listContacts(auth.subject); }
  @Get('conversations') listConversations(@CurrentAuth() auth: AuthContext) { return this.messaging.listConversations(auth.subject); }
  @Post('private/:otherUserId') openPrivate(@CurrentAuth() auth: AuthContext,@Param('otherUserId',new ParseUUIDPipe()) otherUserId:string) { return this.messaging.openPrivate(auth.subject,otherUserId); }
  @Get('conversations/:conversationId/messages')
  listMessages(@CurrentAuth() auth:AuthContext,@Param('conversationId',new ParseUUIDPipe()) conversationId:string,@Query('limit',new DefaultValuePipe(50),ParseIntPipe) limit:number,@Query('after') after?:string,@Query('before') before?:string) {
    return this.messaging.listMessages(auth.subject,conversationId,limit,after,before);
  }
  @Post('conversations/:conversationId/messages')
  sendMessage(@CurrentAuth() auth:AuthContext,@Param('conversationId',new ParseUUIDPipe()) conversationId:string,@Body() input:SendMessageDto) {
    return this.messaging.sendMessage(auth.subject,conversationId,input.body,input.idempotencyKey);
  }
}
