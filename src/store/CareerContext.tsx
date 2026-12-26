import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiClientError } from '../services/apiClient';
import {
  applicationsApi,
  type ListApplicationsParams,
  type ListApplicationsResponse,
  type PipelineStats,
} from '../services/applicationsApi';
import { profileApi } from '../services/profileApi';
import {
  ActivityItem,
  Application,
  ApplicationStatus,
  AuthUser,
  EducationItem,
  Interview,
  NavTab,
  NotificationItem,
  ResumeItem,
  SkillGroup,
  SupportRequestItem,
  UserSettings,
} from '../types/career';
import { useAdminAuth } from './AdminAuthContext';

const STORAGE_KEY = 'career_hub_workspace_v1';

interface CareerState {
  applications: Application[];
  interviews: Interview[];
  resumes: ResumeItem[];
  education: EducationItem[];
  skillGroups: SkillGroup[];
  activities: ActivityItem[];
  settings: UserSettings;
  notifications: NotificationItem[];
}

const INITIAL_RESUMES: ResumeItem[] = [
  {
    id: 'res-1',
    fileName: 'Software Engineer Resume 2026.pdf',
    uploadedAt: 'Uploaded 2 days ago',
    fileSizeLabel: '2.4 MB',
    targetRole: 'Targeted for Full-Stack Roles',
    isPrimary: true,
  },
  {
    id: 'res-2',
    fileName: 'Frontend Architect CV v4.pdf',
    uploadedAt: 'Uploaded 3 weeks ago',
    fileSizeLabel: '1.8 MB',
    targetRole: 'Targeted for UI/UX & Frontend',
    isPrimary: false,
  },
  {
    id: 'res-3',
    fileName: 'General Tech Resume 2025.pdf',
    uploadedAt: 'Uploaded 2 months ago',
    fileSizeLabel: '2.1 MB',
    targetRole: 'Standard fallback version',
    isPrimary: false,
  },
];

const INITIAL_APPLICATIONS: Application[] = [
  {
    id: 'app-1',
    company: 'TechCorp Global',
    role: 'Senior Frontend Engineer',
    location: 'San Francisco, CA (Remote)',
    appliedDate: '2026-12-01',
    followUpDate: '2026-12-20',
    status: 'Interview',
    jobUrl: 'https://careers.techcorpglobal.example/senior-frontend',
    salaryRange: '$160k - $195k + Equity',
    notes:
      'Spoke with Sarah (Recruiter). Emphasized React performance optimization experience and design systems familiarity.',
    notesList: [
      {
        id: 'n-1',
        text: 'Spoke with Sarah (Recruiter) on Dec 6. Emphasized React performance optimization experience and design systems familiarity.',
        createdAt: 'Dec 6',
      },
      {
        id: 'n-2',
        text: 'Team uses Next.js, Tailwind, and GraphQL extensively. Mentioned open-source component library during the call.',
        createdAt: 'Dec 8',
      },
      {
        id: 'n-3',
        text: 'Next round focuses heavily on live coding architecture and state management patterns.',
        createdAt: 'Dec 12',
      },
    ],
    timeline: [
      {
        id: 'tl-1',
        title: 'Application Submitted',
        date: 'Dec 1, 2026',
        description: 'Applied via TechCorp Careers portal using Software Engineer Resume 2026.pdf',
        status: 'Applied',
      },
      {
        id: 'tl-2',
        title: 'Shortlisted',
        date: 'Dec 6, 2026',
        description: 'Recruiter reach out via email. Initial screening call completed successfully.',
        status: 'Shortlisted',
      },
      {
        id: 'tl-3',
        title: 'Interview Stage',
        date: 'Dec 14, 2026',
        description:
          'Technical deep dive and system design presentation scheduled with engineering leads.',
        status: 'Interview',
      },
    ],
    attachedResumeId: 'res-1',
    recruiter: {
      name: 'Sarah Jenkins',
      role: 'Recruiter',
      email: 'sarah.jenkins@techcorpglobal.example',
    },
    checklist: [
      { id: 'c-1', text: 'Review TechCorp design system docs', completed: true },
      { id: 'c-2', text: 'Prepare architecture case study slides', completed: false },
      { id: 'c-3', text: 'Prepare 3 questions for David', completed: false },
    ],
  },
  {
    id: 'app-2',
    company: 'Stripe',
    role: 'Product Designer',
    location: 'Remote',
    appliedDate: '2026-11-28',
    followUpDate: '2026-12-21',
    status: 'Interview',
    jobUrl: 'https://stripe.com/jobs/product-designer',
    salaryRange: '$155k - $185k',
    notes: 'Portfolio review focused on fintech checkout flows and design token architecture.',
    notesList: [
      {
        id: 'n-2-1',
        text: 'Completed hiring manager screen with positive feedback on systems thinking.',
        createdAt: 'Dec 4',
      },
    ],
    timeline: [
      {
        id: 'tl-2-1',
        title: 'Application Submitted',
        date: 'Nov 28, 2026',
        description: 'Submitted application with Frontend Architect CV v4.pdf',
        status: 'Applied',
      },
      {
        id: 'tl-2-2',
        title: 'Shortlisted',
        date: 'Dec 3, 2026',
        description: 'Portfolio selected for hiring manager review.',
        status: 'Shortlisted',
      },
      {
        id: 'tl-2-3',
        title: 'Interview Stage',
        date: 'Dec 15, 2026',
        description: 'Technical & frontend architecture video round scheduled.',
        status: 'Interview',
      },
    ],
    attachedResumeId: 'res-2',
    recruiter: {
      name: 'Marcus Reid',
      role: 'Design Recruiter',
      email: 'mreid@stripe.example',
    },
    checklist: [
      { id: 'c-2-1', text: 'Review fiber architecture and virtualization notes', completed: true },
      { id: 'c-2-2', text: 'Prepare micro-frontend migration questions', completed: true },
    ],
  },
  {
    id: 'app-3',
    company: 'Google',
    role: 'Senior Frontend Engineer',
    location: 'Mountain View, CA',
    appliedDate: '2026-12-10',
    followUpDate: '2026-12-24',
    status: 'Applied',
    jobUrl: 'https://careers.google.com/jobs/results',
    salaryRange: '$175k - $215k',
    notes: 'Referred by former colleague on the Workspace UI team.',
    notesList: [
      {
        id: 'n-3-1',
        text: 'Referral confirmation email received. Waiting on recruiter outreach.',
        createdAt: 'Dec 10',
      },
    ],
    timeline: [
      {
        id: 'tl-3-1',
        title: 'Application Submitted',
        date: 'Dec 10, 2026',
        description: 'Submitted via employee referral link.',
        status: 'Applied',
      },
    ],
    attachedResumeId: 'res-1',
    checklist: [
      { id: 'c-3-1', text: 'Brush up on DOM rendering and accessibility patterns', completed: false },
    ],
  },
  {
    id: 'app-4',
    company: 'Figma',
    role: 'UX Researcher',
    location: 'San Francisco, CA',
    appliedDate: '2026-11-22',
    followUpDate: '2026-12-22',
    status: 'Shortlisted',
    jobUrl: 'https://figma.com/careers',
    salaryRange: '$145k - $170k',
    notes: 'Case study submitted alongside research portfolio.',
    notesList: [
      {
        id: 'n-4-1',
        text: 'Recruiter confirmed hiring team is reviewing qualitative study deck.',
        createdAt: 'Dec 2',
      },
    ],
    timeline: [
      {
        id: 'tl-4-1',
        title: 'Application Submitted',
        date: 'Nov 22, 2026',
        description: 'Applied directly through Figma career portal.',
        status: 'Applied',
      },
      {
        id: 'tl-4-2',
        title: 'Shortlisted',
        date: 'Dec 2, 2026',
        description: 'Moved to hiring lead review queue.',
        status: 'Shortlisted',
      },
    ],
    attachedResumeId: 'res-2',
    checklist: [{ id: 'c-4-1', text: 'Summarize usability testing metrics', completed: true }],
  },
  {
    id: 'app-5',
    company: 'Apple',
    role: 'iOS Developer',
    location: 'Cupertino, CA',
    appliedDate: '2026-10-30',
    followUpDate: '',
    status: 'Selected',
    jobUrl: 'https://jobs.apple.com',
    salaryRange: '$170k - $205k',
    notes: 'Final offer package received; reviewing equity vesting schedule.',
    notesList: [
      {
        id: 'n-5-1',
        text: 'Verbal offer extended by engineering director.',
        createdAt: 'Dec 11',
      },
    ],
    timeline: [
      {
        id: 'tl-5-1',
        title: 'Application Submitted',
        date: 'Oct 30, 2026',
        description: 'Applied to Consumer Apps division.',
        status: 'Applied',
      },
      {
        id: 'tl-5-2',
        title: 'Interview Stage',
        date: 'Nov 18, 2026',
        description: 'Completed 4-round virtual onsite.',
        status: 'Interview',
      },
      {
        id: 'tl-5-3',
        title: 'Offer Received',
        date: 'Dec 11, 2026',
        description: 'Selected for role; offer letter delivered.',
        status: 'Selected',
      },
    ],
    attachedResumeId: 'res-1',
    checklist: [{ id: 'c-5-1', text: 'Compare compensation breakdown', completed: true }],
  },
  {
    id: 'app-6',
    company: 'Microsoft',
    role: 'Cloud Architect',
    location: 'Redmond, WA',
    appliedDate: '2026-10-15',
    followUpDate: '',
    status: 'Rejected',
    jobUrl: 'https://careers.microsoft.com',
    salaryRange: '$165k - $195k',
    notes: 'Role closed after team headcount shift.',
    notesList: [],
    timeline: [
      {
        id: 'tl-6-1',
        title: 'Application Submitted',
        date: 'Oct 15, 2026',
        description: 'Applied for Azure Core team.',
        status: 'Applied',
      },
      {
        id: 'tl-6-2',
        title: 'Application Closed',
        date: 'Nov 5, 2026',
        description: 'Position filled internally.',
        status: 'Rejected',
      },
    ],
    attachedResumeId: 'res-3',
    checklist: [],
  },
  {
    id: 'app-7',
    company: 'Stellar Technologies',
    role: 'Staff UI Engineer',
    location: 'New York, NY (Hybrid)',
    appliedDate: '2026-11-08',
    followUpDate: '',
    status: 'Selected',
    jobUrl: 'https://stellartech.example/careers',
    salaryRange: '$180k - $210k',
    notes: 'Received official offer letter 2 hours ago!',
    notesList: [
      {
        id: 'n-7-1',
        text: 'Recruiter sent written offer packet with signing bonus.',
        createdAt: 'Today',
      },
    ],
    timeline: [
      {
        id: 'tl-7-1',
        title: 'Application Submitted',
        date: 'Nov 8, 2026',
        description: 'Applied with Software Engineer Resume 2026.pdf',
        status: 'Applied',
      },
      {
        id: 'tl-7-2',
        title: 'Offer Received',
        date: 'Dec 17, 2026',
        description: 'Selected after executive architecture review.',
        status: 'Selected',
      },
    ],
    attachedResumeId: 'res-1',
    checklist: [{ id: 'c-7-1', text: 'Schedule offer review call', completed: true }],
  },
  {
    id: 'app-8',
    company: 'Linear',
    role: 'Product Designer',
    location: 'San Francisco, CA',
    appliedDate: '2026-11-26',
    followUpDate: '2026-12-23',
    status: 'Interview',
    jobUrl: 'https://linear.app/careers',
    salaryRange: '$150k - $180k',
    notes: 'In-person HR & culture session at Howard St.',
    notesList: [],
    timeline: [
      {
        id: 'tl-8-1',
        title: 'Application Submitted',
        date: 'Nov 26, 2026',
        description: 'Applied via Linear jobs page.',
        status: 'Applied',
      },
      {
        id: 'tl-8-2',
        title: 'Interview Stage',
        date: 'Dec 13, 2026',
        description: 'Culture & product craft interview scheduled.',
        status: 'Interview',
      },
    ],
    attachedResumeId: 'res-2',
    checklist: [
      { id: 'c-8-1', text: 'Bring photo ID and portfolio device', completed: true },
    ],
  },
  {
    id: 'app-9',
    company: 'Vercel',
    role: 'Full Stack Developer',
    location: 'Hybrid',
    appliedDate: '2026-12-03',
    followUpDate: '2026-12-24',
    status: 'Interview',
    jobUrl: 'https://vercel.com/careers',
    salaryRange: '$160k - $190k',
    notes: 'Take-home real-time collaborative document editor assessment in progress.',
    notesList: [],
    timeline: [
      {
        id: 'tl-9-1',
        title: 'Application Submitted',
        date: 'Dec 3, 2026',
        description: 'Applied for DX Platform team.',
        status: 'Applied',
      },
      {
        id: 'tl-9-2',
        title: 'Take-Home Assessment',
        date: 'Dec 15, 2026',
        description: 'Received collaborative editor take-home prompt.',
        status: 'Interview',
      },
    ],
    attachedResumeId: 'res-1',
    checklist: [
      { id: 'c-9-1', text: 'Set up boilerplate repo with Tailwind and tests', completed: true },
      { id: 'c-9-2', text: 'Implement WebSocket sync state layer', completed: false },
    ],
  },
  {
    id: 'app-10',
    company: 'Nexus Labs',
    role: 'Product UI Designer',
    location: 'San Francisco, CA',
    appliedDate: '2026-11-30',
    followUpDate: '2026-12-18',
    status: 'Interview',
    jobUrl: 'https://nexuslabs.example/jobs',
    salaryRange: '$145k - $175k',
    notes: 'Portfolio review scheduled for tomorrow at 10:00 AM.',
    notesList: [],
    timeline: [
      {
        id: 'tl-10-1',
        title: 'Application Submitted',
        date: 'Nov 30, 2026',
        description: 'Applied with Frontend Architect CV v4.pdf',
        status: 'Applied',
      },
      {
        id: 'tl-10-2',
        title: 'Portfolio Review',
        date: 'Dec 16, 2026',
        description: 'Panel portfolio walkthrough confirmed.',
        status: 'Interview',
      },
    ],
    attachedResumeId: 'res-2',
    checklist: [{ id: 'c-10-1', text: 'Update Figma prototype links', completed: true }],
  },
  {
    id: 'app-11',
    company: 'Apex Innovations',
    role: 'Full Stack Lead',
    location: 'Austin, TX (Remote)',
    appliedDate: '2026-12-14',
    followUpDate: '2026-12-28',
    status: 'Applied',
    jobUrl: 'https://apexinnovations.example/careers',
    salaryRange: '$165k - $195k',
    notes: 'Submitted tailored cover note highlighting cloud architecture experience.',
    notesList: [],
    timeline: [
      {
        id: 'tl-11-1',
        title: 'Application Submitted',
        date: 'Dec 14, 2026',
        description: 'Submitted application via company portal.',
        status: 'Applied',
      },
    ],
    attachedResumeId: 'res-1',
    checklist: [],
  },
  {
    id: 'app-12',
    company: 'Notion',
    role: 'Design Systems Engineer',
    location: 'San Francisco, CA',
    appliedDate: '2026-12-05',
    followUpDate: '2026-12-22',
    status: 'Shortlisted',
    jobUrl: 'https://notion.so/careers',
    salaryRange: '$160k - $190k',
    notes: 'Recruiter screen passed; awaiting technical scheduling link.',
    notesList: [],
    timeline: [
      {
        id: 'tl-12-1',
        title: 'Application Submitted',
        date: 'Dec 5, 2026',
        description: 'Applied directly.',
        status: 'Applied',
      },
      {
        id: 'tl-12-2',
        title: 'Shortlisted',
        date: 'Dec 11, 2026',
        description: 'Moved to technical screen queue.',
        status: 'Shortlisted',
      },
    ],
    attachedResumeId: 'res-2',
    checklist: [],
  },
];

const INITIAL_INTERVIEWS: Interview[] = [
  {
    id: 'int-1',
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
    interviewerInfo: 'Interviewer: David Chen (Staff Eng). Focus on system design and React performance.',
    prepNotes:
      'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
    reminderEnabled: true,
  },
  {
    id: 'int-2',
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
    interviewerInfo: 'Interviewer: Elena Vance (Principal Designer). Walkthrough of 2 end-to-end product case studies.',
    prepNotes:
      'Highlight accessibility improvements, token system rollout, and measurable conversion uplift from checkout redesign.',
    reminderEnabled: true,
  },
  {
    id: 'int-3',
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
    interviewerInfo: 'Interviewer: Sarah Jenkins (Engineering Manager). Focus on system design and React performance.',
    prepNotes:
      'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
    reminderEnabled: true,
  },
  {
    id: 'int-4',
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
    interviewerInfo: 'Location: 500 Howard St, Suite 400. Bring photo ID and portfolio device.',
    prepNotes:
      'Highlight user research methods, design system scalability, and cross-functional collaboration stories.',
    reminderEnabled: true,
  },
  {
    id: 'int-5',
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
    interviewerInfo: 'Scope: Build a real-time collaborative document editor using Next.js & WebSockets.',
    prepNotes:
      'Set up boilerplate repo with Tailwind and Jest. Plan out state management logic for offline sync prior to starting the timer.',
    reminderEnabled: true,
  },
];

const INITIAL_EDUCATION: EducationItem[] = [
  {
    id: 'edu-1',
    degree: 'B.S. in Computer Science',
    institution: 'Stanford University',
    period: '2018 - 2022',
    details: 'GPA: 3.84 / 4.0 • Focus on Distributed Systems & Human-Computer Interaction',
  },
  {
    id: 'edu-2',
    degree: 'Full-Stack Web Development Bootcamp',
    institution: 'App Academy',
    period: '2022',
    details: 'Immersive 1000-hour software engineering program.',
  },
];

const INITIAL_SKILLS: SkillGroup[] = [
  {
    id: 'sg-1',
    category: 'Frontend Engineering',
    skills: ['React / Next.js', 'TypeScript', 'Tailwind CSS', 'HTML5 / CSS3'],
  },
  {
    id: 'sg-2',
    category: 'Backend & Cloud',
    skills: ['Node.js', 'Python / FastAPI', 'PostgreSQL', 'AWS Lambda'],
  },
  {
    id: 'sg-3',
    category: 'Tools & Methodologies',
    skills: ['Git / GitHub Actions', 'Docker', 'Agile / Scrum'],
  },
];

const INITIAL_ACTIVITIES: ActivityItem[] = [
  {
    id: 'act-1',
    type: 'offer',
    prefixText: 'Received job offer from ',
    highlightText: 'Stellar Technologies',
    suffixText: '.',
    timestampLabel: '2 hours ago',
    createdAt: Date.now() - 2 * 3600 * 1000,
  },
  {
    id: 'act-2',
    type: 'interview',
    prefixText: 'Scheduled interview for ',
    highlightText: 'TechCorp Global',
    suffixText: '.',
    timestampLabel: 'Yesterday',
    createdAt: Date.now() - 24 * 3600 * 1000,
  },
  {
    id: 'act-3',
    type: 'applied',
    prefixText: 'Applied to ',
    highlightText: 'Apex Innovations',
    suffixText: ' as Full Stack Lead.',
    timestampLabel: '3 days ago',
    createdAt: Date.now() - 3 * 24 * 3600 * 1000,
  },
  {
    id: 'act-4',
    type: 'resume',
    prefixText: 'Updated master resume v4.2 with cloud certs.',
    highlightText: '',
    suffixText: '',
    timestampLabel: '4 days ago',
    createdAt: Date.now() - 4 * 24 * 3600 * 1000,
  },
];

const INITIAL_SETTINGS: UserSettings = {
  name: 'Alex Morgan',
  email: 'alex.m@example.com',
  accountTier: 'Pro Account',
  headline: 'Senior Frontend & Product Engineer',
  location: 'San Francisco, CA',
  inAppReminders: true,
  emailAlerts: true,
  defaultLeadTime: '24 hours before interview',
  darkMode: false,
};

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Interview today at 2:30 PM',
    detail: 'TechCorp Global — Technical Round with David Chen',
    timeLabel: '2h 15m away',
    read: false,
    targetTab: 'interviews',
  },
  {
    id: 'notif-2',
    title: 'Offer received from Stellar Technologies',
    detail: 'Staff UI Engineer offer packet is ready for review.',
    timeLabel: '2 hours ago',
    read: false,
    targetTab: 'application-details',
    targetAppId: 'app-7',
  },
  {
    id: 'notif-3',
    title: 'Portfolio Review tomorrow at 10:00 AM',
    detail: 'Nexus Labs — Product UI Designer',
    timeLabel: 'In 1 day',
    read: true,
    targetTab: 'interviews',
  },
];

const DEFAULT_STATE: CareerState = {
  applications: INITIAL_APPLICATIONS,
  interviews: INITIAL_INTERVIEWS,
  resumes: INITIAL_RESUMES,
  education: INITIAL_EDUCATION,
  skillGroups: INITIAL_SKILLS,
  activities: INITIAL_ACTIVITIES,
  settings: INITIAL_SETTINGS,
  notifications: INITIAL_NOTIFICATIONS,
};

function loadInitialState(): CareerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<CareerState>;
    return {
      applications: parsed.applications?.length ? parsed.applications : INITIAL_APPLICATIONS,
      interviews: parsed.interviews ?? INITIAL_INTERVIEWS,
      resumes: parsed.resumes ?? INITIAL_RESUMES,
      education: parsed.education ?? INITIAL_EDUCATION,
      skillGroups: parsed.skillGroups ?? INITIAL_SKILLS,
      activities: parsed.activities ?? INITIAL_ACTIVITIES,
      settings: { ...INITIAL_SETTINGS, ...(parsed.settings ?? {}) },
      notifications: parsed.notifications ?? INITIAL_NOTIFICATIONS,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

interface CareerContextValue extends CareerState {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedApplicationId: string;
  editingApplicationId: string | null;
  openApplicationDetails: (id: string) => void;
  openAddApplication: () => void;
  openEditApplication: (id: string) => void;
  saveApplication: (
    data: Omit<Application, 'id' | 'notesList' | 'timeline' | 'checklist'>,
    existingId?: string | null
  ) => Promise<{ id: string | null; error?: string }>;
  updateApplicationStatus: (
    id: string,
    status: ApplicationStatus,
    note?: string
  ) => Promise<boolean>;
  deleteApplication: (id: string) => Promise<boolean>;
  addApplicationNote: (appId: string, text: string) => Promise<boolean>;
  deleteApplicationNote: (appId: string, noteId: string) => Promise<boolean>;
  updateApplicationNotes: (appId: string, notes: string) => Promise<boolean>;
  toggleChecklistItem: (appId: string, itemId: string) => Promise<boolean>;
  addChecklistItem: (appId: string, text: string) => Promise<boolean>;
  deleteChecklistItem: (appId: string, itemId: string) => Promise<boolean>;
  applicationsLoading: boolean;
  applicationsError: string | null;
  pipelineStats: PipelineStats;
  refreshApplications: () => Promise<void>;
  fetchApplicationsPage: (
    params: ListApplicationsParams
  ) => Promise<ListApplicationsResponse>;
  scheduleInterview: (interview: Omit<Interview, 'id'>) => void;
  updateInterviewPrepNotes: (id: string, prepNotes: string) => void;
  updateInterviewReminderLeadTime: (
    id: string,
    leadTime: Interview['reminderLeadTime']
  ) => void;
  rescheduleInterview: (id: string, newDate: string, newTime: string, displayTime: string) => void;
  uploadResume: (fileName: string, fileSizeLabel: string, targetRole: string, dataUrl?: string) => void;
  setPrimaryResume: (id: string) => void;
  deleteResume: (id: string) => void;
  addEducation: (item: Omit<EducationItem, 'id'>) => Promise<boolean>;
  updateEducation: (id: string, partial: Partial<Omit<EducationItem, 'id'>>) => Promise<boolean>;
  deleteEducation: (id: string) => Promise<boolean>;
  updateSkillGroups: (groups: SkillGroup[]) => Promise<boolean>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<boolean>;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  resetAllData: () => Promise<void>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  profileLoading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  userAuth: {
    user: AuthUser | null;
    token: string | null;
    isAuthenticated: boolean;
    hasPassword: boolean;
    authError: string | null;
    clearAuthError: () => void;
  };
  registerUserAccount: (payload: {
    name: string;
    email: string;
    password: string;
    headline?: string;
    location?: string;
  }) => Promise<boolean>;
  loginUserAccount: (email: string, password: string) => Promise<boolean>;
  logoutUserAccount: () => Promise<void>;
  changeUserPassword: (
    currentPassword: string | undefined,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  supportRequests: SupportRequestItem[];
  submitSupportRequest: (
    message: string,
    email?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const CareerContext = createContext<CareerContextValue | null>(null);

export function CareerProvider({ children }: { children: React.ReactNode }) {
  const { authToken: adminToken, config: adminConfig, statusLoading: adminStatusLoading } =
    useAdminAuth();

  const [state, setState] = useState<CareerState>(loadInitialState);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedApplicationId, setSelectedApplicationId] = useState<string>('app-1');
  const [editingApplicationId, setEditingApplicationId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [userToken, setUserToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [userAuthError, setUserAuthError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [supportRequests, setSupportRequests] = useState<SupportRequestItem[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState<boolean>(true);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);
  const [pipelineStats, setPipelineStats] = useState<PipelineStats>({
    total: 0,
    statusCounts: {
      Applied: 0,
      Shortlisted: 0,
      Interview: 0,
      Selected: 0,
      Rejected: 0,
    },
    respondedCount: 0,
    responseRate: 0,
  });

  const effectiveToken = userToken || adminToken || null;
  const clearUserAuthError = useCallback(() => setUserAuthError(null), []);

  const refreshApplications = useCallback(
    async (overrideToken?: string | null) => {
      if (adminStatusLoading) {
        return;
      }
      const tokenToUse = overrideToken !== undefined ? overrideToken : effectiveToken;
      if (adminConfig.requireLoginOnLaunch && !tokenToUse) {
        setApplicationsLoading(false);
        setApplicationsError(null);
        return;
      }

      setApplicationsLoading(true);
      try {
        const res = await applicationsApi.list({}, tokenToUse);
        setState((prev) => ({
          ...prev,
          applications: res.applications,
        }));
        setPipelineStats(res.stats);
        setApplicationsError(null);
      } catch (err) {
        setApplicationsError(
          err instanceof Error ? err.message : 'Unable to load applications from backend.'
        );
      } finally {
        setApplicationsLoading(false);
      }
    },
    [adminStatusLoading, adminConfig.requireLoginOnLaunch, effectiveToken]
  );

  const fetchApplicationsPage = useCallback(
    async (params: ListApplicationsParams): Promise<ListApplicationsResponse> => {
      const res = await applicationsApi.list(params, effectiveToken);
      setPipelineStats(res.stats);
      return res;
    },
    [effectiveToken]
  );

  const refreshProfile = useCallback(async () => {
    if (adminStatusLoading) {
      return;
    }
    if (adminConfig.requireLoginOnLaunch && !effectiveToken) {
      setProfileLoading(false);
      setProfileError(null);
      return;
    }

    setProfileLoading(true);
    try {
      const profile = await profileApi.getProfile(effectiveToken);
      setState((prev) => ({
        ...prev,
        settings: profile.settings,
        education: profile.education,
        skillGroups: profile.skillGroups,
      }));
      setAuthUser(profile.user);
      setHasPassword(profile.hasPassword);
      setProfileError(null);

      try {
        const sup = await profileApi.listSupportRequests(effectiveToken);
        setSupportRequests(sup.supportRequests);
      } catch {
        // Non-fatal if support list couldn't load separately
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401 && userToken) {
        setUserToken(null);
        setAuthUser(null);
      }
      setProfileError(
        err instanceof Error ? err.message : 'Unable to load profile from backend.'
      );
    } finally {
      setProfileLoading(false);
    }
  }, [
    adminStatusLoading,
    adminConfig.requireLoginOnLaunch,
    effectiveToken,
    userToken,
  ]);

  useEffect(() => {
    void refreshProfile();
    void refreshApplications();
  }, [refreshProfile, refreshApplications, adminConfig.accountTierOverride]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors if very large file dataUrl was stored
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.darkMode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const pushActivity = (
    prev: CareerState,
    item: Omit<ActivityItem, 'id' | 'createdAt' | 'timestampLabel'>
  ): ActivityItem[] => {
    const nextItem: ActivityItem = {
      ...item,
      id: `act-${Date.now()}`,
      timestampLabel: 'Just now',
      createdAt: Date.now(),
    };
    return [nextItem, ...prev.activities].slice(0, 10);
  };

  const openApplicationDetails = (id: string) => {
    setSelectedApplicationId(id);
    setActiveTab('application-details');
  };

  const openAddApplication = () => {
    setEditingApplicationId(null);
    setActiveTab('add-application');
  };

  const openEditApplication = (id: string) => {
    setEditingApplicationId(id);
    setActiveTab('add-application');
  };

  const replaceApplicationInState = (updatedApp: Application) => {
    setState((prev) => ({
      ...prev,
      applications: prev.applications.map((a) => (a.id === updatedApp.id ? updatedApp : a)),
    }));
  };

  const syncStatsFromServer = async () => {
    try {
      const res = await applicationsApi.getStats(effectiveToken);
      setPipelineStats(res.stats);
    } catch {
      // Ignore secondary stats refresh errors
    }
  };

  const saveApplication = async (
    data: Omit<Application, 'id' | 'notesList' | 'timeline' | 'checklist'>,
    existingId?: string | null
  ): Promise<{ id: string | null; error?: string }> => {
    try {
      if (existingId) {
        const res = await applicationsApi.update(existingId, data, effectiveToken);
        const updated = res.application;
        setState((prev) => ({
          ...prev,
          applications: prev.applications.map((app) => (app.id === existingId ? updated : app)),
          activities: pushActivity(prev, {
            type: 'status',
            prefixText: 'Updated application for ',
            highlightText: updated.company,
            suffixText: ` (${updated.role}).`,
          }),
        }));
        void syncStatsFromServer();
        showToast(`Updated ${updated.company} application`);
        return { id: updated.id };
      }

      const primaryResume = state.resumes.find((r) => r.isPrimary);
      const res = await applicationsApi.create(
        {
          ...data,
          attachedResumeId: data.attachedResumeId ?? primaryResume?.id,
        },
        effectiveToken
      );
      const created = res.application;
      setState((prev) => ({
        ...prev,
        applications: [created, ...prev.applications],
        activities: pushActivity(prev, {
          type: 'applied',
          prefixText: 'Applied to ',
          highlightText: created.company,
          suffixText: ` as ${created.role}.`,
        }),
      }));
      void syncStatsFromServer();
      showToast(`Added ${created.company} — ${created.role}`);
      return { id: created.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save application';
      showToast(message);
      return { id: null, error: message };
    }
  };

  const updateApplicationStatus = async (
    id: string,
    status: ApplicationStatus,
    note?: string
  ): Promise<boolean> => {
    try {
      const res = await applicationsApi.updateStatus(id, status, note, effectiveToken);
      const updated = res.application;
      setState((prev) => ({
        ...prev,
        applications: prev.applications.map((app) => (app.id === id ? updated : app)),
        activities: pushActivity(prev, {
          type: status === 'Selected' ? 'offer' : 'status',
          prefixText:
            status === 'Selected'
              ? 'Received job offer from '
              : `Moved ${updated.company} to ${status} — `,
          highlightText: status === 'Selected' ? updated.company : updated.role,
          suffixText: '.',
        }),
      }));
      void syncStatsFromServer();
      showToast(`Status updated to ${status}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status');
      return false;
    }
  };

  const deleteApplication = async (id: string): Promise<boolean> => {
    const target = state.applications.find((a) => a.id === id);
    try {
      await applicationsApi.remove(id, effectiveToken);
      setState((prev) => ({
        ...prev,
        applications: prev.applications.filter((a) => a.id !== id),
        interviews: prev.interviews.filter((i) => i.applicationId !== id),
        activities: target
          ? pushActivity(prev, {
              type: 'status',
              prefixText: 'Removed application for ',
              highlightText: target.company,
              suffixText: '.',
            })
          : prev.activities,
      }));
      void syncStatsFromServer();
      if (selectedApplicationId === id) {
        setActiveTab('applications');
      }
      showToast('Application removed');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete application');
      return false;
    }
  };

  const addApplicationNote = async (appId: string, text: string): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    try {
      const res = await applicationsApi.addNote(appId, trimmed, effectiveToken);
      replaceApplicationInState(res.application);
      showToast('Note added');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add note');
      return false;
    }
  };

  const deleteApplicationNote = async (appId: string, noteId: string): Promise<boolean> => {
    try {
      const res = await applicationsApi.deleteNote(appId, noteId, effectiveToken);
      replaceApplicationInState(res.application);
      showToast('Note deleted');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete note');
      return false;
    }
  };

  const updateApplicationNotes = async (appId: string, notes: string): Promise<boolean> => {
    try {
      const res = await applicationsApi.update(appId, { notes }, effectiveToken);
      replaceApplicationInState(res.application);
      showToast('Notes updated');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update notes');
      return false;
    }
  };

  const toggleChecklistItem = async (appId: string, itemId: string): Promise<boolean> => {
    const targetApp = state.applications.find((a) => a.id === appId);
    const targetItem = targetApp?.checklist.find((c) => c.id === itemId);
    if (!targetItem) return false;
    try {
      const res = await applicationsApi.updateChecklistItem(
        appId,
        itemId,
        { completed: !targetItem.completed },
        effectiveToken
      );
      replaceApplicationInState(res.application);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update checklist');
      return false;
    }
  };

  const addChecklistItem = async (appId: string, text: string): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    try {
      const res = await applicationsApi.addChecklistItem(appId, trimmed, effectiveToken);
      replaceApplicationInState(res.application);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add prep task');
      return false;
    }
  };

  const deleteChecklistItem = async (appId: string, itemId: string): Promise<boolean> => {
    try {
      const res = await applicationsApi.deleteChecklistItem(appId, itemId, effectiveToken);
      replaceApplicationInState(res.application);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove prep task');
      return false;
    }
  };

  const scheduleInterview = (interview: Omit<Interview, 'id'>) => {
    const newInterview: Interview = {
      ...interview,
      id: `int-${Date.now()}`,
    };
    const existingApp = state.applications.find((a) => a.id === interview.applicationId);
    const shouldPromoteStatus =
      existingApp && existingApp.status !== 'Interview' && existingApp.status !== 'Selected';

    setState((prev) => {
      const updatedApps = prev.applications.map((app) => {
        if (app.id !== interview.applicationId) return app;
        const alreadyInterview = app.status === 'Interview' || app.status === 'Selected';
        return {
          ...app,
          status: alreadyInterview ? app.status : ('Interview' as ApplicationStatus),
          timeline: [
            ...app.timeline,
            {
              id: `tl-${Date.now()}`,
              title: `${interview.roundType} Scheduled`,
              date: interview.displayTime,
              description: `${interview.format} session scheduled (${interview.interviewerInfo || 'Details added'}).`,
              status: 'Interview' as ApplicationStatus,
            },
          ],
        };
      });

      return {
        ...prev,
        applications: updatedApps,
        interviews: [newInterview, ...prev.interviews],
        activities: pushActivity(prev, {
          type: 'interview',
          prefixText: 'Scheduled interview for ',
          highlightText: interview.company,
          suffixText: '.',
        }),
        notifications: [
          {
            id: `notif-${Date.now()}`,
            title: `Scheduled: ${interview.company}`,
            detail: `${interview.role} — ${interview.displayTime}`,
            timeLabel: interview.countdownLabel,
            read: false,
            targetTab: 'interviews',
          },
          ...prev.notifications,
        ],
      };
    });

    if (shouldPromoteStatus && existingApp) {
      void applicationsApi
        .updateStatus(
          existingApp.id,
          'Interview',
          `${interview.roundType} (${interview.format}) scheduled for ${interview.displayTime}.`,
          effectiveToken
        )
        .then((res) => {
          replaceApplicationInState(res.application);
          void syncStatsFromServer();
        })
        .catch(() => {
          // Keep optimistic local timeline if backend unavailable
        });
    }

    showToast(`Interview scheduled with ${interview.company}`);
  };

  const updateInterviewPrepNotes = (id: string, prepNotes: string) => {
    setState((prev) => ({
      ...prev,
      interviews: prev.interviews.map((item) =>
        item.id === id ? { ...item, prepNotes } : item
      ),
    }));
  };

  const updateInterviewReminderLeadTime = (
    id: string,
    leadTime: Interview['reminderLeadTime']
  ) => {
    setState((prev) => ({
      ...prev,
      interviews: prev.interviews.map((item) =>
        item.id === id ? { ...item, reminderLeadTime: leadTime } : item
      ),
    }));
    showToast(`Reminder set to ${leadTime}`);
  };

  const rescheduleInterview = (
    id: string,
    newDate: string,
    newTime: string,
    displayTime: string
  ) => {
    setState((prev) => ({
      ...prev,
      interviews: prev.interviews.map((item) =>
        item.id === id
          ? {
              ...item,
              scheduledDate: newDate,
              scheduledTime: newTime,
              displayTime,
              countdownLabel: 'Rescheduled',
            }
          : item
      ),
    }));
    showToast('Interview rescheduled');
  };

  const uploadResume = (
    fileName: string,
    fileSizeLabel: string,
    targetRole: string,
    dataUrl?: string
  ) => {
    const newResume: ResumeItem = {
      id: `res-${Date.now()}`,
      fileName,
      uploadedAt: 'Uploaded just now',
      fileSizeLabel,
      targetRole: targetRole || 'Targeted resume version',
      isPrimary: state.resumes.length === 0,
      dataUrl,
    };
    setState((prev) => ({
      ...prev,
      resumes: [newResume, ...prev.resumes],
      activities: pushActivity(prev, {
        type: 'resume',
        prefixText: 'Uploaded ',
        highlightText: fileName,
        suffixText: '.',
      }),
    }));
    showToast(`Uploaded ${fileName}`);
  };

  const setPrimaryResume = (id: string) => {
    setState((prev) => ({
      ...prev,
      resumes: prev.resumes.map((r) => ({ ...r, isPrimary: r.id === id })),
    }));
    showToast('Primary resume updated');
  };

  const deleteResume = (id: string) => {
    setState((prev) => {
      const remaining = prev.resumes.filter((r) => r.id !== id);
      if (remaining.length > 0 && !remaining.some((r) => r.isPrimary)) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      return {
        ...prev,
        resumes: remaining,
      };
    });
    showToast('Resume removed');
  };

  const addEducation = async (item: Omit<EducationItem, 'id'>): Promise<boolean> => {
    try {
      const res = await profileApi.addEducation(item, effectiveToken);
      setState((prev) => ({
        ...prev,
        education: res.education,
      }));
      showToast('Education added to profile');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add education entry');
      return false;
    }
  };

  const updateEducation = async (
    id: string,
    partial: Partial<Omit<EducationItem, 'id'>>
  ): Promise<boolean> => {
    try {
      const res = await profileApi.updateEducation(id, partial, effectiveToken);
      setState((prev) => ({
        ...prev,
        education: res.education,
      }));
      showToast('Education entry updated');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update education entry');
      return false;
    }
  };

  const deleteEducation = async (id: string): Promise<boolean> => {
    try {
      const res = await profileApi.deleteEducation(id, effectiveToken);
      setState((prev) => ({
        ...prev,
        education: res.education,
      }));
      showToast('Education entry removed');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove education entry');
      return false;
    }
  };

  const updateSkillGroups = async (groups: SkillGroup[]): Promise<boolean> => {
    try {
      const res = await profileApi.replaceSkillGroups(groups, effectiveToken);
      setState((prev) => ({
        ...prev,
        skillGroups: res.skillGroups,
      }));
      showToast('Core skills updated');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update core skills');
      return false;
    }
  };

  const updateSettings = async (partial: Partial<UserSettings>): Promise<boolean> => {
    const previousSettings = state.settings;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));

    // Only persist fields managed by Module 2 profile API
    const apiPayload: Partial<UserSettings> = {};
    if (partial.name !== undefined) apiPayload.name = partial.name;
    if (partial.email !== undefined) apiPayload.email = partial.email;
    if (partial.headline !== undefined) apiPayload.headline = partial.headline;
    if (partial.location !== undefined) apiPayload.location = partial.location;
    if (partial.inAppReminders !== undefined) apiPayload.inAppReminders = partial.inAppReminders;
    if (partial.emailAlerts !== undefined) apiPayload.emailAlerts = partial.emailAlerts;
    if (partial.defaultLeadTime !== undefined) apiPayload.defaultLeadTime = partial.defaultLeadTime;
    if (partial.darkMode !== undefined) apiPayload.darkMode = partial.darkMode;

    if (Object.keys(apiPayload).length === 0) {
      return true;
    }

    try {
      const res = await profileApi.updateProfile(apiPayload, effectiveToken);
      setState((prev) => ({
        ...prev,
        settings: res.settings,
      }));
      setAuthUser(res.user);
      setHasPassword(res.hasPassword);
      return true;
    } catch (err) {
      setState((prev) => ({
        ...prev,
        settings: previousSettings,
      }));
      showToast(err instanceof Error ? err.message : 'Failed to save profile settings');
      return false;
    }
  };

  const registerUserAccount = async (payload: {
    name: string;
    email: string;
    password: string;
    headline?: string;
    location?: string;
  }): Promise<boolean> => {
    setUserAuthError(null);
    try {
      const res = await profileApi.registerUser(payload);
      setUserToken(res.token);
      setAuthUser(res.user);
      setHasPassword(true);
      setState((prev) => ({
        ...prev,
        settings: res.profile.settings,
        education: res.profile.education,
        skillGroups: res.profile.skillGroups,
      }));
      setSupportRequests([]);
      showToast(`Welcome, ${res.user.name}`);
      return true;
    } catch (err) {
      setUserAuthError(err instanceof Error ? err.message : 'Could not create account.');
      return false;
    }
  };

  const loginUserAccount = async (email: string, password: string): Promise<boolean> => {
    setUserAuthError(null);
    try {
      const res = await profileApi.loginUser({ email, password });
      setUserToken(res.token);
      setAuthUser(res.user);
      setHasPassword(true);
      setState((prev) => ({
        ...prev,
        settings: res.profile.settings,
        education: res.profile.education,
        skillGroups: res.profile.skillGroups,
      }));
      try {
        const sup = await profileApi.listSupportRequests(res.token);
        setSupportRequests(sup.supportRequests);
      } catch {
        setSupportRequests([]);
      }
      showToast(`Signed in as ${res.user.name}`);
      return true;
    } catch (err) {
      setUserAuthError(err instanceof Error ? err.message : 'Invalid credentials.');
      return false;
    }
  };

  const logoutUserAccount = async (): Promise<void> => {
    const current = userToken;
    setUserToken(null);
    setUserAuthError(null);
    if (current) {
      try {
        await profileApi.logoutUser(current);
      } catch {
        // Ignore network errors on logout
      }
    }
    showToast('Signed out of user session');
  };

  const changeUserPassword = async (
    currentPassword: string | undefined,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await profileApi.changePassword(
        {
          ...(currentPassword ? { currentPassword } : {}),
          newPassword,
        },
        effectiveToken
      );
      setHasPassword(res.hasPassword);
      if (res.token && !userToken) {
        setUserToken(res.token);
      }
      showToast(hasPassword ? 'Password updated' : 'Account password set');
      return { ok: true };
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.status === 401 &&
        err.details?.reason !== 'INVALID_CURRENT_PASSWORD' &&
        userToken
      ) {
        setUserToken(null);
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not update password.',
      };
    }
  };

  const submitSupportRequest = async (
    message: string,
    email?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await profileApi.createSupportRequest(
        { message, ...(email ? { email } : {}) },
        effectiveToken
      );
      setSupportRequests((prev) => [res.supportRequest, ...prev]);
      showToast('Support request submitted');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not submit support request.',
      };
    }
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const resetAllData = async () => {
    localStorage.removeItem(STORAGE_KEY);
    try {
      const [profile, appsRes] = await Promise.all([
        profileApi.resetProfile(effectiveToken),
        applicationsApi.reset(effectiveToken),
      ]);
      setState({
        ...DEFAULT_STATE,
        applications: appsRes.applications,
        settings: profile.settings,
        education: profile.education,
        skillGroups: profile.skillGroups,
      });
      setAuthUser(profile.user);
      setHasPassword(profile.hasPassword);
      void syncStatsFromServer();
    } catch {
      setState(DEFAULT_STATE);
    }
    setActiveTab('dashboard');
    showToast('Workspace reset to default state');
  };

  return (
    <CareerContext.Provider
      value={{
        ...state,
        activeTab,
        setActiveTab,
        selectedApplicationId,
        editingApplicationId,
        openApplicationDetails,
        openAddApplication,
        openEditApplication,
        saveApplication,
        updateApplicationStatus,
        deleteApplication,
        addApplicationNote,
        deleteApplicationNote,
        updateApplicationNotes,
        toggleChecklistItem,
        addChecklistItem,
        deleteChecklistItem,
        applicationsLoading,
        applicationsError,
        pipelineStats,
        refreshApplications,
        fetchApplicationsPage,
        scheduleInterview,
        updateInterviewPrepNotes,
        updateInterviewReminderLeadTime,
        rescheduleInterview,
        uploadResume,
        setPrimaryResume,
        deleteResume,
        addEducation,
        updateEducation,
        deleteEducation,
        updateSkillGroups,
        updateSettings,
        markAllNotificationsRead,
        markNotificationRead,
        resetAllData,
        toastMessage,
        showToast,
        profileLoading,
        profileError,
        refreshProfile,
        userAuth: {
          user: authUser,
          token: userToken,
          isAuthenticated: Boolean(userToken && authUser),
          hasPassword,
          authError: userAuthError,
          clearAuthError: clearUserAuthError,
        },
        registerUserAccount,
        loginUserAccount,
        logoutUserAccount,
        changeUserPassword,
        supportRequests,
        submitSupportRequest,
      }}
    >
      {children}
    </CareerContext.Provider>
  );
}

export function useCareer() {
  const ctx = useContext(CareerContext);
  if (!ctx) throw new Error('useCareer must be used within CareerProvider');
  return ctx;
}
