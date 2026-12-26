import { ForbiddenError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AdminService } from '../admin/admin.service.js';
import type { ApplicationsRepository } from '../applications/applications.repository.js';
import type { ProfileActor } from '../users/users.types.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import type {
  CreateInterviewInput,
  InterviewActionType,
  InterviewDto,
  InterviewStatsDto,
  UpdateInterviewInput,
} from './interviews.types.js';
import type { InterviewsRepository, InterviewUpsertRecord } from './interviews.repository.js';

function formatDisplayTime(isoDate: string, isoTime: string): string {
  const parsed = new Date(`${isoDate}T${isoTime || '09:00'}:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return `${isoDate} ${isoTime}`;
  }
  const dateLabel = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const hour = parsed.getUTCHours();
  const minute = parsed.getUTCMinutes().toString().padStart(2, '0');
  const meridiem = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${dateLabel}, ${displayHour}:${minute} ${meridiem}`;
}

function formatCountdownLabel(isoDate: string, isoTime: string): string {
  const scheduled = new Date(`${isoDate}T${isoTime || '09:00'}:00Z`);
  if (Number.isNaN(scheduled.getTime())) {
    return 'Upcoming';
  }
  const diffMs = scheduled.getTime() - Date.now();
  if (diffMs <= 0) {
    return 'Completed or in progress';
  }
  const diffMinutes = Math.round(diffMs / 60000);
  if (diffMinutes < 60) {
    return `Starts in ${Math.max(1, diffMinutes)}m`;
  }
  if (diffMinutes < 60 * 24) {
    return `Starts in ${Math.round(diffMinutes / 60)}h`;
  }
  return `In ${Math.round(diffMinutes / (60 * 24))} day${diffMinutes >= 60 * 48 ? 's' : ''}`;
}

function deriveActionType(format: InterviewUpsertRecord['format']): InterviewActionType {
  if (format === 'In-person') return 'directions';
  if (format === 'Take-home') return 'portal';
  return 'join';
}

export class InterviewsService {
  constructor(
    private readonly repository: InterviewsRepository,
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly feedRecorder: WorkspaceFeedRecorder,
    private readonly adminService: AdminService,
    private readonly logger: Logger
  ) {}

  private resolveTargetUserId(actor: ProfileActor, requestedUserId?: number): number {
    if (actor.kind === 'admin') {
      return requestedUserId ?? actor.targetUserId;
    }
    if (requestedUserId !== undefined && requestedUserId !== actor.userId) {
      throw new ForbiddenError('You do not have permission to access another user interviews.');
    }
    return actor.userId;
  }

  private getActorLabel(actor: ProfileActor): string {
    if (actor.kind === 'admin' || actor.kind === 'user') {
      return actor.email;
    }
    return `workspace-user-${actor.userId}`;
  }

  public listInterviews(actor: ProfileActor, requestedUserId?: number): InterviewDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listInterviews(userId);
  }

  public getInterview(
    actor: ProfileActor,
    interviewId: string,
    requestedUserId?: number
  ): InterviewDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getInterviewById(userId, interviewId);
  }

  public getStats(actor: ProfileActor, requestedUserId?: number): InterviewStatsDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const interviews = this.repository.listInterviews(userId);
    return {
      total: interviews.length,
      upcomingCount: interviews.length,
      pendingAssessmentsCount: interviews.filter(
        (i) => i.roundType === 'Assessment' || i.format === 'Take-home'
      ).length,
    };
  }

  public createInterview(
    actor: ProfileActor,
    input: CreateInterviewInput,
    requestedUserId?: number
  ): { interview: InterviewDto; application: ReturnType<ApplicationsRepository['getApplicationById']> } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const application = this.applicationsRepository.getApplicationById(
      userId,
      input.applicationId
    );

    const record: InterviewUpsertRecord = {
      applicationId: application.id,
      company: application.company,
      role: application.role,
      locationOrMode: input.locationOrMode || application.location || 'Remote',
      roundType: input.roundType,
      format: input.format,
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
      displayTime: formatDisplayTime(input.scheduledDate, input.scheduledTime),
      countdownLabel: formatCountdownLabel(input.scheduledDate, input.scheduledTime),
      actionType: deriveActionType(input.format),
      actionUrl: input.actionUrl || application.jobUrl || '',
      reminderLeadTime: input.reminderLeadTime ?? '2 hours before',
      interviewerInfo:
        input.interviewerInfo ||
        `Round: ${input.roundType} (${input.format}) with ${application.company} team.`,
      prepNotes: input.prepNotes ?? '',
      reminderEnabled: input.reminderEnabled ?? true,
    };

    const interview = this.repository.createInterview(userId, record);

    let updatedApplication = application;
    if (application.status !== 'Interview' && application.status !== 'Selected') {
      updatedApplication = this.applicationsRepository.updateApplicationStatus(
        userId,
        application.id,
        'Interview',
        `${input.roundType} (${input.format}) scheduled for ${interview.displayTime}.`
      );
    }

    this.feedRecorder.recordActivity(userId, {
      type: 'interview',
      prefixText: 'Scheduled interview for ',
      highlightText: application.company,
      suffixText: '.',
    });
    this.feedRecorder.recordNotification(userId, {
      title: `Scheduled: ${application.company}`,
      detail: `${application.role} — ${interview.displayTime}`,
      targetTab: 'interviews',
    });
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Interview Scheduled',
      `${input.roundType} (${input.format}) scheduled for ${application.company} on ${interview.scheduledDate}.`
    );
    this.logger.info('Interview scheduled', {
      userId,
      interviewId: interview.id,
      applicationId: application.id,
    });

    return { interview, application: updatedApplication };
  }

  public updateInterview(
    actor: ProfileActor,
    interviewId: string,
    input: UpdateInterviewInput,
    requestedUserId?: number
  ): InterviewDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const existing = this.repository.getInterviewById(userId, interviewId);

    const nextDate = input.scheduledDate ?? existing.scheduledDate;
    const nextTime = input.scheduledTime ?? existing.scheduledTime;
    const nextFormat = input.format ?? existing.format;

    const record: InterviewUpsertRecord = {
      applicationId: existing.applicationId,
      company: existing.company,
      role: existing.role,
      locationOrMode: input.locationOrMode ?? existing.locationOrMode,
      roundType: input.roundType ?? existing.roundType,
      format: nextFormat,
      scheduledDate: nextDate,
      scheduledTime: nextTime,
      displayTime:
        input.scheduledDate !== undefined || input.scheduledTime !== undefined
          ? formatDisplayTime(nextDate, nextTime)
          : existing.displayTime,
      countdownLabel:
        input.scheduledDate !== undefined || input.scheduledTime !== undefined
          ? formatCountdownLabel(nextDate, nextTime)
          : existing.countdownLabel,
      actionType: deriveActionType(nextFormat),
      actionUrl: input.actionUrl !== undefined ? input.actionUrl : existing.actionUrl,
      reminderLeadTime: input.reminderLeadTime ?? existing.reminderLeadTime,
      interviewerInfo: input.interviewerInfo ?? existing.interviewerInfo,
      prepNotes: input.prepNotes ?? existing.prepNotes,
      reminderEnabled: input.reminderEnabled ?? existing.reminderEnabled,
    };

    const updated = this.repository.updateInterview(userId, interviewId, record);
    this.logger.info('Interview updated', { userId, interviewId });
    return updated;
  }

  public deleteInterview(
    actor: ProfileActor,
    interviewId: string,
    requestedUserId?: number
  ): { deletedId: string } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const removed = this.repository.deleteInterview(userId, interviewId);
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Interview Deleted',
      `Removed interview round for user #${userId}.`
    );
    this.logger.info('Interview deleted', { userId, interviewId });
    return { deletedId: removed.id };
  }

  public resetInterviews(
    actor: ProfileActor,
    requestedUserId?: number
  ): { interviews: InterviewDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    this.repository.resetInterviews(userId);
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Interviews Reset',
      `Reset interview schedule for user #${userId}.`
    );
    return { interviews: this.repository.listInterviews(userId) };
  }
}

