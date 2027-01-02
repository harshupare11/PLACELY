import { ForbiddenError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AdminService } from '../admin/admin.service.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import type { ProfileActor } from '../users/users.types.js';
import type { ResumesMongoRepository } from './resumes.mongodb.repository.js';
import type { CreateResumeInput, ResumeContentDto, ResumeItemDto, UpdateResumeInput } from './resumes.types.js';

export class ResumesService {
  constructor(
    private readonly repository: ResumesMongoRepository,
    private readonly feedRecorder: WorkspaceFeedRecorder,
    private readonly adminService: AdminService,
    private readonly logger: Logger
  ) {}

  private resolveTargetUserId(actor: ProfileActor, requestedUserId?: number): number {
    if (actor.kind === 'admin') {
      return requestedUserId ?? actor.targetUserId;
    }
    if (requestedUserId !== undefined && requestedUserId !== actor.userId) {
      throw new ForbiddenError('You do not have permission to access another user resumes.');
    }
    return actor.userId;
  }

  private getActorLabel(actor: ProfileActor): string {
    if (actor.kind === 'admin' || actor.kind === 'user') {
      return actor.email;
    }
    return `workspace-user-${actor.userId}`;
  }

  public async listResumes(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<ResumeItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listResumes(userId);
  }

  public async getResumeContent(
    actor: ProfileActor,
    resumeId: string,
    requestedUserId?: number
  ): Promise<ResumeContentDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getResumeContent(userId, resumeId);
  }

  public async createResume(
    actor: ProfileActor,
    input: CreateResumeInput,
    requestedUserId?: number
  ): Promise<ResumeItemDto> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const resume = await this.repository.createResume(userId, input);
    await this.feedRecorder.recordActivity(userId, {
      type: 'resume',
      prefixText: 'Uploaded ',
      highlightText: resume.fileName,
      suffixText: '.',
    });
    await this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Resume Uploaded',
      `Stored resume version "${resume.fileName}".`
    );
    this.logger.info('Resume uploaded', { userId, resumeId: resume.id });
    return resume;
  }

  public async updateResume(
    actor: ProfileActor,
    resumeId: string,
    input: UpdateResumeInput,
    requestedUserId?: number
  ): Promise<ResumeItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    if (input.isPrimary) {
      await this.repository.setPrimaryResume(userId, resumeId);
    }
    if (input.targetRole !== undefined) {
      await this.repository.updateResumeTargetRole(userId, resumeId, input.targetRole);
    }
    return this.repository.listResumes(userId);
  }

  public async deleteResume(
    actor: ProfileActor,
    resumeId: string,
    requestedUserId?: number
  ): Promise<ResumeItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    await this.repository.deleteResume(userId, resumeId);
    await this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Resume Deleted',
      `Removed resume version for user #${userId}.`
    );
    this.logger.info('Resume deleted', { userId, resumeId });
    return this.repository.listResumes(userId);
  }

  public async resetResumes(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<ResumeItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    await this.repository.resetResumes(userId);
    await this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Resumes Reset',
      `Reset stored resume versions for user #${userId}.`
    );
    return this.repository.listResumes(userId);
  }
}

