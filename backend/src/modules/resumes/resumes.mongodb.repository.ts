import crypto from 'node:crypto';
import { NotFoundError } from '../../common/errors.js';
import { ApplicationModel } from '../../database/models/application.model.js';
import { ResumeModel, type ResumeRecord } from '../../database/models/resume.model.js';
import type { CreateResumeInput, ResumeContentDto, ResumeItemDto } from './resumes.types.js';

function mapResume(doc: ResumeRecord): ResumeItemDto {
  return {
    id: doc._id,
    fileName: doc.fileName,
    uploadedAt: doc.uploadedAtLabel,
    fileSizeLabel: doc.fileSizeLabel,
    targetRole: doc.targetRole,
    isPrimary: Boolean(doc.isPrimary),
    hasFile: doc.dataUrl !== null && doc.dataUrl.length > 0,
    createdAt: doc.createdAt,
  };
}

export class ResumesMongoRepository {
  public async listResumes(userId: number): Promise<ResumeItemDto[]> {
    const docs = await ResumeModel.find({ userId })
      .sort({ isPrimary: -1, createdAt: -1, _id: -1 })
      .lean<ResumeRecord[]>();
    return docs.map(mapResume);
  }

  public async countResumes(userId: number): Promise<number> {
    return ResumeModel.countDocuments({ userId });
  }

  private async getResumeDoc(userId: number, resumeId: string): Promise<ResumeRecord> {
    const doc = await ResumeModel.findOne({
      _id: resumeId,
      userId,
    }).lean<ResumeRecord | null>();

    if (!doc) {
      throw new NotFoundError('Resume not found.');
    }

    return doc;
  }

  public async getResumeContent(
    userId: number,
    resumeId: string
  ): Promise<ResumeContentDto> {
    const doc = await this.getResumeDoc(userId, resumeId);
    return {
      id: doc._id,
      fileName: doc.fileName,
      dataUrl: doc.dataUrl,
    };
  }

  public async createResume(
    userId: number,
    input: CreateResumeInput
  ): Promise<ResumeItemDto> {
    const id = `res-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const isFirstResume = (await this.countResumes(userId)) === 0;

    const created = await ResumeModel.create({
      _id: id,
      userId,
      fileName: input.fileName,
      targetRole: input.targetRole ?? 'Targeted resume version',
      fileSizeLabel: input.fileSizeLabel ?? '',
      isPrimary: isFirstResume,
      dataUrl: input.dataUrl ?? null,
      uploadedAtLabel: 'Uploaded just now',
      createdAt: now,
      updatedAt: now,
    });

    return mapResume(created.toObject());
  }

  public async setPrimaryResume(userId: number, resumeId: string): Promise<void> {
    const existing = await ResumeModel.findOne({
      _id: resumeId,
      userId,
    })
      .select('_id')
      .lean();

    if (!existing) {
      throw new NotFoundError('Resume not found.');
    }

    const now = new Date().toISOString();
    await ResumeModel.updateMany({ userId }, { $set: { isPrimary: false } });
    await ResumeModel.updateOne(
      { _id: resumeId, userId },
      { $set: { isPrimary: true, updatedAt: now } }
    );
  }

  public async updateResumeTargetRole(
    userId: number,
    resumeId: string,
    targetRole: string
  ): Promise<void> {
    const result = await ResumeModel.updateOne(
      { _id: resumeId, userId },
      { $set: { targetRole, updatedAt: new Date().toISOString() } },
      { runValidators: true }
    );

    if (result.matchedCount === 0) {
      throw new NotFoundError('Resume not found.');
    }
  }

  public async deleteResume(userId: number, resumeId: string): Promise<void> {
    const deleted = await ResumeModel.findOneAndDelete({
      _id: resumeId,
      userId,
    }).lean<ResumeRecord | null>();

    if (!deleted) {
      throw new NotFoundError('Resume not found.');
    }

    // Preserve Module 3 integrity: detach the removed resume from applications.
    await ApplicationModel.updateMany(
      { userId, attachedResumeId: resumeId },
      { $set: { attachedResumeId: null } }
    );

    // Always keep exactly one primary resume when any remain.
    const hasPrimary = await ResumeModel.exists({ userId, isPrimary: true });
    if (!hasPrimary) {
      const fallback = await ResumeModel.findOne({ userId })
        .sort({ createdAt: -1, _id: -1 })
        .select('_id')
        .lean<{ _id: string } | null>();

      if (fallback) {
        await ResumeModel.updateOne(
          { _id: fallback._id, userId },
          { $set: { isPrimary: true, updatedAt: new Date().toISOString() } }
        );
      }
    }
  }

  public async resetResumes(userId: number): Promise<void> {
    await ResumeModel.deleteMany({ userId });

    if (userId === 1) {
      await ResumeModel.insertMany([
        {
          _id: 'res-1',
          userId: 1,
          fileName: 'Software Engineer Resume 2026.pdf',
          targetRole: 'Targeted for Full-Stack Roles',
          fileSizeLabel: '2.4 MB',
          isPrimary: true,
          dataUrl: null,
          uploadedAtLabel: 'Uploaded 2 days ago',
          createdAt: '2026-12-15T12:00:00.000Z',
          updatedAt: '2026-12-15T12:00:00.000Z',
        },
        {
          _id: 'res-2',
          userId: 1,
          fileName: 'Frontend Architect CV v4.pdf',
          targetRole: 'Targeted for UI/UX & Frontend',
          fileSizeLabel: '1.8 MB',
          isPrimary: false,
          dataUrl: null,
          uploadedAtLabel: 'Uploaded 3 weeks ago',
          createdAt: '2026-11-26T12:00:00.000Z',
          updatedAt: '2026-11-26T12:00:00.000Z',
        },
        {
          _id: 'res-3',
          userId: 1,
          fileName: 'General Tech Resume 2025.pdf',
          targetRole: 'Standard fallback version',
          fileSizeLabel: '2.1 MB',
          isPrimary: false,
          dataUrl: null,
          uploadedAtLabel: 'Uploaded 2 months ago',
          createdAt: '2026-10-17T12:00:00.000Z',
          updatedAt: '2026-10-17T12:00:00.000Z',
        },
      ]);
    }
  }
}
