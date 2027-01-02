import crypto from 'node:crypto';
import type { PipelineStage } from 'mongoose';
import { NotFoundError } from '../../common/errors.js';
import {
  ApplicationModel,
  type ApplicationRecord,
} from '../../database/models/application.model.js';
import { InterviewModel } from '../../database/models/interview.model.js';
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

function formatMilestoneDate(isoDate?: string): string {
  const target = isoDate ? new Date(`${isoDate}T00:00:00Z`) : new Date();
  if (Number.isNaN(target.getTime())) {
    return 'Today';
  }
  return target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatShortMonthDay(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mapApplication(doc: ApplicationRecord): ApplicationDto {
  const notesList = [...(doc.notesList ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
    .map((n) => ({
      id: n.id,
      text: n.text,
      createdAt: n.createdLabel,
    }));

  const timeline = [...(doc.timeline ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
    .map((t) => ({
      id: t.id,
      title: t.title,
      date: t.date,
      description: t.description,
      status: t.status,
    }));

  const checklist = [...(doc.checklist ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
    .map((c) => ({
      id: c.id,
      text: c.text,
      completed: c.completed,
    }));

  const hasRecruiter =
    doc.recruiter &&
    (doc.recruiter.name.length > 0 ||
      doc.recruiter.role.length > 0 ||
      doc.recruiter.email.length > 0);

  return {
    id: doc._id,
    userId: doc.userId,
    company: doc.company,
    role: doc.role,
    location: doc.location,
    appliedDate: doc.appliedDate,
    followUpDate: doc.followUpDate,
    status: doc.status,
    jobUrl: doc.jobUrl,
    salaryRange: doc.salaryRange,
    notes: doc.notes,
    notesList,
    timeline,
    ...(doc.attachedResumeId ? { attachedResumeId: doc.attachedResumeId } : {}),
    ...(hasRecruiter && doc.recruiter
      ? {
          recruiter: {
            name: doc.recruiter.name ?? '',
            role: doc.recruiter.role ?? '',
            email: doc.recruiter.email ?? '',
          },
        }
      : {}),
    checklist,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function buildStarterSeedApplications(): ApplicationRecord[] {
  return [
    {
      _id: 'app-1',
      userId: 1,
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
      attachedResumeId: 'res-1',
      recruiter: {
        name: 'Sarah Jenkins',
        role: 'Recruiter',
        email: 'sarah.jenkins@techcorpglobal.example',
      },
      notesList: [
        {
          id: 'n-1',
          text: 'Spoke with Sarah (Recruiter) on Dec 6. Emphasized React performance optimization experience and design systems familiarity.',
          createdLabel: 'Dec 6',
          sortOrder: 0,
          createdAt: '2026-12-06T12:00:00.000Z',
        },
        {
          id: 'n-2',
          text: 'Team uses Next.js, Tailwind, and GraphQL extensively. Mentioned open-source component library during the call.',
          createdLabel: 'Dec 8',
          sortOrder: 1,
          createdAt: '2026-12-08T12:00:00.000Z',
        },
        {
          id: 'n-3',
          text: 'Next round focuses heavily on live coding architecture and state management patterns.',
          createdLabel: 'Dec 12',
          sortOrder: 2,
          createdAt: '2026-12-12T12:00:00.000Z',
        },
      ],
      timeline: [
        {
          id: 'tl-1',
          title: 'Application Submitted',
          date: 'Dec 1, 2026',
          description: 'Applied via TechCorp Careers portal using Software Engineer Resume 2026.pdf',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-12-01T12:00:00.000Z',
        },
        {
          id: 'tl-2',
          title: 'Shortlisted',
          date: 'Dec 6, 2026',
          description: 'Recruiter reach out via email. Initial screening call completed successfully.',
          status: 'Shortlisted',
          sortOrder: 1,
          createdAt: '2026-12-06T12:00:00.000Z',
        },
        {
          id: 'tl-3',
          title: 'Interview Stage',
          date: 'Dec 14, 2026',
          description:
            'Technical deep dive and system design presentation scheduled with engineering leads.',
          status: 'Interview',
          sortOrder: 2,
          createdAt: '2026-12-14T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-1',
          text: 'Review TechCorp design system docs',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-12-01T12:00:00.000Z',
        },
        {
          id: 'c-2',
          text: 'Prepare architecture case study slides',
          completed: false,
          sortOrder: 1,
          createdAt: '2026-12-01T12:01:00.000Z',
        },
        {
          id: 'c-3',
          text: 'Prepare 3 questions for David',
          completed: false,
          sortOrder: 2,
          createdAt: '2026-12-01T12:02:00.000Z',
        },
      ],
      createdAt: '2026-12-01T12:00:00.000Z',
      updatedAt: '2026-12-14T12:00:00.000Z',
    },
    {
      _id: 'app-2',
      userId: 1,
      company: 'Stripe',
      role: 'Product Designer',
      location: 'Remote',
      appliedDate: '2026-11-28',
      followUpDate: '2026-12-21',
      status: 'Interview',
      jobUrl: 'https://stripe.com/jobs/product-designer',
      salaryRange: '$155k - $185k',
      notes: 'Portfolio review focused on fintech checkout flows and design token architecture.',
      attachedResumeId: 'res-2',
      recruiter: {
        name: 'Marcus Reid',
        role: 'Design Recruiter',
        email: 'mreid@stripe.example',
      },
      notesList: [
        {
          id: 'n-2-1',
          text: 'Completed hiring manager screen with positive feedback on systems thinking.',
          createdLabel: 'Dec 4',
          sortOrder: 0,
          createdAt: '2026-12-04T12:00:00.000Z',
        },
      ],
      timeline: [
        {
          id: 'tl-2-1',
          title: 'Application Submitted',
          date: 'Nov 28, 2026',
          description: 'Submitted application with Frontend Architect CV v4.pdf',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-11-28T12:00:00.000Z',
        },
        {
          id: 'tl-2-2',
          title: 'Shortlisted',
          date: 'Dec 3, 2026',
          description: 'Portfolio selected for hiring manager review.',
          status: 'Shortlisted',
          sortOrder: 1,
          createdAt: '2026-12-03T12:00:00.000Z',
        },
        {
          id: 'tl-2-3',
          title: 'Interview Stage',
          date: 'Dec 15, 2026',
          description: 'Technical & frontend architecture video round scheduled.',
          status: 'Interview',
          sortOrder: 2,
          createdAt: '2026-12-15T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-2-1',
          text: 'Review fiber architecture and virtualization notes',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-11-28T12:00:00.000Z',
        },
        {
          id: 'c-2-2',
          text: 'Prepare micro-frontend migration questions',
          completed: true,
          sortOrder: 1,
          createdAt: '2026-11-28T12:01:00.000Z',
        },
      ],
      createdAt: '2026-11-28T12:00:00.000Z',
      updatedAt: '2026-12-15T12:00:00.000Z',
    },
    {
      _id: 'app-3',
      userId: 1,
      company: 'Google',
      role: 'Senior Frontend Engineer',
      location: 'Mountain View, CA',
      appliedDate: '2026-12-10',
      followUpDate: '2026-12-24',
      status: 'Applied',
      jobUrl: 'https://careers.google.com/jobs/results',
      salaryRange: '$175k - $215k',
      notes: 'Referred by former colleague on the Workspace UI team.',
      attachedResumeId: 'res-1',
      notesList: [
        {
          id: 'n-3-1',
          text: 'Referral confirmation email received. Waiting on recruiter outreach.',
          createdLabel: 'Dec 10',
          sortOrder: 0,
          createdAt: '2026-12-10T12:00:00.000Z',
        },
      ],
      timeline: [
        {
          id: 'tl-3-1',
          title: 'Application Submitted',
          date: 'Dec 10, 2026',
          description: 'Submitted via employee referral link.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-12-10T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-3-1',
          text: 'Brush up on DOM rendering and accessibility patterns',
          completed: false,
          sortOrder: 0,
          createdAt: '2026-12-10T12:00:00.000Z',
        },
      ],
      createdAt: '2026-12-10T12:00:00.000Z',
      updatedAt: '2026-12-10T12:00:00.000Z',
    },
    {
      _id: 'app-4',
      userId: 1,
      company: 'Figma',
      role: 'UX Researcher',
      location: 'San Francisco, CA',
      appliedDate: '2026-11-22',
      followUpDate: '2026-12-22',
      status: 'Shortlisted',
      jobUrl: 'https://figma.com/careers',
      salaryRange: '$145k - $170k',
      notes: 'Case study submitted alongside research portfolio.',
      attachedResumeId: 'res-2',
      notesList: [
        {
          id: 'n-4-1',
          text: 'Recruiter confirmed hiring team is reviewing qualitative study deck.',
          createdLabel: 'Dec 2',
          sortOrder: 0,
          createdAt: '2026-12-02T12:00:00.000Z',
        },
      ],
      timeline: [
        {
          id: 'tl-4-1',
          title: 'Application Submitted',
          date: 'Nov 22, 2026',
          description: 'Applied directly through Figma career portal.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-11-22T12:00:00.000Z',
        },
        {
          id: 'tl-4-2',
          title: 'Shortlisted',
          date: 'Dec 2, 2026',
          description: 'Moved to hiring lead review queue.',
          status: 'Shortlisted',
          sortOrder: 1,
          createdAt: '2026-12-02T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-4-1',
          text: 'Summarize usability testing metrics',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-11-22T12:00:00.000Z',
        },
      ],
      createdAt: '2026-11-22T12:00:00.000Z',
      updatedAt: '2026-12-02T12:00:00.000Z',
    },
    {
      _id: 'app-5',
      userId: 1,
      company: 'Apple',
      role: 'iOS Developer',
      location: 'Cupertino, CA',
      appliedDate: '2026-10-30',
      followUpDate: '',
      status: 'Selected',
      jobUrl: 'https://jobs.apple.com',
      salaryRange: '$170k - $205k',
      notes: 'Final offer package received; reviewing equity vesting schedule.',
      attachedResumeId: 'res-1',
      notesList: [
        {
          id: 'n-5-1',
          text: 'Verbal offer extended by engineering director.',
          createdLabel: 'Dec 11',
          sortOrder: 0,
          createdAt: '2026-12-11T12:00:00.000Z',
        },
      ],
      timeline: [
        {
          id: 'tl-5-1',
          title: 'Application Submitted',
          date: 'Oct 30, 2026',
          description: 'Applied to Consumer Apps division.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-10-30T12:00:00.000Z',
        },
        {
          id: 'tl-5-2',
          title: 'Interview Stage',
          date: 'Nov 18, 2026',
          description: 'Completed 4-round virtual onsite.',
          status: 'Interview',
          sortOrder: 1,
          createdAt: '2026-11-18T12:00:00.000Z',
        },
        {
          id: 'tl-5-3',
          title: 'Offer Received',
          date: 'Dec 11, 2026',
          description: 'Selected for role; offer letter delivered.',
          status: 'Selected',
          sortOrder: 2,
          createdAt: '2026-12-11T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-5-1',
          text: 'Compare compensation breakdown',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-10-30T12:00:00.000Z',
        },
      ],
      createdAt: '2026-10-30T12:00:00.000Z',
      updatedAt: '2026-12-11T12:00:00.000Z',
    },
    {
      _id: 'app-6',
      userId: 1,
      company: 'Microsoft',
      role: 'Cloud Architect',
      location: 'Redmond, WA',
      appliedDate: '2026-10-15',
      followUpDate: '',
      status: 'Rejected',
      jobUrl: 'https://careers.microsoft.com',
      salaryRange: '$165k - $195k',
      notes: 'Role closed after team headcount shift.',
      attachedResumeId: 'res-3',
      notesList: [],
      timeline: [
        {
          id: 'tl-6-1',
          title: 'Application Submitted',
          date: 'Oct 15, 2026',
          description: 'Applied for Azure Core team.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-10-15T12:00:00.000Z',
        },
        {
          id: 'tl-6-2',
          title: 'Application Closed',
          date: 'Nov 5, 2026',
          description: 'Position filled internally.',
          status: 'Rejected',
          sortOrder: 1,
          createdAt: '2026-11-05T12:00:00.000Z',
        },
      ],
      checklist: [],
      createdAt: '2026-10-15T12:00:00.000Z',
      updatedAt: '2026-11-05T12:00:00.000Z',
    },
    {
      _id: 'app-7',
      userId: 1,
      company: 'Stellar Technologies',
      role: 'Staff UI Engineer',
      location: 'New York, NY (Hybrid)',
      appliedDate: '2026-11-08',
      followUpDate: '',
      status: 'Selected',
      jobUrl: 'https://stellartech.example/careers',
      salaryRange: '$180k - $210k',
      notes: 'Received official offer letter 2 hours ago!',
      attachedResumeId: 'res-1',
      notesList: [
        {
          id: 'n-7-1',
          text: 'Recruiter sent written offer packet with signing bonus.',
          createdLabel: 'Today',
          sortOrder: 0,
          createdAt: '2026-12-17T10:00:00.000Z',
        },
      ],
      timeline: [
        {
          id: 'tl-7-1',
          title: 'Application Submitted',
          date: 'Nov 8, 2026',
          description: 'Applied with Software Engineer Resume 2026.pdf',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-11-08T12:00:00.000Z',
        },
        {
          id: 'tl-7-2',
          title: 'Offer Received',
          date: 'Dec 17, 2026',
          description: 'Selected after executive architecture review.',
          status: 'Selected',
          sortOrder: 1,
          createdAt: '2026-12-17T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-7-1',
          text: 'Schedule offer review call',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-11-08T12:00:00.000Z',
        },
      ],
      createdAt: '2026-11-08T12:00:00.000Z',
      updatedAt: '2026-12-17T12:00:00.000Z',
    },
    {
      _id: 'app-8',
      userId: 1,
      company: 'Linear',
      role: 'Product Designer',
      location: 'San Francisco, CA',
      appliedDate: '2026-11-26',
      followUpDate: '2026-12-23',
      status: 'Interview',
      jobUrl: 'https://linear.app/careers',
      salaryRange: '$150k - $180k',
      notes: 'In-person HR & culture session at Howard St.',
      attachedResumeId: 'res-2',
      notesList: [],
      timeline: [
        {
          id: 'tl-8-1',
          title: 'Application Submitted',
          date: 'Nov 26, 2026',
          description: 'Applied via Linear jobs page.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-11-26T12:00:00.000Z',
        },
        {
          id: 'tl-8-2',
          title: 'Interview Stage',
          date: 'Dec 12, 2026',
          description: 'Invited for in-person culture chat.',
          status: 'Interview',
          sortOrder: 1,
          createdAt: '2026-12-12T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-8-1',
          text: 'Bring photo ID and portfolio device',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-11-26T12:00:00.000Z',
        },
      ],
      createdAt: '2026-11-26T12:00:00.000Z',
      updatedAt: '2026-12-12T12:00:00.000Z',
    },
    {
      _id: 'app-9',
      userId: 1,
      company: 'Vercel',
      role: 'Full Stack Developer',
      location: 'Hybrid',
      appliedDate: '2026-12-03',
      followUpDate: '2026-12-24',
      status: 'Interview',
      jobUrl: 'https://vercel.com/careers',
      salaryRange: '$160k - $190k',
      notes: 'Take-home real-time collaborative document editor assessment in progress.',
      attachedResumeId: 'res-1',
      notesList: [],
      timeline: [
        {
          id: 'tl-9-1',
          title: 'Application Submitted',
          date: 'Dec 3, 2026',
          description: 'Applied for DX Platform team.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-12-03T12:00:00.000Z',
        },
        {
          id: 'tl-9-2',
          title: 'Take-Home Assessment',
          date: 'Dec 15, 2026',
          description: 'Received collaborative editor take-home prompt.',
          status: 'Interview',
          sortOrder: 1,
          createdAt: '2026-12-15T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-9-1',
          text: 'Set up boilerplate repo with Tailwind and tests',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-12-03T12:00:00.000Z',
        },
        {
          id: 'c-9-2',
          text: 'Implement WebSocket sync state layer',
          completed: false,
          sortOrder: 1,
          createdAt: '2026-12-03T12:01:00.000Z',
        },
      ],
      createdAt: '2026-12-03T12:00:00.000Z',
      updatedAt: '2026-12-15T12:00:00.000Z',
    },
    {
      _id: 'app-10',
      userId: 1,
      company: 'Nexus Labs',
      role: 'Product UI Designer',
      location: 'San Francisco, CA',
      appliedDate: '2026-11-30',
      followUpDate: '2026-12-18',
      status: 'Interview',
      jobUrl: 'https://nexuslabs.example/jobs',
      salaryRange: '$145k - $175k',
      notes: 'Portfolio review scheduled for tomorrow at 10:00 AM.',
      attachedResumeId: 'res-2',
      notesList: [],
      timeline: [
        {
          id: 'tl-10-1',
          title: 'Application Submitted',
          date: 'Nov 30, 2026',
          description: 'Applied with Frontend Architect CV v4.pdf',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-11-30T12:00:00.000Z',
        },
        {
          id: 'tl-10-2',
          title: 'Portfolio Review',
          date: 'Dec 16, 2026',
          description: 'Panel portfolio walkthrough confirmed.',
          status: 'Interview',
          sortOrder: 1,
          createdAt: '2026-12-16T12:00:00.000Z',
        },
      ],
      checklist: [
        {
          id: 'c-10-1',
          text: 'Update Figma prototype links',
          completed: true,
          sortOrder: 0,
          createdAt: '2026-11-30T12:00:00.000Z',
        },
      ],
      createdAt: '2026-11-30T12:00:00.000Z',
      updatedAt: '2026-12-16T12:00:00.000Z',
    },
    {
      _id: 'app-11',
      userId: 1,
      company: 'Apex Innovations',
      role: 'Full Stack Lead',
      location: 'Austin, TX (Remote)',
      appliedDate: '2026-12-14',
      followUpDate: '2026-12-28',
      status: 'Applied',
      jobUrl: 'https://apexinnovations.example/careers',
      salaryRange: '$165k - $195k',
      notes: 'Submitted tailored cover note highlighting cloud architecture experience.',
      attachedResumeId: 'res-1',
      notesList: [],
      timeline: [
        {
          id: 'tl-11-1',
          title: 'Application Submitted',
          date: 'Dec 14, 2026',
          description: 'Submitted application via company portal.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-12-14T12:00:00.000Z',
        },
      ],
      checklist: [],
      createdAt: '2026-12-14T12:00:00.000Z',
      updatedAt: '2026-12-14T12:00:00.000Z',
    },
    {
      _id: 'app-12',
      userId: 1,
      company: 'Notion',
      role: 'Design Systems Engineer',
      location: 'San Francisco, CA',
      appliedDate: '2026-12-05',
      followUpDate: '2026-12-22',
      status: 'Shortlisted',
      jobUrl: 'https://notion.so/careers',
      salaryRange: '$160k - $190k',
      notes: 'Recruiter screen passed; awaiting technical scheduling link.',
      attachedResumeId: 'res-2',
      notesList: [],
      timeline: [
        {
          id: 'tl-12-1',
          title: 'Application Submitted',
          date: 'Dec 5, 2026',
          description: 'Applied directly.',
          status: 'Applied',
          sortOrder: 0,
          createdAt: '2026-12-05T12:00:00.000Z',
        },
        {
          id: 'tl-12-2',
          title: 'Shortlisted',
          date: 'Dec 11, 2026',
          description: 'Moved to technical screen queue.',
          status: 'Shortlisted',
          sortOrder: 1,
          createdAt: '2026-12-11T12:00:00.000Z',
        },
      ],
      checklist: [],
      createdAt: '2026-12-05T12:00:00.000Z',
      updatedAt: '2026-12-11T12:00:00.000Z',
    },
  ];
}

export class ApplicationsMongoRepository {
  public async getStats(userId: number): Promise<PipelineStatsDto> {
    const rows = await ApplicationModel.aggregate<{
      _id: ApplicationStatus;
      count: number;
    }>([
      { $match: { userId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const statusCounts: Record<ApplicationStatus, number> = {
      Applied: 0,
      Shortlisted: 0,
      Interview: 0,
      Selected: 0,
      Rejected: 0,
    };

    let total = 0;
    for (const row of rows) {
      const count = Number(row.count);
      if (row._id in statusCounts) {
        statusCounts[row._id] = count;
      }
      total += count;
    }

    const respondedCount = total - statusCounts.Applied;
    const responseRate = total > 0 ? Math.round((respondedCount / total) * 100) : 0;

    return {
      total,
      statusCounts,
      respondedCount,
      responseRate,
    };
  }

  public async listApplications(
    userId: number,
    query: ListApplicationsQuery
  ): Promise<ListApplicationsResultDto> {
    const filter: Record<string, unknown> = { userId };

    if (query.status !== 'All') {
      filter.status = query.status;
    }

    if (query.q.length > 0) {
      const regex = new RegExp(escapeRegExp(query.q), 'i');
      filter.$or = [{ company: regex }, { role: regex }, { location: regex }];
    }

    const [total, stats] = await Promise.all([
      ApplicationModel.countDocuments(filter),
      this.getStats(userId),
    ]);

    const hasPagination = query.limit !== undefined || query.page !== undefined;
    const limit = hasPagination ? query.limit ?? 20 : Math.max(1, total);
    const totalPages = hasPagination ? Math.max(1, Math.ceil(total / limit)) : 1;
    const page = hasPagination ? Math.min(query.page ?? 1, totalPages) : 1;
    const skip = hasPagination ? (page - 1) * limit : 0;

    let docs: ApplicationRecord[];

    if (query.sort === 'followup') {
      const pipeline: PipelineStage[] = [
        { $match: filter },
        {
          $addFields: {
            _sortFollowUp: {
              $cond: [
                { $eq: ['$followUpDate', ''] },
                '9999-12-31',
                '$followUpDate',
              ],
            },
          },
        },
        { $sort: { _sortFollowUp: 1, appliedDate: -1, createdAt: -1 } },
        ...(hasPagination ? [{ $skip: skip }, { $limit: limit }] : []),
        { $project: { _sortFollowUp: 0 } },
      ];
      docs = await ApplicationModel.aggregate<ApplicationRecord>(pipeline);
    } else {
      let cursor = ApplicationModel.find(filter);

      if (query.sort === 'company') {
        cursor = cursor
          .collation({ locale: 'en', strength: 2 })
          .sort({ company: 1, appliedDate: -1, createdAt: -1 });
      } else if (query.sort === 'status') {
        cursor = cursor.sort({ status: 1, appliedDate: -1, createdAt: -1 });
      } else {
        cursor = cursor.sort({ appliedDate: -1, createdAt: -1, _id: -1 });
      }

      if (hasPagination) {
        cursor = cursor.skip(skip).limit(limit);
      }

      docs = await cursor.lean<ApplicationRecord[]>();
    }

    return {
      applications: docs.map(mapApplication),
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
      stats,
    };
  }

  public async getApplicationById(
    userId: number,
    applicationId: string
  ): Promise<ApplicationDto> {
    const doc = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!doc) {
      throw new NotFoundError('Application not found.');
    }

    return mapApplication(doc);
  }

  public async createApplication(
    userId: number,
    input: CreateApplicationInput
  ): Promise<ApplicationDto> {
    const id = `app-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const created = await ApplicationModel.create({
      _id: id,
      userId,
      company: input.company,
      role: input.role,
      location: input.location,
      appliedDate: input.appliedDate,
      followUpDate: input.followUpDate,
      status: input.status,
      jobUrl: input.jobUrl,
      salaryRange: input.salaryRange,
      notes: input.notes,
      attachedResumeId: input.attachedResumeId ?? null,
      ...(input.recruiter
        ? {
            recruiter: {
              name: input.recruiter.name,
              role: input.recruiter.role,
              email: input.recruiter.email,
            },
          }
        : {}),
      notesList:
        input.notes.trim().length > 0
          ? [
              {
                id: `note-${crypto.randomUUID()}`,
                text: input.notes.trim(),
                createdLabel: 'Just now',
                sortOrder: 0,
                createdAt: now,
              },
            ]
          : [],
      timeline: [
        {
          id: `tl-${crypto.randomUUID()}`,
          title: 'Application Submitted',
          date: formatMilestoneDate(input.appliedDate),
          description: `Applied for ${input.role} at ${input.company}.`,
          status: input.status,
          sortOrder: 0,
          createdAt: now,
        },
      ],
      checklist: [
        {
          id: `chk-${crypto.randomUUID()}`,
          text: `Research ${input.company} product & engineering blog`,
          completed: false,
          sortOrder: 0,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    return mapApplication(created.toObject());
  }

  public async updateApplication(
    userId: number,
    applicationId: string,
    input: UpdateApplicationInput
  ): Promise<ApplicationDto> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    const now = new Date().toISOString();
    const nextStatus = input.status ?? existing.status;

    const updateSet: Record<string, unknown> = {
      company: input.company ?? existing.company,
      role: input.role ?? existing.role,
      location: input.location ?? existing.location,
      appliedDate: input.appliedDate ?? existing.appliedDate,
      followUpDate: input.followUpDate ?? existing.followUpDate,
      status: nextStatus,
      jobUrl: input.jobUrl ?? existing.jobUrl,
      salaryRange: input.salaryRange ?? existing.salaryRange,
      notes: input.notes ?? existing.notes,
      attachedResumeId:
        input.attachedResumeId === undefined
          ? existing.attachedResumeId
          : input.attachedResumeId,
      updatedAt: now,
    };

    const updateUnset: Record<string, 1> = {};
    if (input.recruiter === null) {
      updateUnset.recruiter = 1;
    } else if (input.recruiter !== undefined) {
      updateSet.recruiter = {
        name: input.recruiter.name || '',
        role: input.recruiter.role || '',
        email: input.recruiter.email || '',
      };
    }

    const updateQuery: Record<string, unknown> = {
      $set: updateSet,
      ...(Object.keys(updateUnset).length > 0 ? { $unset: updateUnset } : {}),
    };

    if (input.status !== undefined && input.status !== existing.status) {
      const maxOrder = existing.timeline.reduce(
        (max, t) => Math.max(max, t.sortOrder),
        -1
      );
      updateQuery.$push = {
        timeline: {
          id: `tl-${crypto.randomUUID()}`,
          title: nextStatus === 'Selected' ? 'Offer Received' : `${nextStatus} Stage`,
          date: formatMilestoneDate(),
          description: `Application updated to ${nextStatus}.`,
          status: nextStatus,
          sortOrder: maxOrder + 1,
          createdAt: now,
        },
      };
    }

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId },
      updateQuery,
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Application not found.');
    }

    return mapApplication(updated);
  }

  public async updateApplicationStatus(
    userId: number,
    applicationId: string,
    status: ApplicationStatus,
    note?: string
  ): Promise<ApplicationDto> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    const now = new Date().toISOString();
    const maxOrder = existing.timeline.reduce(
      (max, t) => Math.max(max, t.sortOrder),
      -1
    );

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId },
      {
        $set: { status, updatedAt: now },
        $push: {
          timeline: {
            id: `tl-${crypto.randomUUID()}`,
            title: status === 'Selected' ? 'Offer Received' : `${status} Stage`,
            date: formatMilestoneDate(),
            description:
              note?.trim() || `Status updated from ${existing.status} to ${status}.`,
            status,
            sortOrder: maxOrder + 1,
            createdAt: now,
          },
        },
      },
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Application not found.');
    }

    return mapApplication(updated);
  }

  public async deleteApplication(
    userId: number,
    applicationId: string
  ): Promise<{ id: string; company: string }> {
    const deleted = await ApplicationModel.findOneAndDelete({
      _id: applicationId,
      userId,
    })
      .select({ _id: 1, company: 1 })
      .lean<{ _id: string; company: string } | null>();

    if (!deleted) {
      throw new NotFoundError('Application not found.');
    }

    // Preserve relational ON DELETE CASCADE behavior on linked interviews
    await InterviewModel.deleteMany({ userId, applicationId });

    return { id: deleted._id, company: deleted.company };
  }

  public async addNote(
    userId: number,
    applicationId: string,
    text: string
  ): Promise<{ note: ApplicationNoteDto; application: ApplicationDto }> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    const noteId = `note-${crypto.randomUUID()}`;
    const createdLabel = formatShortMonthDay();
    const now = new Date().toISOString();
    const maxOrder = existing.notesList.reduce(
      (max, n) => Math.max(max, n.sortOrder),
      -1
    );

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId },
      {
        $set: { updatedAt: now },
        $push: {
          notesList: {
            id: noteId,
            text,
            createdLabel,
            sortOrder: maxOrder + 1,
            createdAt: now,
          },
        },
      },
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Application not found.');
    }

    const application = mapApplication(updated);
    const note = application.notesList.find((n) => n.id === noteId)!;
    return { note, application };
  }

  public async deleteNote(
    userId: number,
    applicationId: string,
    noteId: string
  ): Promise<ApplicationDto> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    if (!existing.notesList.some((n) => n.id === noteId)) {
      throw new NotFoundError('Application note not found.');
    }

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId },
      {
        $set: { updatedAt: new Date().toISOString() },
        $pull: { notesList: { id: noteId } },
      },
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Application not found.');
    }

    return mapApplication(updated);
  }

  public async addChecklistItem(
    userId: number,
    applicationId: string,
    text: string
  ): Promise<{ item: ChecklistItemDto; application: ApplicationDto }> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    const itemId = `chk-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const maxOrder = existing.checklist.reduce(
      (max, c) => Math.max(max, c.sortOrder),
      -1
    );

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId },
      {
        $set: { updatedAt: now },
        $push: {
          checklist: {
            id: itemId,
            text,
            completed: false,
            sortOrder: maxOrder + 1,
            createdAt: now,
          },
        },
      },
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Application not found.');
    }

    const application = mapApplication(updated);
    const item = application.checklist.find((c) => c.id === itemId)!;
    return { item, application };
  }

  public async updateChecklistItem(
    userId: number,
    applicationId: string,
    itemId: string,
    input: UpdateChecklistInput
  ): Promise<{ item: ChecklistItemDto; application: ApplicationDto }> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    const currentItem = existing.checklist.find((c) => c.id === itemId);
    if (!currentItem) {
      throw new NotFoundError('Checklist item not found.');
    }

    const updateSet: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (input.completed !== undefined) {
      updateSet['checklist.$.completed'] = input.completed;
    }
    if (input.text !== undefined) {
      updateSet['checklist.$.text'] = input.text;
    }

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId, 'checklist.id': itemId },
      { $set: updateSet },
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Checklist item not found.');
    }

    const application = mapApplication(updated);
    const item = application.checklist.find((c) => c.id === itemId)!;
    return { item, application };
  }

  public async deleteChecklistItem(
    userId: number,
    applicationId: string,
    itemId: string
  ): Promise<ApplicationDto> {
    const existing = await ApplicationModel.findOne({
      _id: applicationId,
      userId,
    }).lean<ApplicationRecord | null>();

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    if (!existing.checklist.some((c) => c.id === itemId)) {
      throw new NotFoundError('Checklist item not found.');
    }

    const updated = await ApplicationModel.findOneAndUpdate(
      { _id: applicationId, userId },
      {
        $set: { updatedAt: new Date().toISOString() },
        $pull: { checklist: { id: itemId } },
      },
      { returnDocument: 'after', runValidators: true }
    ).lean<ApplicationRecord | null>();

    if (!updated) {
      throw new NotFoundError('Application not found.');
    }

    return mapApplication(updated);
  }

  public async resetApplications(userId: number): Promise<ApplicationDto[]> {
    await ApplicationModel.deleteMany({ userId });

    if (userId === 1) {
      await ApplicationModel.insertMany(buildStarterSeedApplications());
    }

    const list = await this.listApplications(userId, {
      status: 'All',
      q: '',
      sort: 'recent',
    });
    return list.applications;
  }
}
