import { apiGet, apiPost } from './api-client';

export type TaskType = 'reading' | 'review';
export type TaskReviewStatus = 'submitted' | 'passed' | 'needs_revision' | 'rejected';
export type TaskAssignmentStatus = 'assigned' | TaskReviewStatus;

export interface TaskListItem {
  id: string;
  classroomId: string;
  classroomTitle: string;
  title: string;
  instructions: string;
  taskType: TaskType;
  dueAt: string | null;
  createdAt: string | null;
  assignmentCount?: number;
  submittedCount?: number;
  assignmentId?: string;
  assignmentStatus?: TaskAssignmentStatus;
  latestSubmissionStatus?: TaskReviewStatus | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
}

export interface TaskLatestSubmission {
  id: string;
  attemptNumber: number;
  submissionText: string;
  status: TaskReviewStatus;
  feedback: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface StudentTaskDetails extends TaskListItem {
  assignment: {
    id: string;
    status: TaskAssignmentStatus;
    latestSubmissionStatus: TaskReviewStatus | null;
    submittedAt: string | null;
    reviewedAt: string | null;
  };
  latestSubmission: TaskLatestSubmission | null;
}

export interface TaskSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentDisplayName: string;
  attemptNumber: number;
  submissionText: string;
  status: TaskReviewStatus;
  feedback: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface TaskSubmissionsResponse {
  taskId: string;
  items: TaskSubmission[];
}

export function listMyTasks(): Promise<{ items: TaskListItem[] }> {
  return apiGet('/tasks');
}

export function getTask(taskId: string): Promise<StudentTaskDetails> {
  return apiGet('/tasks/' + encodeURIComponent(taskId));
}

export function createClassroomTask(
  classroomId: string,
  input: {
    title: string;
    instructions: string;
    taskType: TaskType;
  },
): Promise<{
  id: string;
  classroomId: string;
  title: string;
  instructions: string;
  taskType: TaskType;
  dueAt: string | null;
  createdAt: string | null;
  assignmentCount: number;
}> {
  return apiPost(
    '/classrooms/' + encodeURIComponent(classroomId) + '/tasks',
    input,
  );
}

export function submitTask(
  taskId: string,
  submissionText: string,
): Promise<{
  id: string;
  taskId: string;
  assignmentId: string;
  attemptNumber: number;
  status: 'submitted';
  submittedAt: string | null;
}> {
  return apiPost(
    '/tasks/' + encodeURIComponent(taskId) + '/submissions',
    { submissionText },
  );
}

export function listTaskSubmissions(taskId: string): Promise<TaskSubmissionsResponse> {
  return apiGet<TaskSubmissionsResponse>(
    '/tasks/' + encodeURIComponent(taskId) + '/submissions',
  );
}

export function reviewTaskSubmission(
  taskId: string,
  submissionId: string,
  status: Exclude<TaskReviewStatus, 'submitted'>,
  feedback?: string,
): Promise<unknown> {
  return apiPost(
    '/tasks/' + encodeURIComponent(taskId) +
      '/submissions/' + encodeURIComponent(submissionId) + '/review',
    { status, ...(feedback ? { feedback } : {}) },
  );
}
