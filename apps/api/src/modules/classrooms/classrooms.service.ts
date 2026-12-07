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
import type { ClassroomType, CreateClassroomDto, ListClassroomsQueryDto } from './classroom.dto';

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

interface ClassroomRow extends QueryResultRow {
  id: string;
  type: ClassroomType;
  title: string;
  description: string | null;
  status: 'active' | 'paused' | 'closed';
  created_at: Date | string;
  member_count?: number;
  pending_request_count?: number;
  membership_status?: 'active' | null;
  joined_at?: Date | string | null;
}

interface MembershipRow extends QueryResultRow {
  id: string;
  status: 'pending' | 'active' | 'rejected' | 'removed';
}

interface Cursor {
  createdAt: string;
  id: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(code: string, message: string): ForbiddenException {
  return new ForbiddenException({ code, message });
}

function conflict(code: string, message: string): ConflictException {
  return new ConflictException({ code, message });
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: 'CLASSROOM_NOT_FOUND',
    message: 'The classroom was not found or is not available to this account.',
  });
}

function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function decodeCursor(value?: string): Cursor | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<Cursor>;
    if (
      typeof parsed.createdAt !== 'string' ||
      !Number.isFinite(Date.parse(parsed.createdAt)) ||
      typeof parsed.id !== 'string' ||
      !UUID_PATTERN.test(parsed.id)
    ) {
      throw new Error('Invalid cursor shape');
    }
    return { createdAt: new Date(parsed.createdAt).toISOString(), id: parsed.id };
  } catch {
    throw new BadRequestException({
      code: 'INVALID_CLASSROOM_CURSOR',
      message: 'The classroom pagination cursor is invalid.',
    });
  }
}

function encodeCursor(row: ClassroomRow): string {
  return Buffer.from(
    JSON.stringify({ createdAt: iso(row.created_at), id: row.id }),
    'utf8',
  ).toString('base64url');
}

@Injectable()
export class ClassroomsService {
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
      throw fail('ACCOUNT_NOT_LINKED', 'An internally linked platform account is required.');
    }
    if (!allowedRoles.includes(actor.role)) {
      throw fail('CLASSROOM_ROLE_NOT_ALLOWED', 'This account role cannot perform this classroom action.');
    }
    if (actor.account_status !== 'active') {
      throw fail('ACCOUNT_NOT_ACTIVE', 'An active platform account is required.');
    }
    if (actor.role === 'student') {
      if (!actor.has_student_profile) {
        throw fail('PROFILE_INCOMPLETE', 'The student profile is incomplete.');
      }
      if (!actor.guardian_consent_verified) {
        throw fail('GUARDIAN_CONSENT_REQUIRED', 'Verified guardian consent is required.');
      }
    }
    if (actor.role === 'teacher') {
      if (!actor.has_teacher_profile || !actor.teacher_verified) {
        throw fail('TEACHER_VERIFICATION_PENDING', 'Approved teacher verification is required.');
      }
    }
    return { id: actor.id, role: actor.role };
  }

  async createClassroom(verifiedSubject: string, input: CreateClassroomDto) {
    if (input.type !== 'group' && input.type !== 'individual') {
      throw new BadRequestException({
        code: 'INVALID_CLASSROOM_TYPE',
        message: 'Classroom type must be group or individual.',
      });
    }
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const description = typeof input.description === 'string' ? input.description.trim() : null;
    if (title.length < 2 || title.length > 120 || /[\u0000-\u001f\u007f]/u.test(title)) {
      throw new BadRequestException({
        code: 'INVALID_CLASSROOM_TITLE',
        message: 'Classroom title must contain 2 to 120 valid characters.',
      });
    }
    if (description !== null &&
      (description.length > 500 || /[\u0000-\u001f\u007f]/u.test(description))) {
      throw new BadRequestException({
        code: 'INVALID_CLASSROOM_DESCRIPTION',
        message: 'Classroom description must not exceed 500 valid characters.',
      });
    }

    return this.database.transaction(async (transaction: DatabaseTransaction) => {
      const actor = await this.resolveActor(transaction, verifiedSubject, ['teacher'], true);
      const rows = await transaction.query<ClassroomRow>(
        [
          'INSERT INTO classrooms (owner_teacher_id, type, title, description)',
          'VALUES ($1::uuid, $2::classroom_type, $3, $4)',
          'RETURNING id::text AS id, type::text AS type, title, description,',
          'status::text AS status, created_at',
        ].join(' '),
        [actor.id, input.type, title, description],
      );
      const classroom = rows[0];
      if (!classroom) {
        throw fail('CLASSROOM_CREATE_FAILED', 'The classroom could not be created.');
      }
      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'classroom.created', 'classroom', $2::uuid,",
          "jsonb_build_object('type', $3::text))",
        ].join(' '),
        [actor.id, classroom.id, classroom.type],
      );
      return {
        id: classroom.id,
        type: classroom.type,
        title: classroom.title,
        description: classroom.description,
        status: classroom.status,
        createdAt: iso(classroom.created_at),
      };
    });
  }

  async listMine(verifiedSubject: string, queryInput: ListClassroomsQueryDto = {}) {
    const actor = await this.resolveActor(this.database, verifiedSubject, ['teacher', 'student']);
    const limit = queryInput.limit ?? 20;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException({
        code: 'INVALID_CLASSROOM_PAGE_SIZE',
        message: 'Classroom page size must be between 1 and 50.',
      });
    }
    const cursor = decodeCursor(queryInput.cursor);
    const values = [actor.id, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1];

    const statement = actor.role === 'teacher'
      ? [
          'SELECT c.id::text AS id, c.type::text AS type, c.title, c.description,',
          'c.status::text AS status, c.created_at,',
          '(SELECT count(*)::int FROM classroom_memberships cm',
          " WHERE cm.classroom_id = c.id AND cm.status = 'active') AS member_count,",
          '(SELECT count(*)::int FROM classroom_memberships cm',
          " WHERE cm.classroom_id = c.id AND cm.status = 'pending') AS pending_request_count,",
          'NULL::text AS membership_status, NULL::timestamptz AS joined_at',
          'FROM classrooms c WHERE c.owner_teacher_id = $1::uuid',
          'AND ($2::timestamptz IS NULL OR (c.created_at, c.id) < ($2::timestamptz, $3::uuid))',
          'ORDER BY c.created_at DESC, c.id DESC LIMIT $4::int',
        ].join(' ')
      : [
          'SELECT c.id::text AS id, c.type::text AS type, c.title, c.description,',
          'c.status::text AS status, c.created_at,',
          '0::int AS member_count, 0::int AS pending_request_count,',
          'cm.status::text AS membership_status, cm.joined_at',
          'FROM classrooms c',
          'JOIN classroom_memberships cm ON cm.classroom_id = c.id',
          "AND cm.user_id = $1::uuid AND cm.status = 'active'",
          "WHERE c.status = 'active'",
          'AND ($2::timestamptz IS NULL OR (c.created_at, c.id) < ($2::timestamptz, $3::uuid))',
          'ORDER BY c.created_at DESC, c.id DESC LIMIT $4::int',
        ].join(' ');

    const rows = await this.database.query<ClassroomRow>(statement, values);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: page.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        description: row.description,
        status: row.status,
        createdAt: iso(row.created_at),
        ...(actor.role === 'teacher'
          ? {
              memberCount: Number(row.member_count ?? 0),
              pendingRequestCount: Number(row.pending_request_count ?? 0),
            }
          : {
              membershipStatus: row.membership_status,
              joinedAt: iso(row.joined_at),
            }),
      })),
      nextCursor: hasMore && page.length > 0 ? encodeCursor(page[page.length - 1]) : null,
    };
  }

  async getClassroom(verifiedSubject: string, classroomId: string) {
    const actor = await this.resolveActor(this.database, verifiedSubject, ['teacher', 'student']);
    const rows = actor.role === 'teacher'
      ? await this.database.query<ClassroomRow>(
          [
            'SELECT c.id::text AS id, c.type::text AS type, c.title, c.description,',
            'c.status::text AS status, c.created_at,',
            '(SELECT count(*)::int FROM classroom_memberships cm',
            " WHERE cm.classroom_id = c.id AND cm.status = 'active') AS member_count,",
            '(SELECT count(*)::int FROM classroom_memberships cm',
            " WHERE cm.classroom_id = c.id AND cm.status = 'pending') AS pending_request_count",
            'FROM classrooms c WHERE c.id = $1::uuid AND c.owner_teacher_id = $2::uuid',
          ].join(' '),
          [classroomId, actor.id],
        )
      : await this.database.query<ClassroomRow>(
          [
            'SELECT c.id::text AS id, c.type::text AS type, c.title, c.description,',
            'c.status::text AS status, c.created_at, cm.status::text AS membership_status, cm.joined_at',
            'FROM classrooms c',
            'JOIN classroom_memberships cm ON cm.classroom_id = c.id',
            "AND cm.user_id = $2::uuid AND cm.status = 'active'",
            "WHERE c.id = $1::uuid AND c.status = 'active'",
          ].join(' '),
          [classroomId, actor.id],
        );

    const classroom = rows[0];
    if (!classroom) throw notFound();
    return {
      id: classroom.id,
      type: classroom.type,
      title: classroom.title,
      description: classroom.description,
      status: classroom.status,
      createdAt: iso(classroom.created_at),
      ...(actor.role === 'teacher'
        ? {
            memberCount: Number(classroom.member_count ?? 0),
            pendingRequestCount: Number(classroom.pending_request_count ?? 0),
            canManage: true,
          }
        : {
            membershipStatus: classroom.membership_status,
            joinedAt: iso(classroom.joined_at),
            canManage: false,
          }),
    };
  }

  async requestToJoin(verifiedSubject: string, classroomId: string) {
    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(transaction, verifiedSubject, ['student'], true);
      const classrooms = await transaction.query<ClassroomRow>(
        [
          'SELECT id::text AS id, type::text AS type, title, description,',
          'status::text AS status, created_at',
          'FROM classrooms WHERE id = $1::uuid FOR UPDATE',
        ].join(' '),
        [classroomId],
      );
      const classroom = classrooms[0];
      if (!classroom || classroom.status !== 'active') throw notFound();

      if (classroom.type === 'individual') {
        const occupied = await transaction.query<{ occupied: boolean } & QueryResultRow>(
          [
            'SELECT EXISTS (SELECT 1 FROM classroom_memberships cm',
            "WHERE cm.classroom_id = $1::uuid AND cm.status IN ('pending', 'active')",
            'AND cm.user_id <> $2::uuid) AS occupied',
          ].join(' '),
          [classroomId, actor.id],
        );
        if (occupied[0]?.occupied) {
          throw conflict(
            'INDIVIDUAL_CLASSROOM_UNAVAILABLE',
            'This individual classroom already has another pending or active student.',
          );
        }
      }

      const inserted = await transaction.query<MembershipRow>(
        [
          'INSERT INTO classroom_memberships (classroom_id, user_id, status)',
          "VALUES ($1::uuid, $2::uuid, 'pending')",
          'ON CONFLICT (classroom_id, user_id) DO NOTHING',
          'RETURNING id::text AS id, status::text AS status',
        ].join(' '),
        [classroomId, actor.id],
      );
      if (inserted[0]) {
        await transaction.query(
          [
            'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
            "VALUES ($1::uuid, 'classroom.join_requested', 'classroom', $2::uuid,",
            "jsonb_build_object('membership_id', $3::text))",
          ].join(' '),
          [actor.id, classroomId, inserted[0].id],
        );
        return { classroomId, membershipStatus: 'pending' as const, created: true };
      }

      const existing = await transaction.query<MembershipRow>(
        [
          'SELECT id::text AS id, status::text AS status',
          'FROM classroom_memberships',
          'WHERE classroom_id = $1::uuid AND user_id = $2::uuid',
          'FOR UPDATE',
        ].join(' '),
        [classroomId, actor.id],
      );
      const membership = existing[0];
      if (membership?.status === 'pending') {
        return { classroomId, membershipStatus: 'pending' as const, created: false };
      }
      if (membership?.status === 'active') {
        throw conflict('CLASSROOM_ALREADY_JOINED', 'This account is already a classroom member.');
      }
      throw conflict(
        'CLASSROOM_MEMBERSHIP_CLOSED',
        'This membership request cannot be reopened automatically.',
      );
    });
  }

  async listJoinRequests(verifiedSubject: string, classroomId: string) {
    const actor = await this.resolveActor(this.database, verifiedSubject, ['teacher']);
    const classrooms = await this.database.query<{ id: string } & QueryResultRow>(
      'SELECT id::text AS id FROM classrooms WHERE id = $1::uuid AND owner_teacher_id = $2::uuid',
      [classroomId, actor.id],
    );
    if (!classrooms[0]) throw notFound();

    const requests = await this.database.query<
      { user_id: string; display_name: string; age_band: string; created_at: Date | string } & QueryResultRow
    >(
      [
        'SELECT u.id::text AS user_id, u.display_name, sp.age_band, cm.created_at',
        'FROM classroom_memberships cm',
        "JOIN users u ON u.id = cm.user_id AND u.role = 'student' AND u.status = 'active'",
        'JOIN student_profiles sp ON sp.user_id = u.id',
        "WHERE cm.classroom_id = $1::uuid AND cm.status = 'pending'",
        'AND EXISTS (SELECT 1 FROM guardian_consents gc',
        " WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
        ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
        'ORDER BY cm.created_at ASC, cm.id ASC LIMIT 100',
      ].join(' '),
      [classroomId],
    );
    return {
      classroomId,
      requests: requests.map((request) => ({
        userId: request.user_id,
        displayName: request.display_name,
        ageBand: request.age_band,
        requestedAt: iso(request.created_at),
      })),
    };
  }

  async approveJoinRequest(verifiedSubject: string, classroomId: string, studentId: string) {
    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(transaction, verifiedSubject, ['teacher'], true);
      const classrooms = await transaction.query<ClassroomRow & { owner_teacher_id: string }>(
        [
          'SELECT id::text AS id, type::text AS type, title, description,',
          'status::text AS status, created_at, owner_teacher_id::text AS owner_teacher_id',
          'FROM classrooms WHERE id = $1::uuid FOR UPDATE',
        ].join(' '),
        [classroomId],
      );
      const classroom = classrooms[0];
      if (!classroom || classroom.owner_teacher_id !== actor.id) throw notFound();
      if (classroom.status !== 'active') {
        throw conflict('CLASSROOM_NOT_ACTIVE', 'Only an active classroom can accept a student.');
      }

      const eligibleStudents = await transaction.query<{ id: string } & QueryResultRow>(
        [
          'SELECT u.id::text AS id FROM users u',
          'JOIN student_profiles sp ON sp.user_id = u.id',
          "WHERE u.id = $1::uuid AND u.role = 'student' AND u.status = 'active'",
          'AND EXISTS (SELECT 1 FROM guardian_consents gc',
          " WHERE gc.student_id = u.id AND gc.consent_status = 'verified'",
          ' AND gc.verified_at IS NOT NULL AND gc.revoked_at IS NULL)',
          'FOR SHARE OF u',
        ].join(' '),
        [studentId],
      );
      if (!eligibleStudents[0]) {
        throw conflict(
          'STUDENT_NOT_ELIGIBLE',
          'The student account is not active or does not have verified, current guardian consent.',
        );
      }

      const membershipRows = await transaction.query<MembershipRow>(
        [
          'SELECT id::text AS id, status::text AS status',
          'FROM classroom_memberships',
          'WHERE classroom_id = $1::uuid AND user_id = $2::uuid',
          'FOR UPDATE',
        ].join(' '),
        [classroomId, studentId],
      );
      const membership = membershipRows[0];
      if (!membership) throw notFound();
      if (membership.status !== 'pending' && membership.status !== 'active') {
        throw conflict('CLASSROOM_MEMBERSHIP_CLOSED', 'Only a pending membership request can be approved.');
      }

      if (classroom.type === 'individual') {
        const occupied = await transaction.query<{ occupied: boolean } & QueryResultRow>(
          [
            'SELECT EXISTS (SELECT 1 FROM classroom_memberships cm',
            "WHERE cm.classroom_id = $1::uuid AND cm.status = 'active'",
            'AND cm.user_id <> $2::uuid) AS occupied',
          ].join(' '),
          [classroomId, studentId],
        );
        if (occupied[0]?.occupied) {
          throw conflict('INDIVIDUAL_CLASSROOM_FULL', 'An individual classroom can have only one active student.');
        }
      }

      let created = false;
      if (membership.status === 'pending') {
        await transaction.query(
          "UPDATE classroom_memberships SET status = 'active', joined_at = now() WHERE id = $1::uuid",
          [membership.id],
        );
        created = true;
      }

      await transaction.query(
        [
          'INSERT INTO teacher_student_relationships (student_id, teacher_id, classroom_id, status)',
          "SELECT $1::uuid, $2::uuid, $3::uuid, 'active'",
          'WHERE NOT EXISTS (SELECT 1 FROM teacher_student_relationships',
          "WHERE student_id = $1::uuid AND teacher_id = $2::uuid",
          "AND classroom_id = $3::uuid AND status = 'active')",
        ].join(' '),
        [studentId, actor.id, classroomId],
      );

      if (created) {
        await transaction.query(
          [
            'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
            "VALUES ($1::uuid, 'classroom.member_approved', 'classroom', $2::uuid,",
            "jsonb_build_object('student_id', $3::text, 'membership_id', $4::text))",
          ].join(' '),
          [actor.id, classroomId, studentId, membership.id],
        );
      }
      return {
        classroomId,
        userId: studentId,
        membershipStatus: 'active' as const,
        created,
      };
    });
  }

  async removeMember(verifiedSubject: string, classroomId: string, studentId: string) {
    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(transaction, verifiedSubject, ['teacher'], true);
      const classrooms = await transaction.query<
        { id: string; owner_teacher_id: string } & QueryResultRow
      >(
        'SELECT id::text AS id, owner_teacher_id::text AS owner_teacher_id FROM classrooms WHERE id = $1::uuid FOR UPDATE',
        [classroomId],
      );
      const classroom = classrooms[0];
      if (!classroom || classroom.owner_teacher_id !== actor.id) throw notFound();

      const memberships = await transaction.query<MembershipRow>(
        [
          'SELECT id::text AS id, status::text AS status',
          'FROM classroom_memberships',
          'WHERE classroom_id = $1::uuid AND user_id = $2::uuid',
          'FOR UPDATE',
        ].join(' '),
        [classroomId, studentId],
      );
      const membership = memberships[0];
      if (!membership || (membership.status !== 'active' && membership.status !== 'pending')) {
        throw notFound();
      }

      await transaction.query(
        "UPDATE classroom_memberships SET status = 'removed' WHERE id = $1::uuid",
        [membership.id],
      );
      await transaction.query(
        [
          'UPDATE teacher_student_relationships',
          "SET status = 'ended', ended_at = COALESCE(ended_at, now())",
          'WHERE classroom_id = $1::uuid AND student_id = $2::uuid',
          "AND teacher_id = $3::uuid AND status = 'active'",
        ].join(' '),
        [classroomId, studentId, actor.id],
      );
      await transaction.query(
        [
          'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
          "VALUES ($1::uuid, 'classroom.member_removed', 'classroom', $2::uuid,",
          "jsonb_build_object('student_id', $3::text, 'membership_id', $4::text))",
        ].join(' '),
        [actor.id, classroomId, studentId, membership.id],
      );
      return { classroomId, userId: studentId, membershipStatus: 'removed' as const };
    });
  }
}
