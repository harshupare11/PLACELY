import React, { useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useCareer } from '../store/CareerContext';
import { SkillGroup } from '../types/career';
import { downloadResumeFile } from '../utils/formatters';

interface ResumesProfileViewProps {
  mode: 'resumes' | 'profile';
}

export function ResumesProfileView({ mode }: ResumesProfileViewProps) {
  const {
    resumes,
    education,
    skillGroups,
    settings,
    uploadResume,
    setPrimaryResume,
    deleteResume,
    addEducation,
    deleteEducation,
    updateSkillGroups,
    setActiveTab,
    showToast,
  } = useCareer();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [targetRoleInput, setTargetRoleInput] = useState('');

  // Education Modal State
  const [eduModalOpen, setEduModalOpen] = useState(false);
  const [degree, setDegree] = useState('');
  const [institution, setInstitution] = useState('');
  const [period, setPeriod] = useState('');
  const [eduDetails, setEduDetails] = useState('');

  // Skills Modal State
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [skillsDraft, setSkillsDraft] = useState<SkillGroup[]>(skillGroups);
  const [newSkillText, setNewSkillText] = useState<Record<string, string>>({});

  const processFile = (file: File) => {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    const sizeLabel = Number(sizeMb) < 0.1 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${sizeMb} MB`;
    const roleLabel = targetRoleInput.trim() || 'Targeted resume version';

    if (file.size <= 1_500_000) {
      const reader = new FileReader();
      reader.onload = () => {
        uploadResume(
          file.name,
          sizeLabel,
          roleLabel,
          typeof reader.result === 'string' ? reader.result : undefined
        );
        setTargetRoleInput('');
      };
      reader.readAsDataURL(file);
    } else {
      uploadResume(file.name, sizeLabel, roleLabel);
      setTargetRoleInput('');
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleAddEducation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!degree.trim() || !institution.trim()) return;
    addEducation({
      degree: degree.trim(),
      institution: institution.trim(),
      period: period.trim() || 'Present',
      details: eduDetails.trim(),
    });
    setDegree('');
    setInstitution('');
    setPeriod('');
    setEduDetails('');
    setEduModalOpen(false);
  };

  const openSkillsEditor = () => {
    setSkillsDraft(skillGroups.map((g) => ({ ...g, skills: [...g.skills] })));
    setSkillsModalOpen(true);
  };

  const handleAddSkillToGroup = (groupId: string) => {
    const val = (newSkillText[groupId] || '').trim();
    if (!val) return;
    setSkillsDraft((prev) =>
      prev.map((g) =>
        g.id === groupId && !g.skills.includes(val)
          ? { ...g, skills: [...g.skills, val] }
          : g
      )
    );
    setNewSkillText((prev) => ({ ...prev, [groupId]: '' }));
  };

  const handleRemoveSkill = (groupId: string, skill: string) => {
    setSkillsDraft((prev) =>
      prev.map((g) =>
        g.id === groupId ? { ...g, skills: g.skills.filter((s) => s !== skill) } : g
      )
    );
  };

  const profileHeaderSection = mode === 'profile' && (
    <section className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-6 md:p-8 border border-outline-variant dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
      <div className="flex items-center gap-5">
        <Avatar name={settings.name} sizeClass="w-16 h-16" />
        <div>
          <h2 className="text-2xl font-display font-bold text-on-surface dark:text-slate-100">
            {settings.name}
          </h2>
          <p className="text-sm font-medium text-primary dark:text-inverse-primary">
            {settings.headline}
          </p>
          <p className="text-xs text-on-surface-variant dark:text-slate-400 mt-1">
            {settings.location} · {settings.email} · {settings.accountTier}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setActiveTab('settings')}
        className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
      >
        Edit Account Info
      </button>
    </section>
  );

  const uploadSection = (
    <section className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-6 md:p-8 border border-outline-variant dark:border-slate-800 shadow-sm flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h2 className="text-xl font-display font-bold text-on-surface dark:text-slate-100">
            Secure Private Resume Upload
          </h2>
          <p className="text-sm text-on-surface-variant dark:text-slate-400">
            Upload your latest PDF or DOCX resume versions securely for quick application tracking.
          </p>
        </div>
        <span className="px-3 py-1 bg-surface-container dark:bg-slate-800 rounded text-xs text-primary dark:text-inverse-primary font-bold flex items-center gap-1.5 whitespace-nowrap">
          <span className="material-symbols-outlined text-[16px]">lock</span>
          Local Private Storage
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={targetRoleInput}
          onChange={(e) => setTargetRoleInput(e.target.value)}
          placeholder="Optional target role note (e.g. Targeted for Staff Frontend Roles)"
          className="flex-1 px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 md:p-10 flex flex-col items-center justify-center gap-4 transition-colors cursor-pointer group ${
          isDragging
            ? 'border-primary bg-surface-container dark:bg-slate-800'
            : 'border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-800/50 hover:bg-surface-container dark:hover:bg-slate-800'
        }`}
      >
        <div className="w-14 h-14 rounded-full bg-surface-container-high dark:bg-slate-700 flex items-center justify-center text-primary dark:text-inverse-primary group-hover:scale-105 transition-transform">
          <span className="material-symbols-outlined text-3xl">cloud_upload</span>
        </div>
        <div className="text-center">
          <p className="text-base font-bold text-on-surface dark:text-slate-100">
            Drag &amp; drop your resume PDF here, or{' '}
            <span className="text-primary dark:text-inverse-primary underline">browse files</span>
          </p>
          <p className="text-xs text-on-surface-variant dark:text-slate-400 mt-1">
            Supports PDF, DOCX up to 10MB
          </p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className="px-6 py-2 bg-primary text-on-primary rounded-lg text-sm font-bold shadow-sm hover:bg-primary-container transition-colors"
        >
          Select File
        </button>
      </div>
    </section>
  );

  const resumeListSection = (
    <section className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-6 md:p-8 border border-outline-variant dark:border-slate-800 shadow-sm flex flex-col gap-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-display font-bold text-on-surface dark:text-slate-100">
            Uploaded Resume Versions
          </h2>
          <p className="text-sm text-on-surface-variant dark:text-slate-400">
            Manage your targeted resume iterations for different roles.
          </p>
        </div>
        <span className="text-sm font-medium text-on-surface-variant dark:text-slate-400 tabular-nums">
          {resumes.length} {resumes.length === 1 ? 'version' : 'versions'} stored
        </span>
      </div>

      <div className="flex flex-col gap-4">
        {resumes.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-outline-variant dark:border-slate-700 text-sm text-on-surface-variant dark:text-slate-400">
            No resume versions stored yet. Upload a PDF or DOCX above.
          </div>
        ) : (
          resumes.map((res) => (
            <div
              key={res.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border ${
                res.isPrimary
                  ? 'border-primary/40 bg-surface-container-low dark:bg-slate-800/70'
                  : 'border-outline-variant dark:border-slate-800 bg-surface-container-lowest dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 ${
                    res.isPrimary
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-container dark:bg-slate-800 text-on-surface-variant dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined ${
                      res.isPrimary ? 'material-symbols-filled' : ''
                    }`}
                  >
                    description
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-on-surface dark:text-slate-100 truncate">
                      {res.fileName}
                    </h3>
                    {res.isPrimary && (
                      <span className="px-2 py-0.5 bg-primary text-on-primary rounded text-xs font-bold flex items-center gap-1">
                        <span className="material-symbols-outlined material-symbols-filled text-[13px]">
                          star
                        </span>
                        Primary
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-on-surface-variant dark:text-slate-400 mt-0.5 tabular-nums">
                    {res.uploadedAt} · {res.fileSizeLabel} · {res.targetRole}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => setPrimaryResume(res.id)}
                  title="Set Primary"
                  aria-label={`Set ${res.fileName} as primary`}
                  className={`p-2 rounded-lg hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors ${
                    res.isPrimary
                      ? 'text-primary dark:text-inverse-primary'
                      : 'text-on-surface-variant dark:text-slate-400 hover:text-primary'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined ${
                      res.isPrimary ? 'material-symbols-filled' : ''
                    }`}
                  >
                    star
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadResumeFile(res);
                    showToast(`Downloading ${res.fileName}`);
                  }}
                  title="Download"
                  aria-label={`Download ${res.fileName}`}
                  className="p-2 rounded-lg hover:bg-surface-variant dark:hover:bg-slate-800 text-on-surface-variant dark:text-slate-400 hover:text-on-surface dark:hover:text-white transition-colors"
                >
                  <span className="material-symbols-outlined">download</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteResume(res.id)}
                  title="Delete"
                  aria-label={`Delete ${res.fileName}`}
                  className="p-2 rounded-lg hover:bg-error-container dark:hover:bg-rose-950/50 text-error transition-colors"
                >
                  <span className="material-symbols-outlined">delete</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );

  const educationAndSkillsSection = (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Education Card */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-6 md:p-8 border border-outline-variant dark:border-slate-800 shadow-sm flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-display font-bold text-on-surface dark:text-slate-100">
            Education
          </h2>
          <button
            type="button"
            onClick={() => setEduModalOpen(true)}
            title="Add Education"
            aria-label="Add Education"
            className="p-2 rounded-lg hover:bg-surface-variant dark:hover:bg-slate-800 text-primary dark:text-inverse-primary transition-colors"
          >
            <span className="material-symbols-outlined">add</span>
          </button>
        </div>

        <div className="flex flex-col gap-6">
          {education.map((edu) => (
            <div key={edu.id} className="flex gap-4 items-start justify-between group">
              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-primary dark:text-inverse-primary mt-0.5 shrink-0">
                  <span className="material-symbols-outlined">school</span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-on-surface dark:text-slate-100">
                    {edu.degree}
                  </h3>
                  <p className="text-sm text-on-surface-variant dark:text-slate-400">
                    {edu.institution} · {edu.period}
                  </p>
                  {edu.details && (
                    <p className="text-xs text-on-surface-variant dark:text-slate-400 mt-1">
                      {edu.details}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteEducation(edu.id)}
                title="Remove entry"
                aria-label={`Remove ${edu.degree}`}
                className="p-1.5 rounded-lg opacity-60 hover:opacity-100 text-on-surface-variant hover:text-error transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">delete</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Core Skills Card */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-6 md:p-8 border border-outline-variant dark:border-slate-800 shadow-sm flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-display font-bold text-on-surface dark:text-slate-100">
            Core Skills
          </h2>
          <button
            type="button"
            onClick={openSkillsEditor}
            title="Edit Skills"
            aria-label="Edit Core Skills"
            className="p-2 rounded-lg hover:bg-surface-variant dark:hover:bg-slate-800 text-primary dark:text-inverse-primary transition-colors"
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {skillGroups.map((group) => (
            <div key={group.id}>
              <p className="text-xs font-medium text-on-surface-variant dark:text-slate-400 mb-2">
                {group.category}
              </p>
              <div className="flex flex-wrap gap-2">
                {group.skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-3 py-1 bg-surface-container-low dark:bg-slate-800 text-on-surface dark:text-slate-200 rounded-lg text-xs font-bold"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      {mode === 'profile' ? (
        <>
          {profileHeaderSection}
          {educationAndSkillsSection}
          {resumeListSection}
        </>
      ) : (
        <>
          {uploadSection}
          {resumeListSection}
          {educationAndSkillsSection}
        </>
      )}

      {/* Add Education Modal */}
      {eduModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant dark:border-slate-800">
              <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
                Add Education
              </h3>
              <button
                type="button"
                onClick={() => setEduModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-variant dark:hover:bg-slate-800"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddEducation} className="p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Degree / Program *
                </label>
                <input
                  type="text"
                  required
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  placeholder="e.g. M.S. in Human-Computer Interaction"
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Institution *
                </label>
                <input
                  type="text"
                  required
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="e.g. Carnegie Mellon University"
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Years
                </label>
                <input
                  type="text"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="e.g. 2022 - 2024"
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Highlights / GPA
                </label>
                <input
                  type="text"
                  value={eduDetails}
                  onChange={(e) => setEduDetails(e.target.value)}
                  placeholder="e.g. GPA: 3.9 / 4.0 · Focus on Distributed Systems"
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEduModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Core Skills Modal */}
      {skillsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant dark:border-slate-800">
              <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
                Edit Core Skills
              </h3>
              <button
                type="button"
                onClick={() => setSkillsModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-variant dark:hover:bg-slate-800"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-6 flex flex-col gap-5 max-h-[70vh] overflow-y-auto">
              {skillsDraft.map((group) => (
                <div key={group.id} className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-on-surface-variant dark:text-slate-400">
                    {group.category}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {group.skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-container-low dark:bg-slate-800 text-on-surface dark:text-slate-200 rounded-lg text-xs font-semibold"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => handleRemoveSkill(group.id, skill)}
                          aria-label={`Remove ${skill}`}
                          className="text-on-surface-variant hover:text-error"
                        >
                          <span className="material-symbols-outlined text-[14px]">close</span>
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-1">
                    <input
                      type="text"
                      value={newSkillText[group.id] || ''}
                      onChange={(e) =>
                        setNewSkillText((prev) => ({
                          ...prev,
                          [group.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSkillToGroup(group.id);
                        }
                      }}
                      placeholder={`Add skill to ${group.category}...`}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-xs text-on-surface dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSkillToGroup(group.id)}
                      className="px-3 py-1.5 rounded-lg bg-surface-container dark:bg-slate-800 hover:bg-surface-variant text-xs font-medium text-on-surface dark:text-slate-200"
                    >
                      Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t border-outline-variant dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSkillsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSkillGroups(skillsDraft);
                  setSkillsModalOpen(false);
                }}
                className="px-5 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container"
              >
                Save Skills
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
