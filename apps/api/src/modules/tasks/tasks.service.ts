import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService, type DatabaseTransaction } from '../../database/database.service';
import type { PlatformRole } from '../users/users.types';
import type {
  CreateTaskDto,
  ReviewTaskSubmissionDto,
  SubmitTaskDto,
  TaskReviewStatus,
  TextTaskType,
} from './tasks.dto';

type QueryContext = {
  query<Row extends QueryResultRow>(statement: string, values?: unknown[]): Promise<Row[]>;
};

interface ActorRow extends QueryResultRow {
  id: string;
  role: PlatformRole;
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
  has_student_profile: boolean;
  guardian_consent_verified: boolean;
  has_teacher_profile: boolean;
  teacher_verified: boolean;
}

interface TaskRow extends QueryResultRow {
  id: string;
  classroom_id: string;
  classroom_title: string;
  title: string;
  instructions: string;
  task_type: TextTaskType;
  due_at: Date | string | null;
  created_at: Date | string;
  assignment_id?: string;
  assignment_status?: string;
  submitted_at?: Date | string | null;
  reviewed_at?: Date | string | null;
  latest_submission_status?: 'submitted' | TaskReviewStatus | null;
  latest_submission_id?: string | null;
  latest_attempt_number?: number | null;
  latest_submission_text?: string | null;
  latest_teacher_feedback?: string | null;
  latest_submitted_at?: Date | string | null;
  latest_reviewed_at?: Date | string | null;
  assignment_count?: number;
  submitted_count?: number;
}

interface SubmissionRow extends QueryResultRow {
  id: string;
  assignment_id: string;
  student_id: string;
  student_name: string;
  attempt_number: number;
  submission_text: string;
  status: TaskReviewStatus | 'submitted';
  teacher_feedback: string | null;
  submitted_at: Date | string;
  reviewed_at: Date | string | null;
}

function forbidden(code: string, message: string): ForbiddenException {
  return new ForbiddenException({ code, message });
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: 'TASK_NOT_FOUND',
    message: 'The task was not found or is not available to this account.',
  });
}

function conflict(code: string, message: string): ConflictException {
  return new ConflictException({ code, message });
}

function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

@Injectable()
export class TasksService {
  constructor(private readonly database: DatabaseService) {}

  private async resolveActor(
    query: QueryContext,
    verifiedSubject: string,
    allowedRoles: readonly PlatformRole[],
    lockForWrite = false,
  ): Promise<{ id: string; role: PlatformRole }> {
    const lockClause = lockForWrite ? 'FOR SHARE OF u' : '';
    const rows = await query.query<ActorRow>(
      [
        'SELECT u.id::text AS id, u.role::text AS role, u.status::text AS account_status,',
        '(sp.user_id IS NOT NULL) AS has_student_profile,',
        'EXISTS (SELECT 1 FROM guardian_consents gc',
        " WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
        ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL) AS guardian_consent_verified,',
        '(tp.user_id IS NOT NULL) AS has_teacher_profile,',
        "COALESCE(tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL, false) AS teacher_verified",
        'FROM users u',
        'LEFT JOIN student_profiles sp ON sp.user_id = u.id',
        'LEFT JOIN teacher_profiles tp ON tp.user_id = u.id',
        "WHERE u.auth_provider = 'supabase' AND u.auth_subject = $1",
        'LIMIT 1',
        lockClause,
      ].join(' '),
      [verifiedSubject],
    );

    const actor = rows[0];
    if (!actor) {
      throw forbidden('ACCOUNT_NOT_LINKED', 'An internally linked platform account is required.');
    }
    if (!allowedRoles.includes(actor.role)) {
      throw forbidden('TASK_ROLE_NOT_ALLOWED', 'This account role cannot perform this task action.');
    }
    if (actor.account_status !== 'active') {
      throw forbidden('ACCOUNT_NOT_ACTIVE', 'An active platform account is required.');
    }
    if (actor.role === 'student') {
      if (!actor.has_student_profile) {
        throw forbidden('PROFILE_INCOMPLETE', 'The student profile is incomplete.');
      }
      if (!actor.guardian_consent_verified) {
        throw forbidden('GUARDIAN_CONSENT_REQUIRED', 'Verified guardian consent is required.');
      }
    }
    if (actor.role === 'teacher') {
      if (!actor.has_teacher_profile || !actor.teacher_verified) {
        throw forbidden('TEACHER_VERIFICATION_PENDING', 'Approved teacher verification is required.');
      }
    }
    return { id: actor.id, role: actor.role };
  }

  async createTask(
    verifiedSubject: string,
    classroomId: string,
    input: CreateTaskDto,
  ) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const instructions = typeof input.instructions === 'string' ? input.instructions.trim() : '';
    const taskType = input.taskType;
    const dueAt = input.dueAt ? new Date(input.dueAt) : null;

    if (title.length < 2 || title.length > 160 || /[\u0000-\u001f\u007f]/u.test(title)) {
      throw new BadRequestException({
        code: 'INVALID_TASK_TITLE',
        message: 'Task title must contain 2 to 160 valid characters.',
      });
    }
    if (
      instructions.length < 1 ||
      instructions.length > 4000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(instructions)
    ) {
      throw new BadRequestException({
        code: 'INVALID_TASK_INSTRUCTIONS',
        message: 'Task instructions must contain 1 to 4000 valid characters.',
      });
    }
    if (taskType !== 'reading' && taskType !== 'review') {
      throw new BadRequestException({
        code: 'UNSUPPORTED_TASK_TYPE',
        message: 'Only text-based reading and review tasks are currently supported.',
      });
    }
    if (dueAt && (!Number.isFinite(dueAt.getTime()) || dueAt.getTime() <= Date.now())) {
      throw new BadRequestException({
        code: 'INVALID_TASK_DUE_DATE',
        message: 'Task due date must be a valid future timestamp.',
      });
    }

    return this.database.transaction(async (transaction: DatabaseTransaction) => {
      const actor = await this.resolveActor(transaction, verifiedSubject, ['teacher'], true);
      const classrooms = await transaction.query<{ id: string } & QueryResultRow>(
        [
          'SELECT id::text AS id FROM classrooms',
          "WHERE id = $1::uuid AND owner_teacher_id = $2::uuid AND status = 'active'",
          'FOR UPDATE',
        ].join(' '),
        [classroomId, actor.id],
      );
      if (!classrooms[0]) throw notFound();

      const requestedStudentIds = input.studentIds ?? null;
      const eligibleStudents = await transaction.query<{ id: string } & QueryResultRow>(
        [
          'SELECT DISTINCT u.id::text AS id',
          'FROM classroom_memberships cm',
          'JOIN users u ON u.id = cm.user_id',
          'JOIN student_profiles sp ON sp.user_id = u.id',
          'WHERE cm.classroom_id = $1::uuid AND cm.status = \'active\'',
          "AND u.role = 'student' AND u.status = 'active'",
          'AND EXISTS (SELECT 1 FROM guardian_consents gc',
          " WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
          ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
          'AND ($2::uuid[] IS NULL OR u.id = ANY($2::uuid[]))',
          'ORDER BY u.id::text',
        ].join(' '),
        [classroomId, requestedStudentIds],
      );
      if (
        requestedStudentIds &&
        eligibleStudents.length !== requestedStudentIds.length
      ) {
        throw new BadRequestException({
          code: 'TASK_TARGET_STUDENTS_INVALID',
          message: 'Every selected student must have an active, eligible membership in this classroom.',
        });
      }
      if (eligibleStudents.length === 0) {
        throw conflict(
          'TASK_HAS_NO_ELIGIBLE_STUDENTS',
          'A task must be assigned to at least one active student with current guardian consent.',
        );
      }

      const tasks = await transaction.query<TaskRow>(
        [
          'INSERT INTO tasks (classroom_id, created_by_teacher_id, title, instructions, task_type, due_at)',
          'VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::timestamptz)',
          'RETURNING id::text AS id, classroom_id::text AS classroom_id, title, instructions,',
          'task_type::text AS task_type, due_at, created_at',
        ].join(' '),
        [classroomId, actor.id, title, instructions, taskType, dueAt?.toISOString() ?? null],
      );
      const task = tasks[0];
      if (!task) {
        throw conflict('TASK_CREATE_FAILED', 'The task could not be created.');
      }

      const studentIds = eligibleStudents.map((student) => student.id);
      await transaction.query(
        [
          'INSERT INTO task_assignments (task_id, student_id)',
          'SELECT $1::uuid, selected.student_id',
          'FROM unnest($2::uuid[]) AS selected(student_id)',
        ].join(' '),
        [task.id, studentIds],
      );

      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'task.created', 'task', $2::uuid,",
          "jsonb_build_object('classroom_id', $3::text, 'assignment_count', $4::int, 'task_type', $5::text))",
        ].join(' '),
        [actor.id, task.id, classroomId, studentIds.length, taskType],
      );

      return {
        id: task.id,
        classroomId,
        title: task.title,
        instructions: task.instructions,
        taskType: task.task_type,
        dueAt: iso(task.due_at),
        createdAt: iso(task.created_at),
        assignmentCount: studentIds.length,
      };
    });
  }

  async listMine(verifiedSubject: string) {
    const actor = await this.resolveActor(
      this.database,
      verifiedSubject,
      ['teacher', 'student'],
    );

    if (actor.role === 'teacher') {
      const rows = await this.database.query<TaskRow>(
        [
          'SELECT t.id::text AS id, t.classroom_id::text AS classroom_id,',
          'c.title AS classroom_title, t.title, t.instructions,',
          't.task_type::text AS task_type, t.due_at, t.created_at,',
          '(SELECT count(*)::int FROM task_assignments a WHERE a.task_id = t.id) AS assignment_count,',
          "(SELECT count(*)::int FROM task_assignments a WHERE a.task_id = t.id AND a.status = 'submitted') AS submitted_count",
          'FROM tasks t JOIN classrooms c ON c.id = t.classroom_id',
          'WHERE t.created_by_teacher_id = $1::uuid AND c.status = \'active\'',
          'ORDER BY t.created_at DESC, t.id DESC LIMIT 50',
        ].join(' '),
        [actor.id],
      );
      return {
        items: rows.map((row) => ({
          id: row.id,
          classroomId: row.classroom_id,
          classroomTitle: row.classroom_title,
          title: row.title,
          instructions: row.instructions,
          taskType: row.task_type,
          dueAt: iso(row.due_at),
          createdAt: iso(row.created_at),
          assignmentCount: Number(row.assignment_count ?? 0),
          submittedCount: Number(row.submitted_count ?? 0),
        })),
      };
    }

    const rows = await this.database.query<TaskRow>(
      [
        'SELECT t.id::text AS id, t.classroom_id::text AS classroom_id,',
        'c.title AS classroom_title, t.title, t.instructions,',
        't.task_type::text AS task_type, t.due_at, t.created_at,',
        'ta.id::text AS assignment_id, ta.status AS assignment_status,',
        'ta.submitted_at, ta.reviewed_at, latest.status AS latest_submission_status',
        'FROM task_assignments ta',
        'JOIN tasks t ON t.id = ta.task_id',
        "JOIN classrooms c ON c.id = t.classroom_id AND c.status = 'active'",
        'JOIN classroom_memberships cm ON cm.classroom_id = c.id',
        "AND cm.user_id = $1::uuid AND cm.status = 'active'",
        'JOIN users student ON student.id = ta.student_id',
        "AND student.role = 'student' AND student.status = 'active'",
        'JOIN student_profiles sp ON sp.user_id = student.id',
        'LEFT JOIN LATERAL (',
        'SELECT s.status FROM task_submissions s',
        'WHERE s.assignment_id = ta.id ORDER BY s.attempt_number DESC LIMIT 1',
        ') latest ON true',
        'WHERE ta.student_id = $1::uuid',
        'AND EXISTS (SELECT 1 FROM guardian_consents gc',
        " WHERE gc.student_id = student.id AND gc.consent_status = 'verified'",
        ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
        'ORDER BY t.created_at DESC, t.id DESC LIMIT 50',
      ].join(' '),
      [actor.id],
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        classroomId: row.classroom_id,
        classroomTitle: row.classroom_title,
        title: row.title,
        instructions: row.instructions,
        taskType: row.task_type,
        dueAt: iso(row.due_at),
        createdAt: iso(row.created_at),
        assignmentId: row.assignment_id,
        assignmentStatus: row.assignment_status,
        latestSubmissionStatus: row.latest_submission_status ?? null,
        submittedAt: iso(row.submitted_at),
        reviewedAt: iso(row.reviewed_at),
      })),
    };
  }

  async getTask(verifiedSubject: string, taskId: string) {
    const actor = await this.resolveActor(
      this.database,
      verifiedSubject,
      ['teacher', 'student'],
    );

    if (actor.role === 'teacher') {
      const rows = await this.database.query<TaskRow>(
        [
          'SELECT t.id::text AS id, t.classroom_id::text AS classroom_id,',
          'c.title AS classroom_title, t.title, t.instructions,',
          't.task_type::text AS task_type, t.due_at, t.created_at,',
          '(SELECT count(*)::int FROM task_assignments a WHERE a.task_id = t.id) AS assignment_count,',
          "(SELECT count(*)::int FROM task_assignments a WHERE a.task_id = t.id AND a.status = 'submitted') AS submitted_count",
          'FROM tasks t JOIN classrooms c ON c.id = t.classroom_id',
          "WHERE t.id = $1::uuid AND t.created_by_teacher_id = $2::uuid AND c.status = 'active'",
        ].join(' '),
        [taskId, actor.id],
      );
      const task = rows[0];
      if (!task) throw notFound();
      return {
        id: task.id,
        classroomId: task.classroom_id,
        classroomTitle: task.classroom_title,
        title: task.title,
        instructions: task.instructions,
        taskType: task.task_type,
        dueAt: iso(task.due_at),
        createdAt: iso(task.created_at),
        assignmentCount: Number(task.assignment_count ?? 0),
        submittedCount: Number(task.submitted_count ?? 0),
      };
    }

    const rows = await this.database.query<TaskRow>(
      [
        'SELECT t.id::text AS id, t.classroom_id::text AS classroom_id,',
        'c.title AS classroom_title, t.title, t.instructions,',
        't.task_type::text AS task_type, t.due_at, t.created_at,',
        'ta.id::text AS assignment_id, ta.status AS assignment_status,',
        'ta.submitted_at, ta.reviewed_at, latest.id AS latest_submission_id,',
        'latest.attempt_number AS latest_attempt_number, latest.submission_text AS latest_submission_text,',
        'latest.status AS latest_submission_status, latest.teacher_feedback AS latest_teacher_feedback,',
        'latest.submitted_at AS latest_submitted_at, latest.reviewed_at AS latest_reviewed_at',
        'FROM tasks t',
        "JOIN classrooms c ON c.id = t.classroom_id AND c.status = 'active'",
        'JOIN task_assignments ta ON ta.task_id = t.id AND ta.student_id = $2::uuid',
        'JOIN classroom_memberships cm ON cm.classroom_id = c.id',
        "AND cm.user_id = $2::uuid AND cm.status = 'active'",
        'JOIN users student ON student.id = ta.student_id',
        "AND student.role = 'student' AND student.status = 'active'",
        'JOIN student_profiles sp ON sp.user_id = student.id',
        'LEFT JOIN LATERAL (',
        'SELECT s.id::text AS id, s.attempt_number, s.submission_text,',
        's.status::text AS status, s.teacher_feedback, s.submitted_at, s.reviewed_at',
        'FROM task_submissions s',
        'WHERE s.assignment_id = ta.id ORDER BY s.attempt_number DESC LIMIT 1',
        ') latest ON true',
        'WHERE t.id = $1::uuid',
        'AND EXISTS (SELECT 1 FROM guardian_consents gc',
        " WHERE gc.student_id = student.id AND gc.consent_status = 'verified'",
        ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
      ].join(' '),
      [taskId, actor.id],
    );
    const task = rows[0];
    if (!task) throw notFound();
    return {
      id: task.id,
      classroomId: task.classroom_id,
      classroomTitle: task.classroom_title,
      title: task.title,
      instructions: task.instructions,
      taskType: task.task_type,
      dueAt: iso(task.due_at),
      createdAt: iso(task.created_at),
      assignment: {
        id: task.assignment_id,
        status: task.assignment_status,
        latestSubmissionStatus: task.latest_submission_status ?? null,
        submittedAt: iso(task.submitted_at),
        reviewedAt: iso(task.reviewed_at),
      },
      latestSubmission: task.latest_submission_id ? {
        id: task.latest_submission_id,
        attemptNumber: Number(task.latest_attempt_number ?? 0),
        submissionText: task.latest_submission_text ?? '',
        status: task.latest_submission_status ?? 'submitted',
        feedback: task.latest_teacher_feedback,
        submittedAt: iso(task.latest_submitted_at),
        reviewedAt: iso(task.latest_reviewed_at),
      } : null,
    };
  }

  async submitTask(
    verifiedSubject: string,
    taskId: string,
    input: SubmitTaskDto,
  ) {
    const submissionText =
      typeof input.submissionText === 'string' ? input.submissionText.trim() : '';
    if (
      submissionText.length < 1 ||
      submissionText.length > 4000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(submissionText)
    ) {
      throw new BadRequestException({
        code: 'INVALID_TASK_SUBMISSION',
        message: 'Task submission must contain 1 to 4000 valid text characters.',
      });
    }

    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(
        transaction,
        verifiedSubject,
        ['student'],
        true,
      );
      const assignments = await transaction.query<
        {
          id: string;
          status: string;
          due_at: Date | string | null;
        } & QueryResultRow
      >(
        [
          'SELECT ta.id::text AS id, ta.status, t.due_at',
          'FROM task_assignments ta',
          'JOIN tasks t ON t.id = ta.task_id',
          "JOIN classrooms c ON c.id = t.classroom_id AND c.status = 'active'",
          'JOIN classroom_memberships cm ON cm.classroom_id = c.id',
          "AND cm.user_id = $2::uuid AND cm.status = 'active'",
          'JOIN users student ON student.id = ta.student_id',
          "AND student.role = 'student' AND student.status = 'active'",
          'JOIN student_profiles sp ON sp.user_id = student.id',
          'WHERE ta.task_id = $1::uuid AND ta.student_id = $2::uuid',
          'AND EXISTS (SELECT 1 FROM guardian_consents gc',
          " WHERE gc.student_id = student.id AND gc.consent_status = 'verified'",
          ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
          'FOR UPDATE OF ta, t, c, cm',
        ].join(' '),
        [taskId, actor.id],
      );
      const assignment = assignments[0];
      if (!assignment) throw notFound();

      if (assignment.status !== 'assigned' && assignment.status !== 'needs_revision') {
        throw conflict(
          'TASK_ASSIGNMENT_NOT_SUBMITTABLE',
          'A submitted or finalised task assignment cannot be resubmitted.',
        );
      }
      if (assignment.due_at && new Date(assignment.due_at).getTime() < Date.now()) {
        throw conflict('TASK_DEADLINE_PASSED', 'The task deadline has passed.');
      }

      const attemptRows = await transaction.query<{ next_attempt: number } & QueryResultRow>(
        [
          'SELECT COALESCE(MAX(attempt_number), 0)::int + 1 AS next_attempt',
          'FROM task_submissions WHERE assignment_id = $1::uuid',
        ].join(' '),
        [assignment.id],
      );
      const attemptNumber = attemptRows[0]?.next_attempt ?? 1;
      const inserted = await transaction.query<
        { id: string; submitted_at: Date | string } & QueryResultRow
      >(
        [
          'INSERT INTO task_submissions (assignment_id, attempt_number, submission_text)',
          'VALUES ($1::uuid, $2::int, $3)',
          'RETURNING id::text AS id, submitted_at',
        ].join(' '),
        [assignment.id, attemptNumber, submissionText],
      );
      const submission = inserted[0];
      if (!submission) {
        throw conflict('TASK_SUBMISSION_FAILED', 'The task submission could not be created.');
      }

      await transaction.query(
        [
          'UPDATE task_assignments',
          "SET status = 'submitted', submitted_at = now(), reviewed_at = NULL",
          'WHERE id = $1::uuid',
        ].join(' '),
        [assignment.id],
      );
      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'task.submitted', 'task_submission', $2::uuid,",
          "jsonb_build_object('task_id', $3::text, 'attempt_number', $4::int))",
        ].join(' '),
        [actor.id, submission.id, taskId, attemptNumber],
      );

      return {
        id: submission.id,
        taskId,
        assignmentId: assignment.id,
        attemptNumber,
        status: 'submitted' as const,
        submittedAt: iso(submission.submitted_at),
      };
    });
  }

  async listSubmissions(verifiedSubject: string, taskId: string) {
    const actor = await this.resolveActor(
      this.database,
      verifiedSubject,
      ['teacher'],
    );
    const tasks = await this.database.query<{ id: string } & QueryResultRow>(
      [
        'SELECT t.id::text AS id FROM tasks t',
        'JOIN classrooms c ON c.id = t.classroom_id',
        "WHERE t.id = $1::uuid AND t.created_by_teacher_id = $2::uuid AND c.status = 'active'",
      ].join(' '),
      [taskId, actor.id],
    );
    if (!tasks[0]) throw notFound();

    const rows = await this.database.query<SubmissionRow>(
      [
        'SELECT s.id::text AS id, a.id::text AS assignment_id,',
        'a.student_id::text AS student_id, student.display_name AS student_name,',
        's.attempt_number, s.submission_text, s.status::text AS status,',
        's.teacher_feedback, s.submitted_at, s.reviewed_at',
        'FROM task_submissions s',
        'JOIN task_assignments a ON a.id = s.assignment_id',
        'JOIN tasks t ON t.id = a.task_id',
        "JOIN classrooms c ON c.id = t.classroom_id AND c.status = 'active'",
        "JOIN classroom_memberships cm ON cm.classroom_id = c.id AND cm.user_id = a.student_id AND cm.status = 'active'",
        "JOIN users student ON student.id = a.student_id AND student.role = 'student' AND student.status = 'active'",
        'JOIN student_profiles sp ON sp.user_id = student.id',
        'WHERE t.id = $1::uuid AND t.created_by_teacher_id = $2::uuid',
        'AND EXISTS (SELECT 1 FROM guardian_consents gc',
        " WHERE gc.student_id = student.id AND gc.consent_status = 'verified'",
        ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
        'AND EXISTS (SELECT 1 FROM teacher_student_relationships relation',
        'JOIN classrooms related_classroom ON related_classroom.id = relation.classroom_id',
        'WHERE relation.student_id = student.id AND relation.teacher_id = $2::uuid',
        "AND relation.classroom_id = c.id AND relation.status = 'active'",
        "AND related_classroom.status = 'active' AND related_classroom.owner_teacher_id = $2::uuid)",
        'ORDER BY s.submitted_at DESC, s.id DESC LIMIT 100',
      ].join(' '),
      [taskId, actor.id],
    );
    return {
      taskId,
      items: rows.map((row) => ({
        id: row.id,
        assignmentId: row.assignment_id,
        studentId: row.student_id,
        studentDisplayName: row.student_name,
        attemptNumber: Number(row.attempt_number),
        submissionText: row.submission_text,
        status: row.status,
        feedback: row.teacher_feedback,
        submittedAt: iso(row.submitted_at),
        reviewedAt: iso(row.reviewed_at),
      })),
    };
  }

  async reviewSubmission(
    verifiedSubject: string,
    taskId: string,
    submissionId: string,
    input: ReviewTaskSubmissionDto,
  ) {
    const feedback = typeof input.feedback === 'string' ? input.feedback.trim() : null;
    if (
      (input.status === 'needs_revision' || input.status === 'rejected') &&
      !feedback
    ) {
      throw new BadRequestException({
        code: 'TASK_REVIEW_FEEDBACK_REQUIRED',
        message: 'Feedback is required when a submission needs revision or is rejected.',
      });
    }
    if (
      feedback !== null &&
      (feedback.length < 1 ||
        feedback.length > 2000 ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(feedback))
    ) {
      throw new BadRequestException({
        code: 'INVALID_TASK_REVIEW_FEEDBACK',
        message: 'Review feedback must contain 1 to 2000 valid text characters.',
      });
    }
    const reviewStatus: TaskReviewStatus = input.status;

    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(
        transaction,
        verifiedSubject,
        ['teacher'],
        true,
      );
      const rows = await transaction.query<
        {
          id: string;
          assignment_id: string;
          student_id: string;
          status: string;
        } & QueryResultRow
      >(
        [
          'SELECT s.id::text AS id, a.id::text AS assignment_id,',
          'a.student_id::text AS student_id, s.status::text AS status',
          'FROM task_submissions s',
          'JOIN task_assignments a ON a.id = s.assignment_id',
          'JOIN tasks t ON t.id = a.task_id',
          "JOIN classrooms c ON c.id = t.classroom_id AND c.status = 'active'",
          "JOIN classroom_memberships cm ON cm.classroom_id = c.id AND cm.user_id = a.student_id AND cm.status = 'active'",
          "JOIN users student ON student.id = a.student_id AND student.role = 'student' AND student.status = 'active'",
          'JOIN student_profiles sp ON sp.user_id = student.id',
          'WHERE t.id = $1::uuid AND s.id = $2::uuid',
          'AND t.created_by_teacher_id = $3::uuid AND c.owner_teacher_id = $3::uuid',
          'AND EXISTS (SELECT 1 FROM guardian_consents gc',
          " WHERE gc.student_id = student.id AND gc.consent_status = 'verified'",
          ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
          'AND EXISTS (SELECT 1 FROM teacher_student_relationships relation',
          'JOIN classrooms related_classroom ON related_classroom.id = relation.classroom_id',
          'WHERE relation.student_id = student.id AND relation.teacher_id = $3::uuid',
          'AND relation.classroom_id = c.id AND relation.status = \'active\'',
          "AND related_classroom.status = 'active' AND related_classroom.owner_teacher_id = $3::uuid)",
          'FOR UPDATE OF s, a, c, cm',
        ].join(' '),
        [taskId, submissionId, actor.id],
      );
      const submission = rows[0];
      if (!submission) throw notFound();
      if (submission.status !== 'submitted') {
        throw conflict(
          'TASK_SUBMISSION_ALREADY_REVIEWED',
          'Only a currently submitted task attempt can be reviewed.',
        );
      }

      const updated = await transaction.query<{ id: string } & QueryResultRow>(
        [
          'UPDATE task_submissions',
          'SET status = $2, teacher_feedback = $3, reviewed_by_teacher_id = $4::uuid, reviewed_at = now()',
          "WHERE id = $1::uuid AND status = 'submitted'",
          'RETURNING id::text AS id',
        ].join(' '),
        [submissionId, reviewStatus, feedback, actor.id],
      );
      if (!updated[0]) {
        throw conflict('TASK_SUBMISSION_ALREADY_REVIEWED', 'This task attempt has already been reviewed.');
      }

      await transaction.query(
        'UPDATE task_assignments SET status = $2, reviewed_at = now() WHERE id = $1::uuid',
        [submission.assignment_id, reviewStatus],
      );
      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'task.submission_reviewed', 'task_submission', $2::uuid,",
          "jsonb_build_object('task_id', $3::text, 'status', $4::text))",
        ].join(' '),
        [actor.id, submissionId, taskId, reviewStatus],
      );
      return {
        id: submissionId,
        taskId,
        status: reviewStatus,
        reviewedAt: new Date().toISOString(),
      };
    });
  }
}
