import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth-context';
import { RequirePlatformRoles } from '../auth/platform-access.decorator';
import {
  CreateTaskDto,
  ReviewTaskSubmissionDto,
  SubmitTaskDto,
} from './tasks.dto';
import { TasksService } from './tasks.service';

@Controller()
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @RequirePlatformRoles('teacher')
  @Post('classrooms/:classroomId/tasks')
  create(
    @CurrentAuth() auth: AuthContext,
    @Param('classroomId', new ParseUUIDPipe()) classroomId: string,
    @Body() input: CreateTaskDto,
  ) {
    return this.tasks.createTask(auth.subject, classroomId, input);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Get('tasks')
  listMine(@CurrentAuth() auth: AuthContext) {
    return this.tasks.listMine(auth.subject);
  }

  @RequirePlatformRoles('teacher', 'student')
  @Get('tasks/:taskId')
  getOne(
    @CurrentAuth() auth: AuthContext,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.tasks.getTask(auth.subject, taskId);
  }

  @RequirePlatformRoles('student')
  @Post('tasks/:taskId/submissions')
  submit(
    @CurrentAuth() auth: AuthContext,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() input: SubmitTaskDto,
  ) {
    return this.tasks.submitTask(auth.subject, taskId, input);
  }

  @RequirePlatformRoles('teacher')
  @Get('tasks/:taskId/submissions')
  listSubmissions(
    @CurrentAuth() auth: AuthContext,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.tasks.listSubmissions(auth.subject, taskId);
  }

  @RequirePlatformRoles('teacher')
  @Post('tasks/:taskId/submissions/:submissionId/review')
  review(
    @CurrentAuth() auth: AuthContext,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Param('submissionId', new ParseUUIDPipe()) submissionId: string,
    @Body() input: ReviewTaskSubmissionDto,
  ) {
    return this.tasks.reviewSubmission(auth.subject, taskId, submissionId, input);
  }
}
