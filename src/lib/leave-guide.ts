import { LeaveType } from '@/contexts/LeaveContext';

// ---------------------------------------------------------------------------
// Leave guide — based on the "Instructions and Requirements" of CS Form No. 6,
// Revised 2020 (CSC Omnibus Rules on Leave, as amended by CSC MC No. 05, s. 2021),
// plus MSU's own requirements from the panel (Study and Maternity Leave).
// Used by the Leave Guide dialog and the "About this leave" box on Apply Leave.
// ---------------------------------------------------------------------------

export interface LeaveGuideEntry {
  /** Number of days allowed, as shown to employees. */
  days: string;
  /** One-line explanation of what the leave is for. */
  summary: string;
  /** When / how to file. */
  filing: string;
  /** Documents to attach. */
  requirements: string[];
  /** Files that MUST be attached before the form can be submitted. */
  requiredUploads?: string[];
  /** Who checks the documents before approving. */
  checkedBy?: string;
  /** Only this sex may file the leave. */
  sex?: 'male' | 'female';
  /** Category shown in the guide. */
  category: 'Regular' | 'Special' | 'Other';
}

export const leaveGuide: Partial<Record<LeaveType, LeaveGuideEntry>> = {
  vacation: {
    category: 'Regular',
    days: 'Based on earned credits (1.25 days/month)',
    summary: 'Personal time off for rest, travel, or personal matters.',
    filing: 'File at least 5 days before your start date, whenever possible.',
    requirements: [
      'Accomplished leave application',
      'If going abroad: clearance from money, property and work-related accountabilities',
    ],
  },
  forced: {
    category: 'Regular',
    days: '5 working days per year',
    summary: 'The mandatory 5-day vacation leave everyone with 10+ VL credits must take each year.',
    filing: 'Scheduled within the year. Unused forced leave is forfeited.',
    requirements: [
      'Accomplished leave application',
      'Cancellation by the head of office due to work exigency is not deducted from credits',
    ],
  },
  sick: {
    category: 'Regular',
    days: 'Based on earned credits (1.25 days/month)',
    summary: 'Time off because you are sick or injured, or for a medical check-up.',
    filing: 'File immediately upon your return to work. May also be filed in advance (e.g. scheduled surgery).',
    requirements: [
      'Medical certificate if filed in advance or if the leave exceeds 5 days',
      'If you did not consult a doctor: an affidavit stating the illness',
    ],
  },
  special_privilege: {
    category: 'Regular',
    days: '3 working days per year (non-cumulative)',
    summary: 'For birthdays, anniversaries, graduations, enrollment, hospitalization of family, relocation, and other personal milestones.',
    filing: 'File at least 1 week before, except in emergencies.',
    requirements: [
      'Accomplished leave application',
      'If going abroad: clearance from money, property and work-related accountabilities',
    ],
  },
  maternity: {
    category: 'Special',
    sex: 'female',
    days: '105 days (+15 days for solo parents)',
    summary: 'Paid leave for pregnancy, childbirth, or miscarriage/emergency termination of pregnancy (60 days).',
    filing: 'Notify the agency at least 30 days before, whenever possible.',
    requirements: [
      'Clearance (money, property and work-related accountabilities)',
      'Medical certificate / proof of pregnancy (ultrasound or doctor’s certificate with expected delivery date)',
      'Notice of Allocation of Maternity Leave Credits (CS Form No. 6a), if you will allocate up to 7 days',
    ],
    requiredUploads: ['Clearance', 'Medical certificate'],
    checkedBy: 'HR confirms the clearance and medical certificate',
  },
  paternity: {
    category: 'Special',
    sex: 'male',
    days: '7 working days',
    summary: 'For a married male employee during the first 4 deliveries of his legitimate spouse.',
    filing: 'Avail within 60 days from the delivery.',
    requirements: [
      'Proof of child’s delivery (birth certificate or medical certificate)',
      'Marriage contract',
    ],
  },
  solo_parent: {
    category: 'Special',
    days: '7 working days per year',
    summary: 'For solo parents who have rendered at least 1 year of service.',
    filing: 'File at least 5 days in advance, whenever possible.',
    requirements: ['Updated Solo Parent Identification Card'],
  },
  study: {
    category: 'Special',
    days: 'Up to 6 months',
    summary: 'Paid leave to finish a master’s degree or prepare for a bar or board exam.',
    filing: 'File in advance. The employee must meet the agency’s internal requirements.',
    requirements: [
      'Recommendation from the Dean',
      'Letter of intent',
      'Contract between the agency head and the employee (service obligation)',
      'Permanent appointment with at least 2 years of service',
      'At least Very Satisfactory performance in the last 2 rating periods',
      'No pending administrative or criminal case and no current scholarship grant',
    ],
    requiredUploads: ['Recommendation from the Dean', 'Letter of intent'],
    checkedBy: 'Checked by HR and OVCAA',
  },
  vawc: {
    category: 'Special',
    days: '10 working days',
    summary: 'For women employees who are victims of violence under R.A. 9262, for medical, legal or related needs.',
    filing: 'File in advance or immediately upon return.',
    requirements: [
      'Barangay Protection Order (BPO), or Temporary/Permanent Protection Order (TPO/PPO) from the court',
      'If none: certification that a BPO/TPO/PPO application has been filed',
      'If none of the above: police report and medical certificate',
    ],
  },
  rehabilitation: {
    category: 'Special',
    days: 'Up to 6 months',
    summary: 'For injuries or wounds sustained while performing official duties.',
    filing: 'Apply within 1 week from the accident, unless a longer period is warranted.',
    requirements: [
      'Letter request with supporting reports, e.g. police report',
      'Medical certificate on the injuries, treatment and recovery period',
      'Written concurrence of a government physician if a private physician attended',
    ],
  },
  special_emergency: {
    category: 'Special',
    days: 'Up to 5 working days per year',
    summary: 'For employees directly affected by natural calamities or disasters.',
    filing: 'Avail within 30 days from the calamity, straight or staggered.',
    requirements: ['Proof of residence in an area declared under a state of calamity'],
  },
  calamity: {
    category: 'Special',
    days: 'Up to 5 working days per year',
    summary: 'For employees affected by a calamity declared by the proper government agency.',
    filing: 'Avail within 30 days from the calamity, straight or staggered.',
    requirements: ['Proof that the area was declared under a state of calamity, and other proofs as needed'],
  },
  adoption: {
    category: 'Special',
    days: '60 days (female) / 7 days (male)',
    summary: 'For employees who adopt a child under R.A. 8552.',
    filing: 'File in advance.',
    requirements: ['Authenticated Pre-Adoptive Placement Authority issued by the DSWD'],
  },
  terminal: {
    category: 'Other',
    days: 'All accumulated leave credits',
    summary: 'Cash value of your accumulated leave credits upon separation from service.',
    filing: 'File upon resignation, retirement, or separation.',
    requirements: ['Proof of resignation, retirement, or separation from service'],
  },
  other: {
    category: 'Other',
    days: 'Depends on the leave',
    summary: 'Any leave not listed above. Specify the type of leave in the form.',
    filing: 'Follow the rules of the leave you specify.',
    requirements: ['Documents required by the specific leave'],
  },
};

export const monetizationGuide = {
  days: 'At least 10 days VL credits must remain after monetizing',
  summary: 'Convert unused VL/SL credits to cash: Salary × days × 0.0481927.',
  filing: 'Only open in January (start of the year) and December (end of the year).',
  requirements: [
    'Letter request to the head of agency with valid reasons if monetizing 50% or more of your credits',
  ],
};

/** Months (1-12) when monetization is open. Keep in sync with backend config/leaveRules.js. */
export const MONETIZATION_MONTHS = [1, 12];