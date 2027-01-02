
import { model, Schema } from 'mongoose';

export type ApplicationStatus =
  | 'Applied'
  | 'Shortlisted'
  | 'Interview'
  | 'Selected'
  | 'Rejected';

export interface ApplicationNoteRecord {
  id: string;
  text: string;
  createdLabel: string;
  sortOrder: number;
  createdAt: string;
}

export interface TimelineRecord {
  id: string;
  title: string;
  date: string;
  description: string;
  status: ApplicationStatus;
  sortOrder: number;
  createdAt: string;
}

export interface ChecklistRecord {
  id: string;
  text: string;
  completed: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface RecruiterRecord {
  name: string;
  role: string;
  email: string;
}

export interface ApplicationRecord {
  _id: string;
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
  notesList: ApplicationNoteRecord[];
  timeline: TimelineRecord[];
  attachedResumeId: string | null;
  recruiter?: RecruiterRecord;
  checklist: ChecklistRecord[];
  createdAt: string;
  updatedAt: string;
}

const noteSchema = new Schema<ApplicationNoteRecord>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    createdLabel: { type: String, required: true },
    sortOrder: { type: Number, required: true, default: 0 },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const timelineSchema = new Schema<TimelineRecord>(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    date: { type: String, required: true },
    description: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'],
    },
    sortOrder: { type: Number, required: true, default: 0 },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const checklistSchema = new Schema<ChecklistRecord>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    completed: { type: Boolean, required: true, default: false },
    sortOrder: { type: Number, required: true, default: 0 },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const recruiterSchema = new Schema<RecruiterRecord>(
  {
    name: { type: String, required: false, default: '' },
    role: { type: String, required: false, default: '' },
    email: { type: String, required: false, default: '' },
  },
  { _id: false }
);

const applicationSchema = new Schema<ApplicationRecord>(
  {
    _id: { type: String, required: true },
    userId: { type: Number, required: true },
    company: { type: String, required: true },
    role: { type: String, required: true },
    location: { type: String, required: true, default: 'Remote' },
    appliedDate: { type: String, required: true },
    followUpDate: { type: String, required: false, default: '' },
    status: {
      type: String,
      required: true,
      enum: ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'],
    },
    jobUrl: { type: String, required: false, default: '' },
    salaryRange: { type: String, required: false, default: '' },
    notes: { type: String, required: false, default: '' },
    notesList: { type: [noteSchema], default: [] },
    timeline: { type: [timelineSchema], default: [] },
    attachedResumeId: { type: String, default: null },
    recruiter: {
      type: recruiterSchema,
      default: undefined,
    },
    checklist: { type: [checklistSchema], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  {
    collection: 'applications',
    versionKey: false,
    timestamps: false,
  }
);

// Application listing and filtering indexes.
applicationSchema.index({ userId: 1, appliedDate: -1, createdAt: -1 });
applicationSchema.index({ userId: 1, status: 1 });
applicationSchema.index({ userId: 1, followUpDate: 1 });

export const ApplicationModel = model<ApplicationRecord>(
  'Application',
  applicationSchema
);
