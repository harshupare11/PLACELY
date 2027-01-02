
import { model, Schema } from 'mongoose';

export interface ResumeRecord {
  _id: string;
  userId: number;
  fileName: string;
  targetRole: string;
  fileSizeLabel: string;
  isPrimary: boolean;
  dataUrl: string | null;
  uploadedAtLabel: string;
  createdAt: string;
  updatedAt: string;
}

const resumeSchema = new Schema<ResumeRecord>(
  {
    _id: { type: String, required: true },

    userId: {
      type: Number,
      required: true,
      index: true,
    },

    fileName: {
      type: String,
      required: true,
    },

    targetRole: {
      type: String,
      required: true,
      default: 'Targeted resume version',
    },

    fileSizeLabel: {
      type: String,
      required: false,
      default: '',
    },

    isPrimary: {
      type: Boolean,
      required: true,
      default: false,
    },

    // Stores uploaded file data as a Data URL.
    // Existing records can safely retain null.
    dataUrl: {
      type: String,
      default: null,
    },

    uploadedAtLabel: {
      type: String,
      required: true,
      default: 'Uploaded just now',
    },

    createdAt: {
      type: String,
      required: true,
    },

    updatedAt: {
      type: String,
      required: true,
    },
  },
  {
    collection: 'resumes',
    versionKey: false,
    timestamps: false,
  }
);

// Efficient user-specific resume listing.
resumeSchema.index({
  userId: 1,
  createdAt: -1,
});

export const ResumeModel = model<ResumeRecord>(
  'Resume',
  resumeSchema
);
