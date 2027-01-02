
import { model, Schema } from 'mongoose';

export type InterviewRoundType =
  | 'Technical'
  | 'HR / Culture'
  | 'Assessment'
  | 'Portfolio Review';

export type InterviewFormat =
  | 'Video'
  | 'In-person'
  | 'Take-home';

export type InterviewActionType =
  | 'join'
  | 'directions'
  | 'portal';

export type InterviewReminderLeadTime =
  | '1 hour before'
  | '2 hours before'
  | '1 day before'
  | '2 days before';

export interface InterviewRecord {
  _id: string;
  userId: number;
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
  createdAt: string;
  updatedAt: string;
}

const interviewSchema = new Schema<InterviewRecord>(
  {
    _id: { type: String, required: true },
    userId: { type: Number, required: true },
    applicationId: { type: String, required: true },

    company: { type: String, required: true },
    role: { type: String, required: true },
    locationOrMode: { type: String, required: true, default: 'Remote' },

    roundType: {
      type: String,
      required: true,
      enum: [
        'Technical',
        'HR / Culture',
        'Assessment',
        'Portfolio Review',
      ],
    },

    format: {
      type: String,
      required: true,
      enum: ['Video', 'In-person', 'Take-home'],
    },

    scheduledDate: { type: String, required: true },
    scheduledTime: { type: String, required: true },
    displayTime: { type: String, required: false, default: '' },
    countdownLabel: { type: String, required: true, default: 'Upcoming' },

    actionType: {
      type: String,
      required: true,
      enum: ['join', 'directions', 'portal'],
    },

    actionUrl: { type: String, required: false, default: '' },

    reminderLeadTime: {
      type: String,
      required: true,
      enum: [
        '1 hour before',
        '2 hours before',
        '1 day before',
        '2 days before',
      ],
      default: '2 hours before',
    },

    interviewerInfo: { type: String, required: false, default: '' },
    prepNotes: { type: String, required: false, default: '' },
    reminderEnabled: { type: Boolean, required: true, default: true },

    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  {
    collection: 'interviews',
    versionKey: false,
    timestamps: false,
  }
);

// Efficient user-specific interview listing and sorting.
interviewSchema.index({
  userId: 1,
  scheduledDate: 1,
  scheduledTime: 1,
});

// Application-specific interview lookup.
interviewSchema.index({
  userId: 1,
  applicationId: 1,
});

export const InterviewModel = model<InterviewRecord>(
  'Interview',
  interviewSchema
);
