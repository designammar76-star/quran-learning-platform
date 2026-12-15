import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';

interface AccountRow { id: string; role: 'student' | 'teacher'; status: string }
interface ConversationRow { id: string; type: string; classroom_id: string | null; student_id: string | null; teacher_id: string | null; created_at: Date }
interface MessageRow { id: string; body: string | null; created_at: Date; sender_id: string; sender_name: string }

@Injectable()
export class MessagingService {
  constructor(private readonly database: DatabaseService) {}

  private async account(tx: DatabaseTransaction, subject: string): Promise<AccountRow> {
    const rows = await tx.query<AccountRow>(
      "SELECT id::text AS id, role::text AS role, status::text AS status FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1 LIMIT 1",
      [subject],
    );
    const account = rows[0];
    if (!account || account.status !== 'active' || !['student', 'teacher'].includes(account.role)) {
      throw new ForbiddenException({ code: 'MESSAGING_ACCOUNT_NOT_ELIGIBLE', message: 'An active student or teacher account is required.' });
    }
    if (account.role === 'teacher') {
      const verified = await tx.query<{ ok: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM teacher_profiles WHERE user_id = $1::uuid AND verification_status = 'approved' AND verified_at IS NOT NULL) AS ok",
        [account.id],
      );
      if (!verified[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_VERIFICATION_REQUIRED', message: 'Teacher verification is required.' });
    }
    return account;
  }

  async listContacts(subject: string) {
    return this.database.transaction(async tx => {
      const account = await this.account(tx, subject);
      const rows = await tx.query<{ id: string; display_name: string; role: 'student' | 'teacher' }>([
        'SELECT DISTINCT CASE WHEN rel.teacher_id = $1::uuid THEN student.id ELSE teacher.id END::text AS id,',
        'CASE WHEN rel.teacher_id = $1::uuid THEN student.display_name ELSE teacher.display_name END AS display_name,',
        "CASE WHEN rel.teacher_id = $1::uuid THEN 'student'::text ELSE 'teacher'::text END AS role",
        'FROM teacher_student_relationships rel',
        'JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = \'active\'',
        'JOIN users student ON student.id = rel.student_id AND student.status = \'active\'',
        "JOIN teacher_profiles verified_teacher ON verified_teacher.user_id = teacher.id AND verified_teacher.verification_status = 'approved' AND verified_teacher.verified_at IS NOT NULL",
        "WHERE rel.status = 'active' AND (rel.teacher_id = $1::uuid OR rel.student_id = $1::uuid)",
        'ORDER BY display_name ASC, id ASC LIMIT 100',
      ].join(' '), [account.id]);
      return { contacts: rows.map(row => ({ id: row.id, displayName: row.display_name, role: row.role })) };
    });
  }

  private async assertMember(tx: DatabaseTransaction, conversationId: string, userId: string) {
    const rows = await tx.query<{ ok: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM conversation_members WHERE conversation_id = $1::uuid AND user_id = $2::uuid AND left_at IS NULL) AS ok',
      [conversationId, userId],
    );
    if (!rows[0]?.ok) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
  }

  async listConversations(subject: string) {
    return this.database.transaction(async tx => {
      const account = await this.account(tx, subject);
      const rows = await tx.query<ConversationRow & { classroom_title: string | null; other_name: string | null; last_body: string | null; last_message_at: Date | null }>([
        'SELECT c.id::text AS id, c.type::text AS type, c.classroom_id::text AS classroom_id, c.student_id::text AS student_id, c.teacher_id::text AS teacher_id, c.created_at,',
        'cl.title AS classroom_title, other_user.display_name AS other_name, latest.body AS last_body, latest.created_at AS last_message_at',
        'FROM conversation_members cm JOIN conversations c ON c.id = cm.conversation_id',
        'LEFT JOIN classrooms cl ON cl.id = c.classroom_id',
        'LEFT JOIN users other_user ON other_user.id = CASE WHEN c.student_id = $1::uuid THEN c.teacher_id WHEN c.teacher_id = $1::uuid THEN c.student_id ELSE NULL END',
        'LEFT JOIN LATERAL (SELECT m.body, m.created_at FROM messages m WHERE m.conversation_id = c.id AND m.deleted_at IS NULL ORDER BY m.created_at DESC, m.id DESC LIMIT 1) latest ON TRUE',
        `WHERE cm.user_id = $1::uuid AND cm.left_at IS NULL AND ((c.type = 'classroom_group' AND EXISTS (SELECT 1 FROM classrooms active_room JOIN classroom_memberships active_members ON active_members.classroom_id = active_room.id JOIN users room_teacher ON room_teacher.id = active_room.owner_teacher_id JOIN teacher_profiles verified_teacher ON verified_teacher.user_id = room_teacher.id WHERE active_room.id = c.classroom_id AND active_room.status = 'active' AND active_members.user_id = $1::uuid AND active_members.status = 'active' AND room_teacher.status = 'active' AND verified_teacher.verification_status = 'approved' AND verified_teacher.verified_at IS NOT NULL)) OR (c.type = 'teacher_student_private' AND EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles verified_teacher ON verified_teacher.user_id = rel.teacher_id JOIN users teacher ON teacher.id = rel.teacher_id JOIN users student ON student.id = rel.student_id WHERE rel.teacher_id = c.teacher_id AND rel.student_id = c.student_id AND rel.status = 'active' AND teacher.status = 'active' AND student.status = 'active' AND verified_teacher.verification_status = 'approved' AND verified_teacher.verified_at IS NOT NULL)))`,
        'ORDER BY COALESCE(latest.created_at, c.created_at) DESC, c.id DESC LIMIT 100',
      ].join(' '), [account.id]);
      return { conversations: rows.map(row => ({
        id: row.id, type: row.type, classroomId: row.classroom_id,
        title: row.classroom_title ?? row.other_name ?? 'محادثة تعليمية',
        lastMessage: row.last_body, lastMessageAt: row.last_message_at ?? row.created_at,
      })) };
    });
  }

  async openPrivate(subject: string, otherUserId: string) {
    return this.database.transaction(async tx => {
      const account = await this.account(tx, subject);
      const otherRows = await tx.query<AccountRow>(
        "SELECT id::text AS id, role::text AS role, status::text AS status FROM users WHERE id = $1::uuid AND role IN ('student','teacher')",
        [otherUserId],
      );
      const other = otherRows[0];
      if (!other || other.status !== 'active' || other.id === account.id) throw new NotFoundException({ code: 'PRIVATE_CONVERSATION_NOT_FOUND', message: 'The conversation is not available.' });
      const studentId = account.role === 'student' ? account.id : other.role === 'student' ? other.id : null;
      const teacherId = account.role === 'teacher' ? account.id : other.role === 'teacher' ? other.id : null;
      if (!studentId || !teacherId) throw new ForbiddenException({ code: 'STUDENT_TEACHER_PAIR_REQUIRED', message: 'Private conversations are limited to a student and their teacher.' });
      const relation = await tx.query<{ ok: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles tp ON tp.user_id = rel.teacher_id AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = 'active' JOIN users student ON student.id = rel.student_id AND student.status = 'active' WHERE rel.teacher_id = $1::uuid AND rel.student_id = $2::uuid AND rel.status = 'active') AS ok",
        [teacherId, studentId],
      );
      if (!relation[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED', message: 'An active teaching relationship is required.' });
      const conversations = await tx.query<{ id: string }>(
        "INSERT INTO conversations (type, student_id, teacher_id) VALUES ('teacher_student_private', $1::uuid, $2::uuid) ON CONFLICT (student_id, teacher_id) WHERE type = 'teacher_student_private' DO NOTHING RETURNING id::text AS id",
        [studentId, teacherId],
      );
      let conversationId = conversations[0]?.id;
      if (!conversationId) {
        const existing = await tx.query<{ id: string }>(
          "SELECT id::text AS id FROM conversations WHERE type = 'teacher_student_private' AND student_id = $1::uuid AND teacher_id = $2::uuid",
          [studentId, teacherId],
        );
        conversationId = existing[0]?.id;
      }
      if (!conversationId) throw new BadRequestException({ code: 'PRIVATE_CONVERSATION_UNAVAILABLE', message: 'The conversation could not be opened.' });
      await tx.query('INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1::uuid, $2::uuid), ($1::uuid, $3::uuid) ON CONFLICT (conversation_id, user_id) DO UPDATE SET left_at = NULL', [conversationId, studentId, teacherId]);
      return { id: conversationId, type: 'teacher_student_private' };
    });
  }

  async listMessages(subject: string, conversationId: string, limit = 50) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new BadRequestException({ code: 'INVALID_MESSAGE_PAGE_SIZE', message: 'Page size must be between 1 and 100.' });
    return this.database.transaction(async tx => {
      const account = await this.account(tx, subject);
      await this.assertMember(tx, conversationId, account.id);
      const contexts = await tx.query<ConversationRow>(
        'SELECT id::text AS id, type::text AS type, classroom_id::text AS classroom_id, student_id::text AS student_id, teacher_id::text AS teacher_id, created_at FROM conversations WHERE id = $1::uuid',
        [conversationId],
      );
      const context = contexts[0];
      if (!context) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
      if (context.type === 'classroom_group') {
        const access = await tx.query<{ ok: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM classroom_memberships cm JOIN classrooms c ON c.id = cm.classroom_id JOIN users room_teacher ON room_teacher.id = c.owner_teacher_id JOIN teacher_profiles verified_teacher ON verified_teacher.user_id = room_teacher.id WHERE cm.classroom_id = $1::uuid AND cm.user_id = $2::uuid AND cm.status = 'active' AND c.status = 'active' AND room_teacher.status = 'active' AND verified_teacher.verification_status = 'approved' AND verified_teacher.verified_at IS NOT NULL) AS ok",
          [context.classroom_id, account.id],
        );
        if (!access[0]?.ok) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
      } else {
        if (account.id !== context.student_id && account.id !== context.teacher_id) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
        const relation = await tx.query<{ ok: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles tp ON tp.user_id = rel.teacher_id AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = 'active' JOIN users student ON student.id = rel.student_id AND student.status = 'active' WHERE rel.teacher_id = $1::uuid AND rel.student_id = $2::uuid AND rel.status = 'active') AS ok",
          [context.teacher_id, context.student_id],
        );
        if (!relation[0]?.ok) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
      }
      const rows = await tx.query<MessageRow>([
        'SELECT m.id::text AS id, m.body, m.created_at, m.sender_id::text AS sender_id, u.display_name AS sender_name',
        'FROM messages m JOIN users u ON u.id = m.sender_id',
        'WHERE m.conversation_id = $1::uuid AND m.deleted_at IS NULL',
        'ORDER BY m.created_at DESC, m.id DESC LIMIT $2',
      ].join(' '), [conversationId, limit]);
      return { messages: rows.reverse().map(row => ({ id: row.id, body: row.body, createdAt: row.created_at, senderId: row.sender_id, senderName: row.sender_name })) };
    });
  }

  async sendMessage(subject: string, conversationId: string, body: string) {
    const normalized = body.trim();
    if (!normalized || normalized.length > 2000) throw new BadRequestException({ code: 'INVALID_MESSAGE_BODY', message: 'Message text must contain between 1 and 2000 characters.' });
    return this.database.transaction(async tx => {
      const account = await this.account(tx, subject);
      await this.assertMember(tx, conversationId, account.id);
      const conversation = await tx.query<ConversationRow>(
        'SELECT id::text AS id, type::text AS type, classroom_id::text AS classroom_id, student_id::text AS student_id, teacher_id::text AS teacher_id, created_at FROM conversations WHERE id = $1::uuid',
        [conversationId],
      );
      if (!conversation[0]) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
      if (conversation[0].type === 'classroom_group') {
        const membership = await tx.query<{ ok: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM classroom_memberships cm JOIN classrooms c ON c.id = cm.classroom_id JOIN users room_teacher ON room_teacher.id = c.owner_teacher_id JOIN teacher_profiles verified_teacher ON verified_teacher.user_id = room_teacher.id WHERE cm.classroom_id = $1::uuid AND cm.user_id = $2::uuid AND cm.status = 'active' AND c.status = 'active' AND room_teacher.status = 'active' AND verified_teacher.verification_status = 'approved' AND verified_teacher.verified_at IS NOT NULL) AS ok",
          [conversation[0].classroom_id, account.id],
        );
        if (!membership[0]?.ok) throw new ForbiddenException({ code: 'CLASSROOM_MEMBERSHIP_REQUIRED', message: 'An active classroom membership is required.' });
      } else {
        const pairMember = account.id === conversation[0].student_id || account.id === conversation[0].teacher_id;
        if (!pairMember) throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'The conversation was not found.' });
        const relation = await tx.query<{ ok: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles tp ON tp.user_id = rel.teacher_id AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = 'active' JOIN users student ON student.id = rel.student_id AND student.status = 'active' WHERE rel.teacher_id = $1::uuid AND rel.student_id = $2::uuid AND rel.status = 'active') AS ok",
          [conversation[0].teacher_id, conversation[0].student_id],
        );
        if (!relation[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED', message: 'An active teaching relationship is required.' });
      }
      const inserted = await tx.query<MessageRow>(
        'INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1::uuid, $2::uuid, $3) RETURNING id::text AS id, body, created_at, sender_id::text AS sender_id, $4::text AS sender_name',
        [conversationId, account.id, normalized, ''],
      );
      const names = await tx.query<{ display_name: string }>('SELECT display_name FROM users WHERE id = $1::uuid', [account.id]);
      return { id: inserted[0].id, body: inserted[0].body, createdAt: inserted[0].created_at, senderId: inserted[0].sender_id, senderName: names[0]?.display_name ?? '' };
    });
  }
}
