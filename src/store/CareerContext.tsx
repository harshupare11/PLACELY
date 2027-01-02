import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { aiApi, type AiPrepPayload, type AiStatus } from '../services/aiApi';
import { ApiClientError } from '../services/apiClient';
import {
  applicationsApi,
  type ListApplicationsParams,
  type ListApplicationsResponse,
  type PipelineStats,
} from '../services/applicationsApi';
import { feedApi } from '../services/feedApi';
import { interviewsApi, type ScheduleInterviewPayload } from '../services/interviewsApi';
import { profileApi } from '../services/profileApi';
import { resumesApi } from '../services/resumesApi';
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

// Optimistic first-paint seeds mirroring the backend starter workspace (user #1).
// Every slice below is replaced by authoritative server state on workspace load.
const INITIAL_RESUMES: ResumeItem[] = [
  {
    id: 'res-1',
    fileName: 'Software Engineer Resume 2026.pdf',
    uploadedAt: 'Uploaded 2 days ago',
    fileSizeLabel: '2.4 MB',
    targetRole: 'Targeted for Full-Stack Roles',
    isPrimary: true,
    hasFile: false,
  },
  {
    id: 'res-2',
    fileName: 'Frontend Architect CV v4.pdf',
    uploadedAt: 'Uploaded 3 weeks ago',
    fileSizeLabel: '1.8 MB',
    targetRole: 'Targeted for UI/UX & Frontend',
    isPrimary: false,
    hasFile: false,
  },
  {
    id: 'res-3',
    fileName: 'General Tech Resume 2025.pdf',
    uploadedAt: 'Uploaded 2 months ago',
    fileSizeLabel: '2.1 MB',
    targetRole: 'Standard fallback version',
    isPrimary: false,
    hasFile: false,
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
    createdAt: '2026-12-17T10:00:00.000Z',
  },
  {
    id: 'act-2',
    type: 'interview',
    prefixText: 'Scheduled interview for ',
    highlightText: 'TechCorp Global',
    suffixText: '.',
    timestampLabel: 'Yesterday',
    createdAt: '2026-12-16T10:00:00.000Z',
  },
  {
    id: 'act-3',
    type: 'applied',
    prefixText: 'Applied to ',
    highlightText: 'Apex Innovations',
    suffixText: ' as Full Stack Lead.',
    timestampLabel: '3 days ago',
    createdAt: '2026-12-14T10:00:00.000Z',
  },
  {
    id: 'act-4',
    type: 'resume',
    prefixText: 'Updated master resume v4.2 with cloud certs.',
    highlightText: '',
    suffixText: '',
    timestampLabel: '4 days ago',
    createdAt: '2026-12-13T10:00:00.000Z',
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
  applications: [],
  interviews: INITIAL_INTERVIEWS,
  resumes: INITIAL_RESUMES,
  education: INITIAL_EDUCATION,
  skillGroups: INITIAL_SKILLS,
  activities: INITIAL_ACTIVITIES,
  settings: INITIAL_SETTINGS,
  notifications: INITIAL_NOTIFICATIONS,
};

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
  scheduleInterview: (interview: ScheduleInterviewPayload) => Promise<boolean>;
  updateInterviewPrepNotes: (id: string, prepNotes: string) => Promise<boolean>;
  updateInterviewReminderLeadTime: (
    id: string,
    leadTime: Interview['reminderLeadTime']
  ) => Promise<boolean>;
  rescheduleInterview: (
    id: string,
    newDate: string,
    newTime: string,
    displayTime: string
  ) => Promise<boolean>;
  deleteInterview: (id: string) => Promise<boolean>;
  aiStatus: AiStatus | null;
  uploadResume: (
    fileName: string,
    fileSizeLabel: string,
    targetRole: string,
    dataUrl?: string
  ) => Promise<boolean>;
  setPrimaryResume: (id: string) => Promise<boolean>;
  deleteResume: (id: string) => Promise<boolean>;
  fetchResumeContent: (id: string) => Promise<string | null>;
  generateInterviewPrep: (
    payload: AiPrepPayload
  ) => Promise<{ ok: boolean; notes?: string; questions?: string[]; error?: string }>;
  addEducation: (item: Omit<EducationItem, 'id'>) => Promise<boolean>;
  updateEducation: (id: string, partial: Partial<Omit<EducationItem, 'id'>>) => Promise<boolean>;
  deleteEducation: (id: string) => Promise<boolean>;
  updateSkillGroups: (groups: SkillGroup[]) => Promise<boolean>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<boolean>;
  markAllNotificationsRead: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  resetAllData: () => Promise<void>;
  exportWorkspaceBackup: () => Promise<string | null>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  profileLoading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  workspaceLoading: boolean;
  workspaceError: string | null;
  refreshWorkspace: () => Promise<void>;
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
  const {
    authToken: adminToken,
    isAuthenticated: adminAuthenticated,
    config: adminConfig,
    statusLoading: adminStatusLoading,
  } = useAdminAuth();

  const [state, setState] = useState<CareerState>(DEFAULT_STATE);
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
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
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
      if (adminConfig.requireLoginOnLaunch && !tokenToUse && !adminAuthenticated) {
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
    [adminStatusLoading, adminConfig.requireLoginOnLaunch, adminAuthenticated, effectiveToken]
  );

  const fetchApplicationsPage = useCallback(
    async (params: ListApplicationsParams): Promise<ListApplicationsResponse> => {
      const res = await applicationsApi.list(params, effectiveToken);
      setPipelineStats(res.stats);
      return res;
    },
    [effectiveToken]
  );

  const syncStatsFromServer = useCallback(async () => {
    try {
      const res = await applicationsApi.getStats(effectiveToken);
      setPipelineStats(res.stats);
    } catch {
      // Ignore secondary stats refresh errors
    }
  }, [effectiveToken]);

  const refreshFeed = useCallback(async () => {
    try {
      const [activitiesRes, notificationsRes] = await Promise.all([
        feedApi.listActivities(effectiveToken),
        feedApi.listNotifications(effectiveToken),
      ]);
      setState((prev) => ({
        ...prev,
        activities: activitiesRes.activities,
        notifications: notificationsRes.notifications,
      }));
    } catch {
      // Feed refresh is non-fatal; the next workspace reload retries it.
    }
  }, [effectiveToken]);

  const refreshWorkspace = useCallback(
    async (overrideToken?: string | null) => {
      if (adminStatusLoading) {
        return;
      }
      const tokenToUse = overrideToken !== undefined ? overrideToken : effectiveToken;
      if (adminConfig.requireLoginOnLaunch && !tokenToUse && !adminAuthenticated) {
        setWorkspaceLoading(false);
        setWorkspaceError(null);
        return;
      }

      setWorkspaceLoading(true);
      try {
        const [interviewsRes, resumesRes, activitiesRes, notificationsRes] =
          await Promise.all([
            interviewsApi.list(tokenToUse),
            resumesApi.list(tokenToUse),
            feedApi.listActivities(tokenToUse),
            feedApi.listNotifications(tokenToUse),
          ]);
        setState((prev) => ({
          ...prev,
          interviews: interviewsRes.interviews,
          resumes: resumesRes.resumes,
          activities: activitiesRes.activities,
          notifications: notificationsRes.notifications,
        }));
        setWorkspaceError(null);

        try {
          const statusRes = await aiApi.getStatus(tokenToUse);
          setAiStatus(statusRes.ai);
        } catch {
          setAiStatus(null);
        }
      } catch (err) {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Unable to load workspace data from backend.'
        );
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [adminStatusLoading, adminConfig.requireLoginOnLaunch, adminAuthenticated, effectiveToken]
  );

  const refreshProfile = useCallback(async () => {
    if (adminStatusLoading) {
      return;
    }
    if (adminConfig.requireLoginOnLaunch && !effectiveToken && !adminAuthenticated) {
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
    adminAuthenticated,
    effectiveToken,
    userToken,
  ]);

  useEffect(() => {
    void refreshProfile();
    void refreshApplications();
    void refreshWorkspace();
  }, [refreshProfile, refreshApplications, refreshWorkspace, adminConfig.accountTierOverride]);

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

  const saveApplication = async (
    data: Omit<Application, 'id' | 'notesList' | 'timeline' | 'checklist'>,
    existingId?: string | null
  ): Promise<{ id: string | null; error?: string }> => {
    try {
      if (existingId) {
        const res = await applicationsApi.update(existingId, data, effectiveToken);
        replaceApplicationInState(res.application);
        void syncStatsFromServer();
        void refreshFeed();
        showToast(`Updated ${res.application.company} application`);
        return { id: res.application.id };
      }

      const primaryResume = state.resumes.find((r) => r.isPrimary);
      const res = await applicationsApi.create(
        {
          ...data,
          attachedResumeId: data.attachedResumeId ?? primaryResume?.id,
        },
        effectiveToken
      );
      setState((prev) => ({
        ...prev,
        applications: [res.application, ...prev.applications],
      }));
      void syncStatsFromServer();
      void refreshFeed();
      showToast(`Added ${res.application.company} — ${res.application.role}`);
      return { id: res.application.id };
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
      replaceApplicationInState(res.application);
      void syncStatsFromServer();
      void refreshFeed();
      showToast(`Status updated to ${status}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status');
      return false;
    }
  };

  const deleteApplication = async (id: string): Promise<boolean> => {
    try {
      await applicationsApi.remove(id, effectiveToken);
      setState((prev) => ({
        ...prev,
        applications: prev.applications.filter((a) => a.id !== id),
        interviews: prev.interviews.filter((i) => i.applicationId !== id),
      }));
      void syncStatsFromServer();
      void refreshFeed();
      void refreshWorkspace();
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

  const scheduleInterview = async (
    interview: ScheduleInterviewPayload
  ): Promise<boolean> => {
    try {
      const res = await interviewsApi.create(
        {
          ...interview,
          actionUrl: interview.actionUrl?.trim() || undefined,
          interviewerInfo: interview.interviewerInfo?.trim() || undefined,
          prepNotes: interview.prepNotes?.trim() || undefined,
        },
        effectiveToken
      );
      setState((prev) => ({
        ...prev,
        interviews: [res.interview, ...prev.interviews],
        applications: prev.applications.map((app) =>
          app.id === res.application.id ? res.application : app
        ),
      }));
      void syncStatsFromServer();
      void refreshFeed();
      showToast(`Interview scheduled with ${res.interview.company}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to schedule interview');
      return false;
    }
  };

  const updateInterviewPrepNotes = async (
    id: string,
    prepNotes: string
  ): Promise<boolean> => {
    try {
      const res = await interviewsApi.update(id, { prepNotes }, effectiveToken);
      setState((prev) => ({
        ...prev,
        interviews: prev.interviews.map((item) =>
          item.id === id ? res.interview : item
        ),
      }));
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save prep notes');
      return false;
    }
  };

  const updateInterviewReminderLeadTime = async (
    id: string,
    leadTime: Interview['reminderLeadTime']
  ): Promise<boolean> => {
    try {
      const res = await interviewsApi.update(
        id,
        { reminderLeadTime: leadTime },
        effectiveToken
      );
      setState((prev) => ({
        ...prev,
        interviews: prev.interviews.map((item) =>
          item.id === id ? res.interview : item
        ),
      }));
      showToast(`Reminder set to ${leadTime}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update reminder');
      return false;
    }
  };

  const rescheduleInterview = async (
    id: string,
    newDate: string,
    newTime: string
  ): Promise<boolean> => {
    try {
      const res = await interviewsApi.update(
        id,
        { scheduledDate: newDate, scheduledTime: newTime },
        effectiveToken
      );
      setState((prev) => ({
        ...prev,
        interviews: prev.interviews.map((item) =>
          item.id === id ? res.interview : item
        ),
      }));
      showToast('Interview rescheduled');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reschedule interview');
      return false;
    }
  };

  const deleteInterview = async (id: string): Promise<boolean> => {
    try {
      const res = await interviewsApi.remove(id, effectiveToken);
      setState((prev) => ({
        ...prev,
        interviews: prev.interviews.filter((item) => item.id !== res.deletedId),
      }));
      showToast('Interview removed');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove interview');
      return false;
    }
  };

  const uploadResume = async (
    fileName: string,
    fileSizeLabel: string,
    targetRole: string,
    dataUrl?: string
  ): Promise<boolean> => {
    try {
      const res = await resumesApi.upload(
        {
          fileName,
          fileSizeLabel,
          ...(targetRole.trim() ? { targetRole: targetRole.trim() } : {}),
          ...(dataUrl ? { dataUrl } : {}),
        },
        effectiveToken
      );
      setState((prev) => ({
        ...prev,
        resumes: [res.resume, ...prev.resumes],
      }));
      void refreshFeed();
      showToast(`Uploaded ${res.resume.fileName}`);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload resume');
      return false;
    }
  };

  const setPrimaryResume = async (id: string): Promise<boolean> => {
    try {
      const res = await resumesApi.promotePrimary(id, effectiveToken);
      setState((prev) => ({ ...prev, resumes: res.resumes }));
      showToast('Primary resume updated');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update primary resume');
      return false;
    }
  };

  const deleteResume = async (id: string): Promise<boolean> => {
    try {
      const res = await resumesApi.remove(id, effectiveToken);
      setState((prev) => ({ ...prev, resumes: res.resumes }));
      void refreshApplications();
      showToast('Resume removed');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove resume');
      return false;
    }
  };

  const fetchResumeContent = async (id: string): Promise<string | null> => {
    try {
      const res = await resumesApi.getContent(id, effectiveToken);
      return res.resume.dataUrl;
    } catch {
      return null;
    }
  };

  const generateInterviewPrep = async (
    payload: AiPrepPayload
  ): Promise<{ ok: boolean; notes?: string; questions?: string[]; error?: string }> => {
    try {
      const res = await aiApi.generateInterviewPrep(payload, effectiveToken);
      return {
        ok: true,
        notes: res.prep.notes,
        questions: res.prep.questions,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'AI prep generation failed.',
      };
    }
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
      await Promise.all([
        refreshApplications(res.token),
        refreshWorkspace(res.token),
      ]);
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
      await Promise.all([
        refreshApplications(res.token),
        refreshWorkspace(res.token),
      ]);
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
    await Promise.all([refreshApplications(null), refreshWorkspace(null)]);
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

  const markAllNotificationsRead = async (): Promise<void> => {
    try {
      const res = await feedApi.markAllNotificationsRead(effectiveToken);
      setState((prev) => ({ ...prev, notifications: res.notifications }));
    } catch {
      showToast('Could not update notifications');
    }
  };

  const markNotificationRead = async (id: string): Promise<void> => {
    try {
      const res = await feedApi.markNotificationRead(id, effectiveToken);
      setState((prev) => ({ ...prev, notifications: res.notifications }));
    } catch {
      // Non-fatal: leave the notification unread for the next attempt.
    }
  };

  const exportWorkspaceBackup = async (): Promise<string | null> => {
    try {
      const [profile, apps, interviews, resumes, activities, notifications] =
        await Promise.all([
          profileApi.getProfile(effectiveToken),
          applicationsApi.list({}, effectiveToken),
          interviewsApi.list(effectiveToken),
          resumesApi.list(effectiveToken),
          feedApi.listActivities(effectiveToken),
          feedApi.listNotifications(effectiveToken),
        ]);
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          profile: {
            user: profile.user,
            settings: profile.settings,
            education: profile.education,
            skillGroups: profile.skillGroups,
          },
          applications: apps.applications,
          interviews: interviews.interviews,
          resumes: resumes.resumes,
          activities: activities.activities,
          notifications: notifications.notifications,
        },
        null,
        2
      );
    } catch {
      return null;
    }
  };

  const resetAllData = async (): Promise<void> => {
    try {
      const [profile, appsRes, interviewsRes, resumesRes, feedRes] = await Promise.all([
        profileApi.resetProfile(effectiveToken),
        applicationsApi.reset(effectiveToken),
        interviewsApi.reset(effectiveToken),
        resumesApi.reset(effectiveToken),
        feedApi.resetFeed(effectiveToken),
      ]);
      setState({
        ...DEFAULT_STATE,
        applications: appsRes.applications,
        interviews: interviewsRes.interviews,
        resumes: resumesRes.resumes,
        activities: feedRes.activities,
        notifications: feedRes.notifications,
        settings: profile.settings,
        education: profile.education,
        skillGroups: profile.skillGroups,
      });
      setAuthUser(profile.user);
      setHasPassword(profile.hasPassword);
      void syncStatsFromServer();
    } catch {
      showToast('Could not reach the backend to reset workspace data');
      return;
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
        deleteInterview,
        aiStatus,
        uploadResume,
        setPrimaryResume,
        deleteResume,
        fetchResumeContent,
        generateInterviewPrep,
        addEducation,
        updateEducation,
        deleteEducation,
        updateSkillGroups,
        updateSettings,
        markAllNotificationsRead,
        markNotificationRead,
        resetAllData,
        exportWorkspaceBackup,
        toastMessage,
        showToast,
        profileLoading,
        profileError,
        refreshProfile,
        workspaceLoading,
        workspaceError,
        refreshWorkspace,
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

