
import { model, Schema } from 'mongoose';

// Individual education record
export interface EducationRecord {
  id: string;
  degree: string;
  institution: string;
  period: string;
  details: string;
  createdAt: string;
  updatedAt: string;
}

// Individual skill record
export interface SkillRecord {
  id: number;
  name: string;
  sortOrder: number;
}

// Group of related skills
export interface SkillGroupRecord {
  id: string;
  category: string;
  sortOrder: number;
  skills: SkillRecord[];
  createdAt: string;
  updatedAt: string;
}

// User profile and preferences
export interface UserProfileRecord {
  name: string;
  headline: string;
  location: string;
  inAppReminders: boolean;
  emailAlerts: boolean;
  defaultLeadTime: string;
  darkMode: boolean;
  updatedAt: string;
}

// Complete User document
export interface UserRecord {
  _id: number;
  email: string;
  passwordHash: string | null;
  salt: string | null;
  role: 'user';
  profile: UserProfileRecord;
  education: EducationRecord[];
  skillGroups: SkillGroupRecord[];
  createdAt: string;
  updatedAt: string;
}

// Education subdocument schema
const educationSchema = new Schema<EducationRecord>(
  {
    id: { type: String, required: true },
    degree: { type: String, required: true },
    institution: { type: String, required: true },
    period: { type: String, required: true, default: 'Present' },
    details: { type: String, required: true, default: '' },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { _id: false }
);

// Individual skill schema
const skillSchema = new Schema<SkillRecord>(
  {
    id: { type: Number, required: true },
    name: { type: String, required: true },
    sortOrder: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

// Skill group schema
const skillGroupSchema = new Schema<SkillGroupRecord>(
  {
    id: { type: String, required: true },
    category: { type: String, required: true },
    sortOrder: { type: Number, required: true, default: 0 },
    skills: { type: [skillSchema], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { _id: false }
);

// Embedded profile schema
const userProfileSchema = new Schema<UserProfileRecord>(
  {
    name: { type: String, required: true },
    headline: { type: String, required: true, default: '' },
    location: { type: String, required: true, default: '' },
    inAppReminders: { type: Boolean, required: true, default: true },
    emailAlerts: { type: Boolean, required: true, default: true },
    defaultLeadTime: {
      type: String,
      required: true,
      default: '24 hours before interview',
    },
    darkMode: { type: Boolean, required: true, default: false },
    updatedAt: { type: String, required: true },
  },
  { _id: false }
);

// Main User schema
const userSchema = new Schema<UserRecord>(
  {
    _id: { type: Number, required: true },
    email: { type: String, required: true },
    passwordHash: { type: String, default: null },
    salt: { type: String, default: null },
    role: {
      type: String,
      required: true,
      enum: ['user'],
      default: 'user',
    },
    profile: {
      type: userProfileSchema,
      required: true,
    },
    education: {
      type: [educationSchema],
      default: [],
    },
    skillGroups: {
      type: [skillGroupSchema],
      default: [],
    },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  {
    collection: 'users',
    versionKey: false,
    timestamps: false,
  }
);

// Explicit unique email index
userSchema.index({ email: 1 }, { unique: true });

export const UserModel = model<UserRecord>('User', userSchema);
