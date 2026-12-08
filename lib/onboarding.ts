import fs from 'fs';
import path from 'path';

export type OnboardingStatus = 'Pending' | 'Submitted' | 'Verified' | 'Rejected';

export interface EducationEntry {
  qualification: string;
  institution: string;
  passingYear: string;
  percentage: string;
  docUrl: string;
}

export interface OnboardingData {
  id?: number;
  companyId?: number;
  userId?: number;
  status: OnboardingStatus;
  submittedAt: string | null;
  verifiedAt: string | null;
  verifiedBy: number | null;
  verifiedByName?: string | null;
  hrRemarks: string | null;

  // Personal
  fullName: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  maritalStatus: string;
  nationality: string;
  personalEmail: string;
  phone: string;
  alternatePhone: string;
  photoUrl: string;

  // Family & Emergency
  fatherName: string;
  fatherOccupation: string;
  motherName: string;
  motherOccupation: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;

  // Address
  currentAddress: string;
  currentCity: string;
  currentState: string;
  currentPincode: string;
  sameAsCurrent: boolean;
  permanentAddress: string;
  permanentCity: string;
  permanentState: string;
  permanentPincode: string;

  // Identity & KYC
  aadhaarNumber: string;
  aadhaarDocUrl: string;
  panNumber: string;
  panDocUrl: string;
  passportNumber: string;
  idProofType: string;
  idProofNumber: string;
  idProofDocUrl: string;

  // Bank & Payroll
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  bankBranch: string;
  uanNumber: string;
  cancelledChequeUrl: string;

  // Education & Experience
  highestQualification: string;
  institutionName: string;
  passingYear: string;
  educations: EducationEntry[];
  previousEmployer: string;
  previousDesignation: string;
  totalExperience: string;
  educationDocUrl: string;
  experienceDocUrl: string;

  declarationAccepted: boolean;
}

export function emptyOnboardingData(user?: { name?: string; email?: string; phone?: string }): OnboardingData {
  return {
    status: 'Pending',
    submittedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    hrRemarks: null,
    fullName: user?.name || '',
    dateOfBirth: '',
    gender: '',
    bloodGroup: '',
    maritalStatus: '',
    nationality: 'Indian',
    personalEmail: user?.email || '',
    phone: user?.phone || '',
    alternatePhone: '',
    photoUrl: '',
    fatherName: '',
    fatherOccupation: '',
    motherName: '',
    motherOccupation: '',
    emergencyContactName: '',
    emergencyContactRelation: '',
    emergencyContactPhone: '',
    currentAddress: '',
    currentCity: '',
    currentState: '',
    currentPincode: '',
    sameAsCurrent: false,
    permanentAddress: '',
    permanentCity: '',
    permanentState: '',
    permanentPincode: '',
    aadhaarNumber: '',
    aadhaarDocUrl: '',
    panNumber: '',
    panDocUrl: '',
    passportNumber: '',
    idProofType: 'Driving License',
    idProofNumber: '',
    idProofDocUrl: '',
    bankName: '',
    accountHolderName: user?.name || '',
    accountNumber: '',
    ifscCode: '',
    bankBranch: '',
    uanNumber: '',
    cancelledChequeUrl: '',
    highestQualification: '',
    institutionName: '',
    passingYear: '',
    educations: [
      { qualification: '', institution: '', passingYear: '', percentage: '', docUrl: '' },
    ],
    previousEmployer: '',
    previousDesignation: '',
    totalExperience: '',
    educationDocUrl: '',
    experienceDocUrl: '',
    declarationAccepted: false,
  };
}

export function rowToOnboardingData(r: any, fallbackUser?: { name?: string; email?: string; phone?: string }): OnboardingData {
  if (!r) return emptyOnboardingData(fallbackUser);

  const fmtDate = (d: any) => (d ? String(d).split('T')[0] : '');

  return {
    id: r.id,
    companyId: r.company_id,
    userId: r.user_id,
    status: (r.status || 'Pending') as OnboardingStatus,
    submittedAt: r.submitted_at ? String(r.submitted_at) : null,
    verifiedAt: r.verified_at ? String(r.verified_at) : null,
    verifiedBy: r.verified_by ?? null,
    verifiedByName: r.verified_by_name ?? null,
    hrRemarks: r.hr_remarks ?? null,

    fullName: r.full_name ?? fallbackUser?.name ?? '',
    dateOfBirth: fmtDate(r.date_of_birth),
    gender: r.gender ?? '',
    bloodGroup: r.blood_group ?? '',
    maritalStatus: r.marital_status ?? '',
    nationality: r.nationality ?? 'Indian',
    personalEmail: r.personal_email ?? fallbackUser?.email ?? '',
    phone: r.phone ?? fallbackUser?.phone ?? '',
    alternatePhone: r.alternate_phone ?? '',
    photoUrl: r.photo_url ?? '',

    fatherName: r.father_name ?? '',
    fatherOccupation: r.father_occupation ?? '',
    motherName: r.mother_name ?? '',
    motherOccupation: r.mother_occupation ?? '',
    emergencyContactName: r.emergency_contact_name ?? '',
    emergencyContactRelation: r.emergency_contact_relation ?? '',
    emergencyContactPhone: r.emergency_contact_phone ?? '',

    currentAddress: r.current_address ?? '',
    currentCity: r.current_city ?? '',
    currentState: r.current_state ?? '',
    currentPincode: r.current_pincode ?? '',
    sameAsCurrent: Boolean(r.same_as_current),
    permanentAddress: r.permanent_address ?? '',
    permanentCity: r.permanent_city ?? '',
    permanentState: r.permanent_state ?? '',
    permanentPincode: r.permanent_pincode ?? '',

    aadhaarNumber: r.aadhaar_number ?? '',
    aadhaarDocUrl: r.aadhaar_doc_url ?? '',
    panNumber: r.pan_number ?? '',
    panDocUrl: r.pan_doc_url ?? '',
    passportNumber: r.passport_number ?? '',
    idProofType: r.id_proof_type ?? 'Driving License',
    idProofNumber: r.id_proof_number ?? '',
    idProofDocUrl: r.id_proof_doc_url ?? '',

    bankName: r.bank_name ?? '',
    accountHolderName: r.account_holder_name ?? '',
    accountNumber: r.account_number ?? '',
    ifscCode: r.ifsc_code ?? '',
    bankBranch: r.bank_branch ?? '',
    uanNumber: r.uan_number ?? '',
    cancelledChequeUrl: r.cancelled_cheque_url ?? '',

    highestQualification: r.highest_qualification ?? '',
    institutionName: r.institution_name ?? '',
    passingYear: r.passing_year ?? '',
    educations: (() => {
      if (r.educations_json) {
        try {
          const parsed = JSON.parse(r.educations_json);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.slice(0, 3).map((ed: any) => ({
              qualification: ed?.qualification ?? '',
              institution: ed?.institution ?? '',
              passingYear: ed?.passingYear ?? '',
              percentage: ed?.percentage ?? '',
              docUrl: ed?.docUrl ?? '',
            }));
          }
        } catch {}
      }
      return [
        {
          qualification: r.highest_qualification ?? '',
          institution: r.institution_name ?? '',
          passingYear: r.passing_year ?? '',
          percentage: '',
          docUrl: r.education_doc_url ?? '',
        },
      ];
    })(),
    previousEmployer: r.previous_employer ?? '',
    previousDesignation: r.previous_designation ?? '',
    totalExperience: r.total_experience ?? '',
    educationDocUrl: r.education_doc_url ?? '',
    experienceDocUrl: r.experience_doc_url ?? '',

    declarationAccepted: Boolean(r.declaration_accepted),
  };
}

export function saveOnboardingFileToPublic(prefix: string, val?: string | null): string {
  if (!val) return '';
  if (!val.startsWith('data:')) return val; // already a URL or path

  try {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'onboarding');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const match = val.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return val;

    const mime = match[1].toLowerCase();
    let ext = 'bin';
    if (mime.includes('pdf')) ext = 'pdf';
    else if (mime.includes('png')) ext = 'png';
    else if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
    else if (mime.includes('webp')) ext = 'webp';

    const buffer = Buffer.from(match[2], 'base64');
    const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
    const uniqueName = `${Date.now()}_${cleanPrefix}.${ext}`;
    const fullPath = path.join(uploadDir, uniqueName);
    fs.writeFileSync(fullPath, buffer);
    return `/uploads/onboarding/${uniqueName}`;
  } catch (err) {
    console.error('Failed to save onboarding file:', err);
    return val;
  }
}
