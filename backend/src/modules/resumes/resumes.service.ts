import { ForbiddenError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AdminService } from '../admin/admin.service.js';
import type { WorkspaceFeedRecorder } from '../feed/feed.types.js';
import type { ProfileActor } from '../users/users.types.js';
import type { ResumesRepository } from './resumes.repository.js';
import type { CreateResumeInput, ResumeContentDto, ResumeItemDto, UpdateResumeInput } from './resumes.types.js';

export class ResumesService {
  constructor(
    private readonly repository: ResumesRepository,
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

  public listResumes(actor: ProfileActor, requestedUserId?: number): ResumeItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listResumes(userId);
  }

  public getResumeContent(
    actor: ProfileActor,
    resumeId: string,
    requestedUserId?: number
  ): ResumeContentDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getResumeContent(userId, resumeId);
  }

  public createResume(
    actor: ProfileActor,
    input: CreateResumeInput,
    requestedUserId?: number
  ): ResumeItemDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const resume = this.repository.createResume(userId, input);
    this.feedRecorder.recordActivity(userId, {
      type: 'resume',
      prefixText: 'Uploaded ',
      highlightText: resume.fileName,
      suffixText: '.',
    });
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Resume Uploaded',
      `Stored resume version "${resume.fileName}".`
    );
    this.logger.info('Resume uploaded', { userId, resumeId: resume.id });
    return resume;
  }

  public updateResume(
    actor: ProfileActor,
    resumeId: string,
    input: UpdateResumeInput,
    requestedUserId?: number
  ): ResumeItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    if (input.isPrimary) {
      this.repository.setPrimaryResume(userId, resumeId);
    }
    if (input.targetRole !== undefined) {
      this.repository.updateResumeTargetRole(userId, resumeId, input.targetRole);
    }
    return this.repository.listResumes(userId);
  }

  public deleteResume(
    actor: ProfileActor,
    resumeId: string,
    requestedUserId?: number
  ): ResumeItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    this.repository.deleteResume(userId, resumeId);
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Resume Deleted',
      `Removed resume version for user #${userId}.`
    );
    this.logger.info('Resume deleted', { userId, resumeId });
    return this.repository.listResumes(userId);
  }

  public resetResumes(actor: ProfileActor, requestedUserId?: number): ResumeItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    this.repository.resetResumes(userId);
    this.adminService.recordSecurityEvent(
      this.getActorLabel(actor),
      'Resumes Reset',
      `Reset stored resume versions for user #${userId}.`
    );
    return this.repository.listResumes(userId);
  }
}

