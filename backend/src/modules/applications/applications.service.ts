import { ForbiddenError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AdminService } from '../admin/admin.service.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import type { ProfileActor } from '../users/users.types.js';
import type { ApplicationsRepository } from './applications.repository.js';
import type {
  ApplicationDto,
  ApplicationNoteDto,
  ApplicationStatus,
  ChecklistItemDto,
  CreateApplicationInput,
  ListApplicationsQuery,
  ListApplicationsResultDto,
  PipelineStatsDto,
  UpdateApplicationInput,
  UpdateChecklistInput,
} from './applications.types.js';

export class ApplicationsService {
  constructor(
    private readonly repository: ApplicationsRepository,
    private readonly adminService: AdminService,
    private readonly logger: Logger,
    private readonly feedRecorder?: WorkspaceFeedRecorder
  ) {}


  private resolveTargetUserId(actor: ProfileActor, requestedUserId?: number): number {
    if (actor.kind === 'admin') {
      return requestedUserId ?? actor.targetUserId;
    }
    if (requestedUserId !== undefined && requestedUserId !== actor.userId) {
      throw new ForbiddenError('You do not have permission to access another user applications.');
    }
    return actor.userId;
  }

  private getActorLabel(actor: ProfileActor): string {
    if (actor.kind === 'admin' || actor.kind === 'user') {
      return actor.email;
    }
    return `workspace-user-${actor.userId}`;
  }

  public listApplications(
    actor: ProfileActor,
    query: ListApplicationsQuery,
    requestedUserId?: number
  ): ListApplicationsResultDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listApplications(userId, query);
  }

  public getStats(actor: ProfileActor, requestedUserId?: number): PipelineStatsDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getStats(userId);
  }

  public getApplication(
    actor: ProfileActor,
    applicationId: string,
    requestedUserId?: number
  ): ApplicationDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getApplicationById(userId, applicationId);
  }

  public createApplication(
    actor: ProfileActor,
    input: CreateApplicationInput,
    requestedUserId?: number
  ): ApplicationDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const created = this.repository.createApplication(userId, input);
    this.logger.info('Application created', {
      userId,
      applicationId: created.id,
      company: created.company,
    });
    this.feedRecorder?.recordActivity(userId, {
      type: 'applied',
      prefixText: 'Applied to ',
      highlightText: created.company,
      suffixText: ` as ${created.role}.`,
    });
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Application Created',
      `Tracked ${created.company} — ${created.role} (${created.status}).`
    );
    return created;
  }

  public updateApplication(
    actor: ProfileActor,
    applicationId: string,
    input: UpdateApplicationInput,
    requestedUserId?: number
  ): ApplicationDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.updateApplication(userId, applicationId, input);
  }

  public updateStatus(
    actor: ProfileActor,
    applicationId: string,
    status: ApplicationStatus,
    note?: string,
    requestedUserId?: number
  ): ApplicationDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const updated = this.repository.updateApplicationStatus(userId, applicationId, status, note);
    this.logger.info('Application status updated', {
      userId,
      applicationId,
      status,
    });
    if (status === 'Selected') {
      this.feedRecorder?.recordActivity(userId, {
        type: 'offer',
        prefixText: 'Received job offer from ',
        highlightText: updated.company,
        suffixText: '.',
      });
      this.feedRecorder?.recordNotification(userId, {
        title: `Offer received from ${updated.company}`,
        detail: `${updated.role} offer is ready for review.`,
        targetTab: 'application-details',
        targetAppId: updated.id,
      });
    } else {
      this.feedRecorder?.recordActivity(userId, {
        type: 'status',
        prefixText: `Moved ${updated.company} to ${status} — `,
        highlightText: updated.role,
        suffixText: '.',
      });
    }
    return updated;
  }

  public deleteApplication(
    actor: ProfileActor,
    applicationId: string,
    requestedUserId?: number
  ): { deletedId: string } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const removed = this.repository.deleteApplication(userId, applicationId);
    this.logger.info('Application deleted', { userId, applicationId });
    this.feedRecorder?.recordActivity(userId, {
      type: 'status',
      prefixText: 'Removed application for ',
      highlightText: removed.company,
      suffixText: '.',
    });
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Application Deleted',
      `Removed application for ${removed.company}.`
    );
    return { deletedId: removed.id };
  }

  public addNote(
    actor: ProfileActor,
    applicationId: string,
    text: string,
    requestedUserId?: number
  ): { note: ApplicationNoteDto; application: ApplicationDto } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.addNote(userId, applicationId, text);
  }

  public deleteNote(
    actor: ProfileActor,
    applicationId: string,
    noteId: string,
    requestedUserId?: number
  ): { application: ApplicationDto } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const application = this.repository.deleteNote(userId, applicationId, noteId);
    return { application };
  }

  public addChecklistItem(
    actor: ProfileActor,
    applicationId: string,
    text: string,
    requestedUserId?: number
  ): { item: ChecklistItemDto; application: ApplicationDto } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.addChecklistItem(userId, applicationId, text);
  }

  public updateChecklistItem(
    actor: ProfileActor,
    applicationId: string,
    itemId: string,
    input: UpdateChecklistInput,
    requestedUserId?: number
  ): { item: ChecklistItemDto; application: ApplicationDto } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.updateChecklistItem(userId, applicationId, itemId, input);
  }

  public deleteChecklistItem(
    actor: ProfileActor,
    applicationId: string,
    itemId: string,
    requestedUserId?: number
  ): { application: ApplicationDto } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const application = this.repository.deleteChecklistItem(userId, applicationId, itemId);
    return { application };
  }

  public resetApplications(
    actor: ProfileActor,
    requestedUserId?: number
  ): { applications: ApplicationDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const applications = this.repository.resetApplications(userId);
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Applications Reset',
      `Reset applications for user #${userId}.`
    );
    return { applications };
  }
}
