import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { CreateClassroomDto } from './dto/create-classroom.dto';
import { ClassroomsService } from './classrooms.service';

@Controller('classrooms')
@RequirePlatformRoles('teacher', 'student')
export class ClassroomsController {
  constructor(private readonly classrooms: ClassroomsService) {}

  @Get('me')
  listMine(@CurrentAuth() auth: AuthContext) {
    return this.classrooms.listMine(auth.subject);
  }

  @Get('available')
  listAvailable(@CurrentAuth() auth: AuthContext) {
    return this.classrooms.listAvailable(auth.subject);
  }

  @Get('pending')
  listMyPendingMembers(@CurrentAuth() auth: AuthContext) {
    return this.classrooms.listMyPendingMembers(auth.subject);
  }

  @Get(':classroomId/pending')
  listPendingMembers(@CurrentAuth() auth: AuthContext, @Param('classroomId', new ParseUUIDPipe()) classroomId: string) {
    return this.classrooms.listPendingMembers(auth.subject, classroomId);
  }

  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() input: CreateClassroomDto) {
    return this.classrooms.create(auth.subject, input);
  }

  @Post(':classroomId/join')
  requestJoin(@CurrentAuth() auth: AuthContext, @Param('classroomId', new ParseUUIDPipe()) classroomId: string) {
    return this.classrooms.requestJoin(auth.subject, classroomId);
  }

  @Post(':classroomId/members/:studentId/approve')
  approveMember(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
  ) {
    return this.classrooms.approveMember(auth.subject, classroomId, studentId);
  }
}
