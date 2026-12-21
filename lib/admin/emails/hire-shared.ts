export type HireStatus = "draft" | "sent" | "signed";

export const HIRE_STATUS_LABEL: Record<HireStatus, string> = {
  draft: "مسودة",
  sent: "اتبعت",
  signed: "اتوقّع",
};

export type HireRow = {
  id: string;
  fullNameAr: string;
  fullNameEn: string;
  email: string;
  phone: string;
  nationality: string;
  country: string;
  jobTitle: string;
  specialty: string;
  contractStart: string;
  contractEnd: string;
  contractFilename: string;
  hasContract: boolean;
  status: HireStatus;
  emailSentAt: string;
  notes: string;
};
