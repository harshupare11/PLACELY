export interface ResumeItemDto {
  id: string;
  fileName: string;
  uploadedAt: string;
  fileSizeLabel: string;
  targetRole: string;
  isPrimary: boolean;
  hasFile: boolean;
  createdAt: string;
}

export interface CreateResumeInput {
  fileName: string;
  targetRole?: string;
  fileSizeLabel?: string;
  dataUrl?: string;
}

export interface UpdateResumeInput {
  targetRole?: string;
  isPrimary?: boolean;
}

export interface ResumeContentDto {
  id: string;
  fileName: string;
  dataUrl: string | null;
}

