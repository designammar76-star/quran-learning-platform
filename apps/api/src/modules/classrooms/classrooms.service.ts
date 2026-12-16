import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import type { DatabaseTransaction } from '../../database/database.service';

interface AccountRow { id: string; role: 'student' | 'teacher' | 'admin'; status: string }
interface ClassroomRow { id: string; type: string; title: string; description: string | null; status: string; created_at: Date; owner_name?: string; owner_teacher_id?: string }
interface MemberRow { id: string; user_id: string; status: string; display_name: string; role: string }

@Injectable()
export class ClassroomsService {
  constructor(private readonly database: DatabaseService) {}

  private async account(tx: DatabaseTransaction, subject: string, role: 'student' | 'teacher'): Promise<AccountRow> {
    const rows = await tx.query<AccountRow>(
      "SELECT id::text AS id, role::text AS role, status::text AS status FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1 LIMIT 1",
      [subject],
    );
    const account = rows[0];
    if (!account || account.status !== 'active' || account.role !== role) {
      throw new ForbiddenException({ code: 'CLASSROOM_ACCOUNT_NOT_ELIGIBLE', message: 'An active eligible account is required.' });
    }
    if (role === 'teacher') {
      const verified = await tx.query<{ ok: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM teacher_profiles WHERE user_id = $1::uuid AND verification_status = 'approved' AND verified_at IS NOT NULL) AS ok",
        [account.id],
      );
      if (!verified[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_VERIFICATION_REQUIRED', message: 'Teacher verification is required.' });
    }
    return account;
  }

  async listMine(subject: string) {
    return this.database.transaction(async tx => {
      const identity = await tx.query<AccountRow>(
        "SELECT id::text AS id, role::text AS role, status::text AS status FROM users WHERE auth_provider = 'supabase' AND auth_subject = $1 LIMIT 1",
        [subject],
      );
      const account = identity[0];
      if (!account || account.status !== 'active' || !['student', 'teacher'].includes(account.role)) {
        throw new ForbiddenException({ code: 'CLASSROOM_ACCOUNT_NOT_ELIGIBLE', message: 'An active student or teacher account is required.' });
      }
      const rows = await tx.query<ClassroomRow & { membership_status: string | null; member_count: number }>([
        'SELECT c.id::text AS id, c.type::text AS type, c.title, c.description, c.status, c.created_at,',
        'c.owner_teacher_id::text AS owner_teacher_id, owner.display_name AS owner_name, cm.status::text AS membership_status,',
        '(SELECT count(*)::int FROM classroom_memberships active_members WHERE active_members.classroom_id = c.id AND active_members.status = \'active\') AS member_count',
        'FROM classrooms c JOIN users owner ON owner.id = c.owner_teacher_id',
        "JOIN teacher_profiles owner_profile ON owner_profile.user_id = owner.id AND owner_profile.verification_status = 'approved' AND owner_profile.verified_at IS NOT NULL AND owner.status = 'active'",
        'LEFT JOIN classroom_memberships cm ON cm.classroom_id = c.id AND cm.user_id = $1::uuid',
        'WHERE c.owner_teacher_id = $1::uuid OR cm.status = \'active\'',
        'ORDER BY c.updated_at DESC, c.id DESC LIMIT 100',
      ].join(' '), [account.id]);
      return { classrooms: rows.map(row => ({
        id: row.id, type: row.type, title: row.title, description: row.description,
        status: row.status, createdAt: row.created_at, teacherName: row.owner_name,
        teacherId: row.owner_teacher_id, membershipStatus: row.membership_status,
        memberCount: row.member_count,
      })) };
    }, subject);
  }

  async listAvailable(subject: string) {
    return this.database.transaction(async tx => {
      const student = await this.account(tx, subject, 'student');
      const rows = await tx.query<ClassroomRow & { membership_status: string | null; member_count: number }>([
        'SELECT c.id::text AS id, c.type::text AS type, c.title, c.description, c.status, c.created_at,',
        'c.owner_teacher_id::text AS owner_teacher_id, owner.display_name AS owner_name, cm.status::text AS membership_status,',
        '(SELECT count(*)::int FROM classroom_memberships active_members WHERE active_members.classroom_id = c.id AND active_members.status = \'active\') AS member_count',
        'FROM classrooms c JOIN users owner ON owner.id = c.owner_teacher_id',
        "JOIN teacher_profiles owner_profile ON owner_profile.user_id = owner.id AND owner_profile.verification_status = 'approved' AND owner_profile.verified_at IS NOT NULL AND owner.status = 'active'",
        'JOIN teacher_student_relationships rel ON rel.teacher_id = c.owner_teacher_id AND rel.student_id = $1::uuid AND rel.status = \'active\'',
        'LEFT JOIN classroom_memberships cm ON cm.classroom_id = c.id AND cm.user_id = $1::uuid',
        'WHERE c.status = \'active\' AND (cm.id IS NULL OR cm.status IN (\'pending\', \'rejected\'))',
        'ORDER BY c.updated_at DESC, c.id DESC LIMIT 100',
      ].join(' '), [student.id]);
      return { classrooms: rows.map(row => ({
        id: row.id, type: row.type, title: row.title, description: row.description,
        status: row.status, createdAt: row.created_at, teacherName: row.owner_name,
        teacherId: row.owner_teacher_id, membershipStatus: row.membership_status,
        memberCount: row.member_count,
      })) };
    }, subject);
  }

  async listPendingMembers(subject: string, classroomId: string) {
    return this.database.transaction(async tx => {
      const teacher = await this.account(tx, subject, 'teacher');
      const room = await tx.query<{ id: string }>(
        "SELECT id::text AS id FROM classrooms WHERE id = $1::uuid AND owner_teacher_id = $2::uuid AND status = 'active'",
        [classroomId, teacher.id],
      );
      if (!room[0]) throw new NotFoundException({ code: 'CLASSROOM_NOT_FOUND', message: 'The classroom was not found.' });
      const rows = await tx.query<MemberRow>([
        'SELECT cm.id::text AS id, cm.user_id::text AS user_id, cm.status::text AS status, u.display_name, u.role::text AS role',
        'FROM classroom_memberships cm JOIN users u ON u.id = cm.user_id',
        "WHERE cm.classroom_id = $1::uuid AND cm.status = 'pending' AND u.role = 'student'",
        'ORDER BY cm.created_at ASC LIMIT 100',
      ].join(' '), [classroomId]);
      return { members: rows.map(row => ({ membershipId: row.id, studentId: row.user_id, displayName: row.display_name, status: row.status })) };
    }, subject);
  }

  async listMyPendingMembers(subject: string) {
    return this.database.transaction(async tx => {
      const teacher = await this.account(tx, subject, 'teacher');
      const rows = await tx.query<MemberRow & { classroom_id: string; classroom_title: string }>([
        'SELECT cm.id::text AS id, cm.user_id::text AS user_id, cm.status::text AS status,',
        'u.display_name, u.role::text AS role, c.id::text AS classroom_id, c.title AS classroom_title',
        'FROM classrooms c',
        'JOIN classroom_memberships cm ON cm.classroom_id = c.id',
        'JOIN users u ON u.id = cm.user_id',
        "JOIN teacher_student_relationships rel ON rel.teacher_id = c.owner_teacher_id AND rel.student_id = cm.user_id AND rel.status = 'active'",
        "WHERE c.owner_teacher_id = $1::uuid AND c.status = 'active' AND cm.status = 'pending'",
        "AND u.role = 'student' AND u.status = 'active'",
        'ORDER BY cm.created_at ASC, c.id ASC LIMIT 200',
      ].join(' '), [teacher.id]);
      return { members: rows.map(row => ({
        membershipId: row.id, studentId: row.user_id, displayName: row.display_name,
        status: row.status, classroomId: row.classroom_id, classroomTitle: row.classroom_title,
      })) };
    }, subject);
  }

  async create(subject: string, input: { type: 'group' | 'individual'; title: string; description?: string; studentId?: string }) {
    if (input.type === 'individual' && !input.studentId) {
      throw new BadRequestException({ code: 'INDIVIDUAL_CLASSROOM_STUDENT_REQUIRED', message: 'An individual classroom must identify its student.' });
    }
    if (input.type === 'group' && input.studentId) {
      throw new BadRequestException({ code: 'GROUP_CLASSROOM_STUDENT_NOT_ALLOWED', message: 'Add group members through the membership workflow.' });
    }
    return this.database.transaction(async tx => {
      const teacher = await this.account(tx, subject, 'teacher');
      let student: AccountRow | undefined;
      if (input.studentId) {
        const rows = await tx.query<AccountRow>(
          "SELECT id::text AS id, role::text AS role, status::text AS status FROM users WHERE id = $1::uuid AND role = 'student' FOR UPDATE",
          [input.studentId],
        );
        student = rows[0];
        if (!student || student.status !== 'active') throw new NotFoundException({ code: 'ACTIVE_STUDENT_NOT_FOUND', message: 'The active student account was not found.' });
        const relationship = await tx.query<{ ok: boolean }>(
          "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles tp ON tp.user_id = rel.teacher_id AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = 'active' JOIN users student ON student.id = rel.student_id AND student.status = 'active' WHERE rel.teacher_id = $1::uuid AND rel.student_id = $2::uuid AND rel.status = 'active') AS ok",
          [teacher.id, student.id],
        );
        if (!relationship[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED', message: 'An active teaching relationship is required.' });
      }
      const created = await tx.query<ClassroomRow>(
        'INSERT INTO classrooms (owner_teacher_id, type, title, description) VALUES ($1::uuid, $2::classroom_type, $3, $4) RETURNING id::text AS id, type::text AS type, title, description, status, created_at',
        [teacher.id, input.type, input.title.trim(), input.description?.trim() || null],
      );
      const room = created[0];
      await tx.query(
        "INSERT INTO classroom_memberships (classroom_id, user_id, status, joined_at) VALUES ($1::uuid, $2::uuid, 'active', now())",
        [room.id, teacher.id],
      );
      const conversations = await tx.query<{ id: string }>(
        "INSERT INTO conversations (type, classroom_id) VALUES ('classroom_group', $1::uuid) RETURNING id::text AS id",
        [room.id],
      );
      const conversationId = conversations[0].id;
      await tx.query('INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1::uuid, $2::uuid)', [conversationId, teacher.id]);
      if (student) {
        await tx.query(
          "INSERT INTO classroom_memberships (classroom_id, user_id, status, joined_at) VALUES ($1::uuid, $2::uuid, 'active', now())",
          [room.id, student.id],
        );
        await tx.query('INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1::uuid, $2::uuid)', [conversationId, student.id]);
        await tx.query(
          'UPDATE teacher_student_relationships SET classroom_id = $3::uuid WHERE teacher_id = $1::uuid AND student_id = $2::uuid AND status = \'active\'',
          [teacher.id, student.id, room.id],
        );
      }
      return { id: room.id, type: room.type, title: room.title, description: room.description, status: room.status, createdAt: room.created_at };
    }, subject);
  }

  async requestJoin(subject: string, classroomId: string) {
    return this.database.transaction(async tx => {
      const student = await this.account(tx, subject, 'student');
      const rooms = await tx.query<ClassroomRow>(
        "SELECT id::text AS id, type::text AS type, owner_teacher_id::text AS owner_teacher_id FROM classrooms WHERE id = $1::uuid AND status = 'active'",
        [classroomId],
      );
      const room = rooms[0];
      if (!room) throw new NotFoundException({ code: 'CLASSROOM_NOT_FOUND', message: 'The classroom was not found.' });
      const relation = await tx.query<{ ok: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles tp ON tp.user_id = rel.teacher_id AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = 'active' JOIN users student ON student.id = rel.student_id AND student.status = 'active' WHERE rel.teacher_id = $1::uuid AND rel.student_id = $2::uuid AND rel.status = 'active') AS ok",
        [room.owner_teacher_id, student.id],
      );
      if (!relation[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED', message: 'This classroom is not available to this student.' });
      const membership = await tx.query<{ status: string }>(
        "INSERT INTO classroom_memberships (classroom_id, user_id, status) VALUES ($1::uuid, $2::uuid, 'pending') ON CONFLICT (classroom_id, user_id) DO UPDATE SET status = CASE WHEN classroom_memberships.status = 'removed' OR classroom_memberships.status = 'rejected' THEN 'pending'::membership_status ELSE classroom_memberships.status END RETURNING status::text AS status",
        [classroomId, student.id],
      );
      return { classroomId, status: membership[0].status };
    }, subject);
  }

  async approveMember(subject: string, classroomId: string, studentId: string) {
    return this.database.transaction(async tx => {
      const teacher = await this.account(tx, subject, 'teacher');
      const rooms = await tx.query<ClassroomRow>(
        "SELECT id::text AS id, type::text AS type FROM classrooms WHERE id = $1::uuid AND owner_teacher_id = $2::uuid AND status = 'active' FOR UPDATE",
        [classroomId, teacher.id],
      );
      const room = rooms[0];
      if (!room) throw new NotFoundException({ code: 'CLASSROOM_NOT_FOUND', message: 'The classroom was not found.' });
      const members = await tx.query<{ id: string }>(
        "SELECT cm.id::text AS id FROM classroom_memberships cm JOIN users u ON u.id = cm.user_id WHERE cm.classroom_id = $1::uuid AND cm.user_id = $2::uuid AND cm.status = 'pending' AND u.role = 'student' AND u.status = 'active' FOR UPDATE OF cm",
        [classroomId, studentId],
      );
      if (!members[0]) throw new ConflictException({ code: 'MEMBERSHIP_NOT_PENDING', message: 'No pending membership request exists.' });
      if (room.type === 'individual') {
        const active = await tx.query<{ count: number }>(
          "SELECT count(*)::int AS count FROM classroom_memberships WHERE classroom_id = $1::uuid AND status = 'active' AND user_id <> $2::uuid",
          [classroomId, teacher.id],
        );
        if (active[0].count > 0) throw new ConflictException({ code: 'INDIVIDUAL_CLASSROOM_FULL', message: 'An individual classroom can contain only one student.' });
      }
      const relationship = await tx.query<{ ok: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM teacher_student_relationships rel JOIN teacher_profiles tp ON tp.user_id = rel.teacher_id AND tp.verification_status = 'approved' AND tp.verified_at IS NOT NULL JOIN users teacher ON teacher.id = rel.teacher_id AND teacher.status = 'active' JOIN users student ON student.id = rel.student_id AND student.status = 'active' WHERE rel.teacher_id = $1::uuid AND rel.student_id = $2::uuid AND rel.status = 'active') AS ok",
        [teacher.id, studentId],
      );
      if (!relationship[0]?.ok) throw new ForbiddenException({ code: 'TEACHER_STUDENT_RELATIONSHIP_REQUIRED', message: 'An active teaching relationship is required.' });
      await tx.query("UPDATE classroom_memberships SET status = 'active', joined_at = now() WHERE classroom_id = $1::uuid AND user_id = $2::uuid", [classroomId, studentId]);
      const conversations = await tx.query<{ id: string }>("SELECT id::text AS id FROM conversations WHERE type = 'classroom_group' AND classroom_id = $1::uuid", [classroomId]);
      if (conversations[0]) {
        await tx.query("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT (conversation_id, user_id) DO UPDATE SET left_at = NULL, joined_at = now()", [conversations[0].id, studentId]);
      }
      await tx.query('UPDATE teacher_student_relationships SET classroom_id = $3::uuid WHERE teacher_id = $1::uuid AND student_id = $2::uuid AND status = \'active\'', [teacher.id, studentId, classroomId]);
      return { classroomId, studentId, status: 'active' };
    }, subject);
  }
}
