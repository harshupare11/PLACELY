import crypto from 'node:crypto';
import { NotFoundError } from '../../common/errors.js';
import {
  InterviewModel,
  type InterviewActionType,
  type InterviewFormat,
  type InterviewRecord,
  type InterviewReminderLeadTime,
  type InterviewRoundType,
} from '../../database/models/interview.model.js';
import type { InterviewDto } from './interviews.types.js';

export interface InterviewUpsertRecord {
  applicationId: string;
  company: string;
  role: string;
  locationOrMode: string;
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string;
  scheduledTime: string;
  displayTime: string;
  countdownLabel: string;
  actionType: InterviewActionType;
  actionUrl: string;
  reminderLeadTime: InterviewReminderLeadTime;
  interviewerInfo: string;
  prepNotes: string;
  reminderEnabled: boolean;
}

function mapInterview(doc: InterviewRecord): InterviewDto {
  return {
    id: doc._id,
    applicationId: doc.applicationId,
    company: doc.company,
    role: doc.role,
    locationOrMode: doc.locationOrMode,
    roundType: doc.roundType,
    format: doc.format,
    scheduledDate: doc.scheduledDate,
    scheduledTime: doc.scheduledTime,
    displayTime: doc.displayTime,
    countdownLabel: doc.countdownLabel,
    actionType: doc.actionType,
    actionUrl: doc.actionUrl,
    reminderLeadTime: doc.reminderLeadTime,
    interviewerInfo: doc.interviewerInfo,
    prepNotes: doc.prepNotes,
    reminderEnabled: Boolean(doc.reminderEnabled),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class InterviewsMongoRepository {
  public async listInterviews(userId: number): Promise<InterviewDto[]> {
    const docs = await InterviewModel.find({ userId })
      .sort({ scheduledDate: 1, scheduledTime: 1, createdAt: 1 })
      .lean<InterviewRecord[]>();
    return docs.map(mapInterview);
  }

  public async getInterviewById(
    userId: number,
    interviewId: string
  ): Promise<InterviewDto> {
    const doc = await InterviewModel.findOne({
      _id: interviewId,
      userId,
    }).lean<InterviewRecord | null>();

    if (!doc) {
      throw new NotFoundError('Interview not found.');
    }

    return mapInterview(doc);
  }

  public async createInterview(
    userId: number,
    record: InterviewUpsertRecord
  ): Promise<InterviewDto> {
    const id = `int-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const created = await InterviewModel.create({
      _id: id,
      userId,
      applicationId: record.applicationId,
      company: record.company,
      role: record.role,
      locationOrMode: record.locationOrMode,
      roundType: record.roundType,
      format: record.format,
      scheduledDate: record.scheduledDate,
      scheduledTime: record.scheduledTime,
      displayTime: record.displayTime,
      countdownLabel: record.countdownLabel,
      actionType: record.actionType,
      actionUrl: record.actionUrl,
      reminderLeadTime: record.reminderLeadTime,
      interviewerInfo: record.interviewerInfo,
      prepNotes: record.prepNotes,
      reminderEnabled: record.reminderEnabled,
      createdAt: now,
      updatedAt: now,
    });

    return mapInterview(created.toObject());
  }

  public async updateInterview(
    userId: number,
    interviewId: string,
    record: InterviewUpsertRecord
  ): Promise<InterviewDto> {
    const updated = await InterviewModel.findOneAndUpdate(
      { _id: interviewId, userId },
      {
        $set: {
          applicationId: record.applicationId,
          company: record.company,
          role: record.role,
          locationOrMode: record.locationOrMode,
          roundType: record.roundType,
          format: record.format,
          scheduledDate: record.scheduledDate,
          scheduledTime: record.scheduledTime,
          displayTime: record.displayTime,
          countdownLabel: record.countdownLabel,
          actionType: record.actionType,
          actionUrl: record.actionUrl,
          reminderLeadTime: record.reminderLeadTime,
          interviewerInfo: record.interviewerInfo,
          prepNotes: record.prepNotes,
          reminderEnabled: record.reminderEnabled,
          updatedAt: new Date().toISOString(),
        },
      },
      { returnDocument: 'after', runValidators: true }
    ).lean<InterviewRecord | null>();

    if (!updated) {
      throw new NotFoundError('Interview not found.');
    }

    return mapInterview(updated);
  }

  public async deleteInterview(
    userId: number,
    interviewId: string
  ): Promise<{ id: string }> {
    const deleted = await InterviewModel.findOneAndDelete({
      _id: interviewId,
      userId,
    }).lean<InterviewRecord | null>();

    if (!deleted) {
      throw new NotFoundError('Interview not found.');
    }

    return { id: deleted._id };
  }

  public async resetInterviews(userId: number): Promise<void> {
    await InterviewModel.deleteMany({ userId });

    if (userId === 1) {
      const seedTimestamp = '2026-12-10T12:00:00.000Z';
      const seeds: InterviewRecord[] = [
        {
          _id: 'int-1',
          userId: 1,
          applicationId: 'app-1',
          company: 'TechCorp Global',
          role: 'Senior Frontend Engineer',
          locationOrMode: 'Remote',
          roundType: 'Technical',
          format: 'Video',
          scheduledDate: '2026-12-17',
          scheduledTime: '14:30',
          displayTime: 'Today, 2:30 PM',
          countdownLabel: 'Starts in 2h 15m',
          actionType: 'join',
          actionUrl: 'https://meet.google.com/abc-defg-hij',
          reminderLeadTime: '2 hours before',
          interviewerInfo:
            'Interviewer: David Chen (Staff Eng). Focus on system design and React performance.',
          prepNotes:
            'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
          reminderEnabled: true,
          createdAt: seedTimestamp,
          updatedAt: seedTimestamp,
        },
        {
          _id: 'int-2',
          userId: 1,
          applicationId: 'app-10',
          company: 'Nexus Labs',
          role: 'Product UI Designer',
          locationOrMode: 'San Francisco, CA',
          roundType: 'Portfolio Review',
          format: 'Video',
          scheduledDate: '2026-12-18',
          scheduledTime: '10:00',
          displayTime: 'Tomorrow, 10:00 AM',
          countdownLabel: 'In 1 day',
          actionType: 'join',
          actionUrl: 'https://meet.google.com/nexus-portfolio',
          reminderLeadTime: '2 hours before',
          interviewerInfo:
            'Interviewer: Elena Vance (Principal Designer). Walkthrough of 2 end-to-end product case studies.',
          prepNotes:
            'Highlight accessibility improvements, token system rollout, and measurable conversion uplift from checkout redesign.',
          reminderEnabled: true,
          createdAt: seedTimestamp,
          updatedAt: seedTimestamp,
        },
        {
          _id: 'int-3',
          userId: 1,
          applicationId: 'app-2',
          company: 'Stripe',
          role: 'Senior Frontend Engineer',
          locationOrMode: 'Remote',
          roundType: 'Technical',
          format: 'Video',
          scheduledDate: '2026-12-18',
          scheduledTime: '14:00',
          displayTime: 'Tomorrow, 2:00 PM',
          countdownLabel: 'In 24 hours',
          actionType: 'join',
          actionUrl: 'https://meet.google.com/stripe-tech-room',
          reminderLeadTime: '2 hours before',
          interviewerInfo:
            'Interviewer: Sarah Jenkins (Engineering Manager). Focus on system design and React performance.',
          prepNotes:
            'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
          reminderEnabled: true,
          createdAt: seedTimestamp,
          updatedAt: seedTimestamp,
        },
        {
          _id: 'int-4',
          userId: 1,
          applicationId: 'app-8',
          company: 'Linear',
          role: 'Product Designer',
          locationOrMode: 'San Francisco, CA',
          roundType: 'HR / Culture',
          format: 'In-person',
          scheduledDate: '2026-12-20',
          scheduledTime: '10:30',
          displayTime: 'Dec 20, 10:30 AM',
          countdownLabel: 'In 3 days',
          actionType: 'directions',
          actionUrl: 'https://maps.google.com/?q=500+Howard+St+San+Francisco',
          reminderLeadTime: '1 day before',
          interviewerInfo:
            'Location: 500 Howard St, Suite 400. Bring photo ID and portfolio device.',
          prepNotes:
            'Highlight user research methods, design system scalability, and cross-functional collaboration stories.',
          reminderEnabled: true,
          createdAt: seedTimestamp,
          updatedAt: seedTimestamp,
        },
        {
          _id: 'int-5',
          userId: 1,
          applicationId: 'app-9',
          company: 'Vercel',
          role: 'Full Stack Developer',
          locationOrMode: 'Hybrid',
          roundType: 'Assessment',
          format: 'Take-home',
          scheduledDate: '2026-12-24',
          scheduledTime: '17:00',
          displayTime: 'Dec 24, 5:00 PM',
          countdownLabel: 'Due in 7 days',
          actionType: 'portal',
          actionUrl: 'https://vercel.com/careers',
          reminderLeadTime: '2 days before',
          interviewerInfo:
            'Scope: Build a real-time collaborative document editor using Next.js & WebSockets.',
          prepNotes:
            'Set up boilerplate repo with Tailwind and Jest. Plan out state management logic for offline sync prior to starting the timer.',
          reminderEnabled: true,
          createdAt: seedTimestamp,
          updatedAt: seedTimestamp,
        },
      ];

      await InterviewModel.insertMany(seeds);
    }
  }
}
