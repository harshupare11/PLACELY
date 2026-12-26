export type ApplicationStatus =
  | 'Applied'
  | 'Shortlisted'
  | 'Interview'
  | 'Selected'
  | 'Rejected';

export type ApplicationSortOption = 'recent' | 'company' | 'followup' | 'status';

export interface RecruiterInfoDto {
  name: string;
  role: string;
  email: string;
}

export interface ApplicationNoteDto {
  id: string;
  text: string;
  createdAt: string;
}

export interface TimelineMilestoneDto {
  id: string;
  title: string;
  date: string;
  description: string;
  status: ApplicationStatus;
}

export interface ChecklistItemDto {
  id: string;
  text: string;
  completed: boolean;
}

export interface ApplicationDto {
  id: string;
  userId: number;
  company: string;
  role: string;
  location: string;
  appliedDate: string;
  followUpDate: string;
  status: ApplicationStatus;
  jobUrl: string;
  salaryRange: string;
  notes: string;
  notesList: ApplicationNoteDto[];
  timeline: TimelineMilestoneDto[];
  attachedResumeId?: string;
  recruiter?: RecruiterInfoDto;
  checklist: ChecklistItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStatsDto {
  total: number;
  statusCounts: Record<ApplicationStatus, number>;
  respondedCount: number;
  responseRate: number;
}

export interface ListApplicationsQuery {
  status: ApplicationStatus | 'All';
  q: string;
  sort: ApplicationSortOption;
  page?: number;
  limit?: number;
}

export interface ListApplicationsResultDto {
  applications: ApplicationDto[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: PipelineStatsDto;
}

export interface CreateApplicationInput {
  company: string;
  role: string;
  location: string;
  appliedDate: string;
  followUpDate: string;
  status: ApplicationStatus;
  jobUrl: string;
  salaryRange: string;
  notes: string;
  attachedResumeId?: string;
  recruiter?: RecruiterInfoDto;
}

export interface UpdateApplicationInput {
  company?: string;
  role?: string;
  location?: string;
  appliedDate?: string;
  followUpDate?: string;
  status?: ApplicationStatus;
  jobUrl?: string;
  salaryRange?: string;
  notes?: string;
  attachedResumeId?: string | null;
  recruiter?: RecruiterInfoDto | null;
}

export interface UpdateStatusInput {
  status: ApplicationStatus;
  note?: string;
}

export interface CreateNoteInput {
  text: string;
}

export interface CreateChecklistInput {
  text: string;
}

export interface UpdateChecklistInput {
  completed?: boolean;
  text?: string;
}
