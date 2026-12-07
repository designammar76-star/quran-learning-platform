import { apiDelete, apiGet, apiPost } from './api-client';

export type ClassroomType = 'group' | 'individual';
export type ClassroomStatus = 'active' | 'paused' | 'closed';

export interface Classroom {
  id: string;
  type: ClassroomType;
  title: string;
  description: string | null;
  status: ClassroomStatus;
  createdAt: string | null;
  memberCount?: number;
  pendingRequestCount?: number;
  membershipStatus?: 'active';
  joinedAt?: string | null;
}

export interface ClassroomListResponse {
  items: Classroom[];
  nextCursor: string | null;
}

export interface ClassroomJoinRequest {
  userId: string;
  displayName: string;
  ageBand: string;
  requestedAt: string | null;
}

export interface ClassroomJoinRequestsResponse {
  classroomId: string;
  requests: ClassroomJoinRequest[];
}

export function listMyClassrooms(): Promise<ClassroomListResponse> {
  return apiGet<ClassroomListResponse>('/classrooms', { limit: 50 });
}

export function createClassroom(input: {
  type: ClassroomType;
  title: string;
  description?: string;
}): Promise<Classroom> {
  return apiPost<Classroom>('/classrooms', input);
}

export function requestToJoinClassroom(classroomId: string): Promise<{
  classroomId: string;
  membershipStatus: 'pending';
  created: boolean;
}> {
  return apiPost('/classrooms/' + encodeURIComponent(classroomId) + '/join-requests');
}

export function listClassroomJoinRequests(
  classroomId: string,
): Promise<ClassroomJoinRequestsResponse> {
  return apiGet<ClassroomJoinRequestsResponse>(
    '/classrooms/' + encodeURIComponent(classroomId) + '/join-requests',
  );
}

export function approveClassroomJoinRequest(
  classroomId: string,
  studentId: string,
): Promise<{ classroomId: string; userId: string; membershipStatus: 'active'; created: boolean }> {
  return apiPost(
    '/classrooms/' + encodeURIComponent(classroomId) +
      '/members/' + encodeURIComponent(studentId) + '/approve',
  );
}

export function removeClassroomMember(classroomId: string, studentId: string): Promise<void> {
  return apiDelete(
    '/classrooms/' + encodeURIComponent(classroomId) +
      '/members/' + encodeURIComponent(studentId),
  );
}
