import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import { CreateClassroomDto, ListClassroomsQueryDto } from './classroom.dto';
import { ClassroomsService } from './classrooms.service';

@Controller('classrooms')
export class ClassroomsController {
  constructor(private readonly classrooms: ClassroomsService) {}

  @RequirePlatformRoles('teacher')
  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() input: CreateClassroomDto) {
    return this.classrooms.createClassroom(auth.subject, input);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Get()
  listMine(@CurrentAuth() auth: AuthContext, @Query() query: ListClassroomsQueryDto) {
    return this.classrooms.listMine(auth.subject, query);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Get(':classroomId')
  getOne(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
  ) {
    return this.classrooms.getClassroom(auth.subject, classroomId);
  }

  @RequirePlatformRoles('student')
  @Post(':classroomId/join-requests')
  requestToJoin(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
  ) {
    return this.classrooms.requestToJoin(auth.subject, classroomId);
  }

  @RequirePlatformRoles('teacher')
  @Get(':classroomId/join-requests')
  listJoinRequests(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
  ) {
    return this.classrooms.listJoinRequests(auth.subject, classroomId);
  }

  @RequirePlatformRoles('teacher')
  @Post(':classroomId/members/:userId/approve')
  approveMember(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.classrooms.approveJoinRequest(auth.subject, classroomId, userId);
  }

  @RequirePlatformRoles('teacher')
  @Delete(':classroomId/members/:userId')
  removeMember(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.classrooms.removeMember(auth.subject, classroomId, userId);
  }
}
