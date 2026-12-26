import { useCallback, useEffect, useState } from 'react';
import { useCareer } from '../store/CareerContext';
import type { ApplicationSortOption } from '../services/applicationsApi';
import { Application, ApplicationStatus } from '../types/career';
import { formatShortDate, getStatusStyle } from '../utils/formatters';

interface ApplicationsListViewProps {
  statusFilter: ApplicationStatus | 'All';
  onStatusFilterChange: (status: ApplicationStatus | 'All') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const FILTER_OPTIONS: (ApplicationStatus | 'All')[] = [
  'All',
  'Applied',
  'Shortlisted',
  'Interview',
  'Selected',
  'Rejected',
];

const PAGE_SIZE = 5;

export function ApplicationsListView({
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchChange,
}: ApplicationsListViewProps) {
  const {
    applications,
    applicationsLoading,
    applicationsError,
    fetchApplicationsPage,
    openApplicationDetails,
    openEditApplication,
    openAddApplication,
    deleteApplication,
  } = useCareer();

  const [sortBy, setSortBy] = useState<ApplicationSortOption>('recent');
  const [page, setPage] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [rows, setRows] = useState<Application[]>(applications.slice(0, PAGE_SIZE));
  const [totalCount, setTotalCount] = useState<number>(applications.length);
  const [totalPages, setTotalPages] = useState<number>(
    Math.max(1, Math.ceil(applications.length / PAGE_SIZE))
  );
  const [pageLoading, setPageLoading] = useState<boolean>(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const loadPage = useCallback(async () => {
    setPageLoading(true);
    try {
      const res = await fetchApplicationsPage({
        status: statusFilter,
        q: searchQuery,
        sort: sortBy,
        page,
        limit: PAGE_SIZE,
      });
      setRows(res.applications);
      setTotalCount(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
      if (res.pagination.page !== page) {
        setPage(res.pagination.page);
      }
      setPageError(null);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Unable to load applications.');
    } finally {
      setPageLoading(false);
    }
  }, [fetchApplicationsPage, statusFilter, searchQuery, sortBy, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPage();
    }, searchQuery.trim() ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [loadPage, searchQuery, applications.length]);

  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const handleFilterClick = (opt: ApplicationStatus | 'All') => {
    onStatusFilterChange(opt);
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Filter & Search Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-surface-container-lowest dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-outline-variant dark:border-slate-800">
        {/* Status Filter Segmented Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleFilterClick(opt)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low dark:bg-slate-800 text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-700'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {/* Mobile Search + Sort Dropdown */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative sm:hidden">
            <span className="material-symbols-outlined absolute left-3 top-2.5 text-outline text-[18px]">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
              placeholder="Search company or role..."
              className="w-full pl-9 pr-4 py-2 bg-surface-container-low dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg text-sm text-on-surface dark:text-slate-100"
            />
          </div>

          <div className="relative w-full sm:w-52">
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as ApplicationSortOption);
                setPage(1);
              }}
              aria-label="Sort applications"
              className="w-full bg-surface-container-low dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary appearance-none pr-8"
            >
              <option value="recent">Sort by: Recent</option>
              <option value="company">Company Name</option>
              <option value="followup">Follow-up Date</option>
              <option value="status">Status</option>
            </select>
            <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-outline text-[18px] pointer-events-none">
              expand_more
            </span>
          </div>
        </div>
      </div>

      {(pageError || applicationsError) && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2"
        >
          <span>{pageError || applicationsError}</span>
          <button
            type="button"
            onClick={() => void loadPage()}
            className="font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Applications Table Card */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl shadow-sm border border-outline-variant dark:border-slate-800 overflow-hidden">
        {(pageLoading || applicationsLoading) && rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-on-surface-variant dark:text-slate-400">
            Loading applications...
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-surface-container dark:bg-slate-800 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined">work_off</span>
            </div>
            <h3 className="font-display font-semibold text-base text-on-surface dark:text-slate-100">
              No matching applications
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400 max-w-md">
              {searchQuery || statusFilter !== 'All'
                ? 'Try clearing your search or switching status filters to view your applications.'
                : 'Start tracking your job search by adding your first application.'}
            </p>
            <div className="flex items-center gap-3 mt-2">
              {(searchQuery || statusFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    onStatusFilterChange('All');
                    onSearchChange('');
                    setPage(1);
                  }}
                  className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={openAddApplication}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container"
              >
                Add Application
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-800 text-on-surface-variant dark:text-slate-400 text-xs font-bold">
                    <th className="p-4">Company &amp; Role</th>
                    <th className="p-4">Date Applied</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Follow-up Date</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60 dark:divide-slate-800 text-sm">
                  {rows.map((app) => {
                    const st = getStatusStyle(app.status);
                    return (
                      <tr
                        key={app.id}
                        className="hover:bg-surface-container-low/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => openApplicationDetails(app.id)}
                            className="flex items-center gap-3 text-left group"
                          >
                            <div className="w-10 h-10 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center font-display font-bold text-primary dark:text-inverse-primary shrink-0">
                              <span>{app.company.slice(0, 1).toUpperCase()}</span>
                            </div>
                            <div>
                              <p className="font-bold text-on-surface dark:text-slate-100 group-hover:text-primary dark:group-hover:text-inverse-primary transition-colors">
                                {app.company}
                              </p>
                              <p className="text-on-surface-variant dark:text-slate-400 text-xs">
                                {app.role}
                              </p>
                            </div>
                          </button>
                        </td>
                        <td className="p-4 text-on-surface-variant dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {formatShortDate(app.appliedDate)}
                        </td>
                        <td className="p-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium whitespace-nowrap ${st.badge}`}
                          >
                            {app.status}
                          </span>
                        </td>
                        <td className="p-4 text-on-surface-variant dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {app.status === 'Selected'
                            ? 'Completed'
                            : app.followUpDate
                            ? formatShortDate(app.followUpDate)
                            : 'N/A'}
                        </td>
                        <td className="p-4 text-right">
                          {confirmDeleteId === app.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === app.id}
                                onClick={async () => {
                                  setDeletingId(app.id);
                                  const ok = await deleteApplication(app.id);
                                  setDeletingId(null);
                                  setConfirmDeleteId(null);
                                  if (ok) {
                                    void loadPage();
                                  }
                                }}
                                className="px-2.5 py-1 rounded bg-error text-on-error text-xs font-medium hover:opacity-90 disabled:opacity-60"
                              >
                                {deletingId === app.id ? 'Deleting...' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded border border-outline-variant dark:border-slate-700 text-xs text-on-surface-variant dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openApplicationDetails(app.id)}
                                title="View Details"
                                aria-label={`View ${app.company}`}
                                className="p-1.5 hover:bg-surface-variant dark:hover:bg-slate-800 rounded-lg text-on-surface-variant dark:text-slate-400 hover:text-primary transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  visibility
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditApplication(app.id)}
                                title="Edit"
                                aria-label={`Edit ${app.company}`}
                                className="p-1.5 hover:bg-surface-variant dark:hover:bg-slate-800 rounded-lg text-on-surface-variant dark:text-slate-400 hover:text-primary transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(app.id)}
                                title="Delete"
                                aria-label={`Delete ${app.company}`}
                                className="p-1.5 hover:bg-error-container/60 dark:hover:bg-rose-950/50 rounded-lg text-on-surface-variant dark:text-slate-400 hover:text-error transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  delete
                                </span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Table Footer / Pagination */}
            <div className="flex items-center justify-between p-4 bg-surface-container-low dark:bg-slate-800/60 border-t border-outline-variant dark:border-slate-800 text-xs text-on-surface-variant dark:text-slate-400">
              <p className="tabular-nums">
                Showing {startIdx + 1}-{Math.min(startIdx + PAGE_SIZE, totalCount)} of{' '}
                {totalCount} applications
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 rounded-lg disabled:opacity-45 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 rounded-lg disabled:opacity-45 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
