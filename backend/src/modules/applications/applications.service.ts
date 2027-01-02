import { ForbiddenError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AdminService } from '../admin/admin.service.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import type { ProfileActor } from '../users/users.types.js';
import type { ApplicationsMongoRepository } from './applications.mongodb.repository.js';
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
    private readonly repository: ApplicationsMongoRepository,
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

  public async listApplications(
    actor: ProfileActor,
    query: ListApplicationsQuery,
    requestedUserId?: number
  ): Promise<ListApplicationsResultDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listApplications(userId, query);
  }

  public async getStats(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<PipelineStatsDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getStats(userId);
  }

  public async getApplication(
    actor: ProfileActor,
    applicationId: string,
    requestedUserId?: number
  ): Promise<ApplicationDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getApplicationById(userId, applicationId);
  }

  public async createApplication(
    actor: ProfileActor,
    input: CreateApplicationInput,
    requestedUserId?: number
  ): Promise<ApplicationDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const created = await this.repository.createApplication(userId, input);
    this.logger.info('Application created', {
      userId,
      applicationId: created.id,
      company: created.company,
    });
    await this.feedRecorder?.recordActivity(userId, {
      type: 'applied',
      prefixText: 'Applied to ',
      highlightText: created.company,
      suffixText: ` as ${created.role}.`,
    });
    await this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Application Created',
      `Tracked ${created.company} — ${created.role} (${created.status}).`
    );
    return created;
  }

  public async updateApplication(
    actor: ProfileActor,
    applicationId: string,
    input: UpdateApplicationInput,
    requestedUserId?: number
  ): Promise<ApplicationDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.updateApplication(userId, applicationId, input);
  }

  public async updateStatus(
    actor: ProfileActor,
    applicationId: string,
    status: ApplicationStatus,
    note?: string,
    requestedUserId?: number
  ): Promise<ApplicationDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const updated = await this.repository.updateApplicationStatus(
      userId,
      applicationId,
      status,
      note
    );
    this.logger.info('Application status updated', {
      userId,
      applicationId,
      status,
    });
    if (status === 'Selected') {
      await this.feedRecorder?.recordActivity(userId, {
        type: 'offer',
        prefixText: 'Received job offer from ',
        highlightText: updated.company,
        suffixText: '.',
      });
      await this.feedRecorder?.recordNotification(userId, {
        title: `Offer received from ${updated.company}`,
        detail: `${updated.role} offer is ready for review.`,
        targetTab: 'application-details',
        targetAppId: updated.id,
      });
    } else {
      await this.feedRecorder?.recordActivity(userId, {
        type: 'status',
        prefixText: `Moved ${updated.company} to ${status} — `,
        highlightText: updated.role,
        suffixText: '.',
      });
    }
    return updated;
  }

  public async deleteApplication(
    actor: ProfileActor,
    applicationId: string,
    requestedUserId?: number
  ): Promise<{ deletedId: string }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const removed = await this.repository.deleteApplication(userId, applicationId);
    this.logger.info('Application deleted', { userId, applicationId });
    await this.feedRecorder?.recordActivity(userId, {
      type: 'status',
      prefixText: 'Removed application for ',
      highlightText: removed.company,
      suffixText: '.',
    });
    await this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Application Deleted',
      `Removed application for ${removed.company}.`
    );
    return { deletedId: removed.id };
  }

  public async addNote(
    actor: ProfileActor,
    applicationId: string,
    text: string,
    requestedUserId?: number
  ): Promise<{ note: ApplicationNoteDto; application: ApplicationDto }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.addNote(userId, applicationId, text);
  }

  public async deleteNote(
    actor: ProfileActor,
    applicationId: string,
    noteId: string,
    requestedUserId?: number
  ): Promise<{ application: ApplicationDto }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const application = await this.repository.deleteNote(userId, applicationId, noteId);
    return { application };
  }

  public async addChecklistItem(
    actor: ProfileActor,
    applicationId: string,
    text: string,
    requestedUserId?: number
  ): Promise<{ item: ChecklistItemDto; application: ApplicationDto }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.addChecklistItem(userId, applicationId, text);
  }

  public async updateChecklistItem(
    actor: ProfileActor,
    applicationId: string,
    itemId: string,
    input: UpdateChecklistInput,
    requestedUserId?: number
  ): Promise<{ item: ChecklistItemDto; application: ApplicationDto }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.updateChecklistItem(userId, applicationId, itemId, input);
  }

  public async deleteChecklistItem(
    actor: ProfileActor,
    applicationId: string,
    itemId: string,
    requestedUserId?: number
  ): Promise<{ application: ApplicationDto }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const application = await this.repository.deleteChecklistItem(
      userId,
      applicationId,
      itemId
    );
    return { application };
  }

  public async resetApplications(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<{ applications: ApplicationDto[] }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const applications = await this.repository.resetApplications(userId);
    await this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Applications Reset',
      `Reset applications for user #${userId}.`
    );
    return { applications };
  }
}
