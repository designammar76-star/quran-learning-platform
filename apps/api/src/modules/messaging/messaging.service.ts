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
import type { ListMessagesQueryDto, SendMessageDto } from './messaging.dto';

type QueryContext = {
  query<Row extends QueryResultRow>(statement: string, values?: unknown[]): Promise<Row[]>;
};

interface ActorRow extends QueryResultRow {
  id: string;
  display_name: string;
  role: PlatformRole;
  account_status: 'pending' | 'active' | 'suspended' | 'closed';
  has_student_profile: boolean;
  guardian_consent_verified: boolean;
  has_teacher_profile: boolean;
  teacher_verified: boolean;
}

interface ConversationRow extends QueryResultRow {
  id: string;
  type: 'classroom_group' | 'teacher_student_private';
  created_at: Date | string;
}

interface MessageRow extends QueryResultRow {
  id: string;
  sender_id: string;
  sender_name: string;
  content_type: 'text' | 'audio_unavailable';
  body: string | null;
  created_at: Date | string;
}

interface MessageCursor {
  createdAt: string;
  id: string;
}

function forbidden(code: string, message: string): ForbiddenException {
  return new ForbiddenException({ code, message });
}

function notFound(): NotFoundException {
  return new NotFoundException({
    code: 'CONVERSATION_NOT_FOUND',
    message: 'The conversation was not found or is not available to this account.',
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

function decodeCursor(value?: string): MessageCursor | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<MessageCursor>;
    if (
      typeof parsed.createdAt !== 'string' ||
      !Number.isFinite(Date.parse(parsed.createdAt)) ||
      typeof parsed.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.id)
    ) {
      throw new Error('Invalid cursor');
    }
    return { createdAt: new Date(parsed.createdAt).toISOString(), id: parsed.id };
  } catch {
    throw new BadRequestException({
      code: 'INVALID_MESSAGE_CURSOR',
      message: 'The message pagination cursor is invalid.',
    });
  }
}

function encodeCursor(row: MessageRow): string {
  return Buffer.from(
    JSON.stringify({ createdAt: iso(row.created_at), id: row.id }),
    'utf8',
  ).toString('base64url');
}

/**
 * This predicate is deliberately evaluated by PostgreSQL for every conversation
 * read/write. conversation_members is necessary but not sufficient: the source
 * classroom membership or active teacher-student relationship must still exist.
 */
function conversationAccessPredicate(actorParameter: string): string {
  return [
    'EXISTS (',
    'SELECT 1 FROM users requester',
    'LEFT JOIN student_profiles requester_student ON requester_student.user_id = requester.id',
    'LEFT JOIN teacher_profiles requester_teacher ON requester_teacher.user_id = requester.id',
    'WHERE requester.id = ' + actorParameter + '::uuid',
    "AND requester.status = 'active'",
    'AND (',
    "(requester.role = 'student' AND requester_student.user_id IS NOT NULL AND EXISTS (",
    'SELECT 1 FROM guardian_consents requester_consent',
    'WHERE requester_consent.student_id = requester.id',
    "AND requester_consent.consent_status = 'verified'",
    'AND requester_consent.verified_at IS NOT NULL AND requester_consent.revoked_at IS NULL',
    '))',
    'OR',
    "(requester.role = 'teacher' AND requester_teacher.user_id IS NOT NULL",
    "AND requester_teacher.verification_status = 'approved' AND requester_teacher.verified_at IS NOT NULL)",
    ')',
    ')',
    'AND EXISTS (',
    'SELECT 1 FROM conversation_members actor_member',
    'WHERE actor_member.conversation_id = c.id',
    'AND actor_member.user_id = ' + actorParameter + '::uuid',
    'AND actor_member.left_at IS NULL',
    ')',
    'AND (',
    '(',
    "c.type = 'classroom_group'",
    'AND EXISTS (',
    'SELECT 1 FROM classrooms source_classroom',
    'WHERE source_classroom.id = c.classroom_id',
    "AND source_classroom.status = 'active'",
    'AND (',
    'source_classroom.owner_teacher_id = ' + actorParameter + '::uuid',
    'OR EXISTS (',
    'SELECT 1 FROM classroom_memberships source_membership',
    'WHERE source_membership.classroom_id = source_classroom.id',
    'AND source_membership.user_id = ' + actorParameter + '::uuid',
    "AND source_membership.status = 'active'",
    ')',
    ')',
    ')',
    ')',
    'OR',
    '(',
    "c.type = 'teacher_student_private'",
    'AND (' + actorParameter + '::uuid = c.student_id OR ' + actorParameter + '::uuid = c.teacher_id)',
    'AND EXISTS (',
    'SELECT 1',
    'FROM teacher_student_relationships relation',
    'JOIN classrooms relation_classroom ON relation_classroom.id = relation.classroom_id',
    'JOIN classroom_memberships relation_membership',
    'ON relation_membership.classroom_id = relation_classroom.id',
    'AND relation_membership.user_id = relation.student_id',
    "AND relation_membership.status = 'active'",
    'JOIN users linked_student ON linked_student.id = relation.student_id',
    "AND linked_student.role = 'student' AND linked_student.status = 'active'",
    'JOIN student_profiles linked_student_profile ON linked_student_profile.user_id = linked_student.id',
    'JOIN users linked_teacher ON linked_teacher.id = relation.teacher_id',
    "AND linked_teacher.role = 'teacher' AND linked_teacher.status = 'active'",
    'JOIN teacher_profiles linked_teacher_profile ON linked_teacher_profile.user_id = linked_teacher.id',
    "AND linked_teacher_profile.verification_status = 'approved'",
    'AND linked_teacher_profile.verified_at IS NOT NULL',
    'WHERE relation.student_id = c.student_id',
    'AND relation.teacher_id = c.teacher_id',
    "AND relation.status = 'active'",
    "AND relation_classroom.status = 'active'",
    'AND relation_classroom.owner_teacher_id = relation.teacher_id',
    'AND EXISTS (',
    'SELECT 1 FROM guardian_consents current_consent',
    'WHERE current_consent.student_id = relation.student_id',
    "AND current_consent.consent_status = 'verified'",
    'AND current_consent.verified_at IS NOT NULL',
    'AND current_consent.revoked_at IS NULL',
    ')',
    ')',
    ')',
    ')',
  ].join(' ');
}

@Injectable()
export class MessagingService {
  constructor(private readonly database: DatabaseService) {}

  private async resolveActor(
    query: QueryContext,
    verifiedSubject: string,
    allowedRoles: readonly PlatformRole[],
    lockForWrite = false,
  ): Promise<{ id: string; role: PlatformRole; displayName: string }> {
    const lockClause = lockForWrite ? 'FOR SHARE OF u' : '';
    const rows = await query.query<ActorRow>(
      [
        'SELECT u.id::text AS id, u.display_name, u.role::text AS role, u.status::text AS account_status,',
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
      throw forbidden('MESSAGING_ROLE_NOT_ALLOWED', 'This account role cannot perform this messaging action.');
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
    return { id: actor.id, role: actor.role, displayName: actor.display_name };
  }

  private async getOrCreateGroupConversation(
    transaction: DatabaseTransaction,
    classroomId: string,
  ): Promise<{ id: string; created: boolean }> {
    const inserted = await transaction.query<ConversationRow>(
      [
        'INSERT INTO conversations (type, classroom_id)',
        "VALUES ('classroom_group', $1::uuid)",
        "ON CONFLICT (classroom_id) WHERE type = 'classroom_group' DO NOTHING",
        'RETURNING id::text AS id, type::text AS type, created_at',
      ].join(' '),
      [classroomId],
    );
    if (inserted[0]) return { id: inserted[0].id, created: true };

    const existing = await transaction.query<ConversationRow>(
      [
        'SELECT id::text AS id, type::text AS type, created_at',
        'FROM conversations',
        "WHERE type = 'classroom_group' AND classroom_id = $1::uuid",
      ].join(' '),
      [classroomId],
    );
    if (!existing[0]) throw notFound();
    return { id: existing[0].id, created: false };
  }

  private async ensureMember(
    transaction: DatabaseTransaction,
    conversationId: string,
    userId: string,
  ): Promise<void> {
    await transaction.query(
      [
        'INSERT INTO conversation_members (conversation_id, user_id)',
        'VALUES ($1::uuid, $2::uuid)',
        'ON CONFLICT (conversation_id, user_id)',
        'DO UPDATE SET joined_at = now(), left_at = NULL',
      ].join(' '),
      [conversationId, userId],
    );
  }

  async openClassroomConversation(verifiedSubject: string, classroomId: string) {
    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(
        transaction,
        verifiedSubject,
        ['teacher', 'student'],
        true,
      );
      const classrooms = await transaction.query<
        { id: string; owner_teacher_id: string; status: string } & QueryResultRow
      >(
        [
          'SELECT id::text AS id, owner_teacher_id::text AS owner_teacher_id, status',
          'FROM classrooms WHERE id = $1::uuid FOR UPDATE',
        ].join(' '),
        [classroomId],
      );
      const classroom = classrooms[0];
      if (!classroom || classroom.status !== 'active') throw notFound();

      if (actor.role === 'teacher' && classroom.owner_teacher_id !== actor.id) {
        throw notFound();
      }
      if (actor.role === 'student') {
        const membership = await transaction.query<{ id: string } & QueryResultRow>(
          [
            'SELECT id::text AS id FROM classroom_memberships',
            'WHERE classroom_id = $1::uuid AND user_id = $2::uuid',
            "AND status = 'active'",
          ].join(' '),
          [classroomId, actor.id],
        );
        if (!membership[0]) throw notFound();
      }

      const conversation = await this.getOrCreateGroupConversation(transaction, classroomId);
      await this.ensureMember(transaction, conversation.id, actor.id);
      if (conversation.created) {
        await transaction.query(
          [
            'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
            "VALUES ($1::uuid, 'conversation.classroom_created', 'conversation', $2::uuid,",
            "jsonb_build_object('classroom_id', $3::text))",
          ].join(' '),
          [actor.id, conversation.id, classroomId],
        );
      }
      return {
        conversationId: conversation.id,
        type: 'classroom_group' as const,
        classroomId,
        created: conversation.created,
      };
    });
  }

  async openPrivateConversation(verifiedSubject: string, otherUserId: string) {
    return this.database.transaction(async (transaction) => {
      const actor = await this.resolveActor(
        transaction,
        verifiedSubject,
        ['teacher', 'student'],
        true,
      );
      const studentId = actor.role === 'student' ? actor.id : otherUserId;
      const teacherId = actor.role === 'teacher' ? actor.id : otherUserId;

      // A private conversation exists only while this exact teacher-student
      // relationship is active through at least one active classroom.
      const relationships = await transaction.query<{ id: string } & QueryResultRow>(
        [
          'SELECT relation.id::text AS id',
          'FROM teacher_student_relationships relation',
          'JOIN classrooms relation_classroom ON relation_classroom.id = relation.classroom_id',
          'JOIN classroom_memberships relation_membership',
          'ON relation_membership.classroom_id = relation_classroom.id',
          'AND relation_membership.user_id = relation.student_id',
          "AND relation_membership.status = 'active'",
          'JOIN users linked_student ON linked_student.id = relation.student_id',
          "AND linked_student.role = 'student' AND linked_student.status = 'active'",
          'JOIN student_profiles linked_student_profile ON linked_student_profile.user_id = linked_student.id',
          'JOIN guardian_consents current_consent ON current_consent.student_id = linked_student.id',
          "AND current_consent.consent_status = 'verified'",
          'AND current_consent.verified_at IS NOT NULL AND current_consent.revoked_at IS NULL',
          'JOIN users linked_teacher ON linked_teacher.id = relation.teacher_id',
          "AND linked_teacher.role = 'teacher' AND linked_teacher.status = 'active'",
          'JOIN teacher_profiles linked_teacher_profile ON linked_teacher_profile.user_id = linked_teacher.id',
          "AND linked_teacher_profile.verification_status = 'approved'",
          'AND linked_teacher_profile.verified_at IS NOT NULL',
          'WHERE relation.student_id = $1::uuid AND relation.teacher_id = $2::uuid',
          "AND relation.status = 'active' AND relation_classroom.status = 'active'",
          'AND relation_classroom.owner_teacher_id = relation.teacher_id',
          'LIMIT 1 FOR SHARE OF relation, relation_classroom',
        ].join(' '),
        [studentId, teacherId],
      );
      if (!relationships[0]) throw notFound();

      const inserted = await transaction.query<ConversationRow>(
        [
          'INSERT INTO conversations (type, student_id, teacher_id)',
          "VALUES ('teacher_student_private', $1::uuid, $2::uuid)",
          "ON CONFLICT (student_id, teacher_id) WHERE type = 'teacher_student_private' DO NOTHING",
          'RETURNING id::text AS id, type::text AS type, created_at',
        ].join(' '),
        [studentId, teacherId],
      );
      let conversation = inserted[0];
      if (!conversation) {
        const existing = await transaction.query<ConversationRow>(
          [
            'SELECT id::text AS id, type::text AS type, created_at',
            'FROM conversations',
            "WHERE type = 'teacher_student_private'",
            'AND student_id = $1::uuid AND teacher_id = $2::uuid',
          ].join(' '),
          [studentId, teacherId],
        );
        conversation = existing[0];
      }
      if (!conversation) throw notFound();

      await this.ensureMember(transaction, conversation.id, studentId);
      await this.ensureMember(transaction, conversation.id, teacherId);

      if (inserted[0]) {
        await transaction.query(
          [
            'INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)',
            "VALUES ($1::uuid, 'conversation.private_created', 'conversation', $2::uuid,",
            "jsonb_build_object('student_id', $3::text, 'teacher_id', $4::text))",
          ].join(' '),
          [actor.id, conversation.id, studentId, teacherId],
        );
      }

      return {
        conversationId: conversation.id,
        type: 'teacher_student_private' as const,
        created: Boolean(inserted[0]),
      };
    });
  }

  async listConversations(verifiedSubject: string) {
    const actor = await this.resolveActor(
      this.database,
      verifiedSubject,
      ['teacher', 'student'],
    );
    const rows = await this.database.query<
      {
        id: string;
        type: 'classroom_group' | 'teacher_student_private';
        title: string;
        classroom_id: string | null;
        other_user_id: string | null;
        last_activity_at: Date | string;
      } & QueryResultRow
    >(
      [
        'SELECT c.id::text AS id, c.type::text AS type,',
        "CASE WHEN c.type = 'classroom_group' THEN classroom.title",
        'WHEN c.student_id = $1::uuid THEN linked_teacher.display_name',
        'ELSE linked_student.display_name END AS title,',
        'c.classroom_id::text AS classroom_id,',
        'CASE WHEN c.type = \'teacher_student_private\' AND c.student_id = $1::uuid',
        'THEN c.teacher_id::text',
        'WHEN c.type = \'teacher_student_private\' THEN c.student_id::text',
        'ELSE NULL END AS other_user_id,',
        'COALESCE(last_message.created_at, c.created_at) AS last_activity_at',
        'FROM conversations c',
        'JOIN conversation_members actor_member',
        'ON actor_member.conversation_id = c.id',
        'AND actor_member.user_id = $1::uuid AND actor_member.left_at IS NULL',
        'LEFT JOIN classrooms classroom ON classroom.id = c.classroom_id',
        'LEFT JOIN users linked_student ON linked_student.id = c.student_id',
        'LEFT JOIN users linked_teacher ON linked_teacher.id = c.teacher_id',
        'LEFT JOIN LATERAL (',
        'SELECT m.created_at FROM messages m',
        'WHERE m.conversation_id = c.id AND m.deleted_at IS NULL',
        'ORDER BY m.created_at DESC, m.id DESC LIMIT 1',
        ') last_message ON true',
        'WHERE ' + conversationAccessPredicate('$1'),
        'ORDER BY COALESCE(last_message.created_at, c.created_at) DESC, c.id DESC',
        'LIMIT 50',
      ].join(' '),
      [actor.id],
    );
    return {
      items: rows.map((row) => ({
        conversationId: row.id,
        type: row.type,
        title: row.title,
        classroomId: row.classroom_id,
        otherUserId: row.other_user_id,
        lastActivityAt: iso(row.last_activity_at),
      })),
    };
  }

  async listMessages(
    verifiedSubject: string,
    conversationId: string,
    queryInput: ListMessagesQueryDto = {},
  ) {
    const actor = await this.resolveActor(
      this.database,
      verifiedSubject,
      ['teacher', 'student'],
    );
    const limit = queryInput.limit ?? 30;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException({
        code: 'INVALID_MESSAGE_PAGE_SIZE',
        message: 'Message page size must be between 1 and 50.',
      });
    }
    const cursor = decodeCursor(queryInput.cursor);
    const rows = await this.database.query<
      ({ accessible_conversation_id: string } & Partial<MessageRow> & QueryResultRow)
    >(
      [
        'WITH accessible AS (',
        'SELECT c.id FROM conversations c',
        'WHERE c.id = $1::uuid AND ' + conversationAccessPredicate('$2'),
        '), page AS (',
        'SELECT m.id::text AS id, m.sender_id::text AS sender_id,',
        'sender.display_name AS sender_name,',
        "CASE WHEN m.media_asset_id IS NULL THEN 'text' ELSE 'audio_unavailable' END AS content_type,",
        'CASE WHEN m.media_asset_id IS NULL THEN m.body ELSE NULL END AS body, m.created_at',
        'FROM messages m',
        'JOIN users sender ON sender.id = m.sender_id',
        'JOIN accessible a ON a.id = m.conversation_id',
        'WHERE m.deleted_at IS NULL',
        'AND ($3::timestamptz IS NULL OR (m.created_at, m.id) < ($3::timestamptz, $4::uuid))',
        'ORDER BY m.created_at DESC, m.id DESC LIMIT $5::int',
        ')',
        'SELECT accessible.id::text AS accessible_conversation_id,',
        'page.id, page.sender_id, page.sender_name, page.content_type, page.body, page.created_at',
        'FROM accessible LEFT JOIN page ON true',
        'ORDER BY page.created_at DESC NULLS LAST, page.id DESC NULLS LAST',
      ].join(' '),
      [conversationId, actor.id, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1],
    );
    if (rows.length === 0) throw notFound();

    const messages = rows
      .filter((row): row is typeof row & MessageRow => typeof row.id === 'string')
      .map((row) => ({
        id: row.id,
        senderId: row.sender_id,
        senderDisplayName: row.sender_name,
        contentType: row.content_type,
        body: row.body,
        createdAt: iso(row.created_at),
      }));
    const hasMore = messages.length > limit;
    const page = hasMore ? messages.slice(0, limit) : messages;
    const last = rows.filter((row) => typeof row.id === 'string')[Math.min(limit, messages.length) - 1];
    const lastRow = last as MessageRow | undefined;

    return {
      conversationId,
      items: page,
      nextCursor: hasMore && lastRow ? encodeCursor(lastRow) : null,
    };
  }

  async sendMessage(
    verifiedSubject: string,
    conversationId: string,
    input: SendMessageDto,
  ) {
    const body = typeof input.body === 'string' ? input.body.trim() : '';
    if (
      body.length < 1 ||
      body.length > 4000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(body)
    ) {
      throw new BadRequestException({
        code: 'INVALID_MESSAGE_BODY',
        message: 'Message body must contain 1 to 4000 valid text characters.',
      });
    }

    const actor = await this.resolveActor(
      this.database,
      verifiedSubject,
      ['teacher', 'student'],
    );
    const rows = await this.database.query<MessageRow>(
      [
        'INSERT INTO messages (conversation_id, sender_id, body)',
        'SELECT c.id, $2::uuid, $3',
        'FROM conversations c',
        'WHERE c.id = $1::uuid AND ' + conversationAccessPredicate('$2'),
        'RETURNING id::text AS id, sender_id::text AS sender_id, body, created_at',
      ].join(' '),
      [conversationId, actor.id, body],
    );
    const message = rows[0];
    if (!message) throw notFound();
    return {
      conversationId,
      id: message.id,
      senderId: message.sender_id,
      senderDisplayName: actor.displayName,
      body: message.body,
      createdAt: iso(message.created_at),
    };
  }
}
