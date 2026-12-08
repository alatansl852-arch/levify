// =============================================================================
// Levify — shared leave rules (used by routes/leave.js and routes/mobile.js)
// Every panel rule lives here so web and mobile always behave the same.
// =============================================================================

// Leave-type labels sent by web/mobile → one internal key.
const LABEL_TO_KEY = {
  'vacation leave': 'vacation',
  'sick leave': 'sick',
  'special privilege leave': 'special_privilege',
  'forced leave': 'forced',
  'mandatory/forced leave': 'forced',
  'maternity leave': 'maternity',
  'paternity leave': 'paternity',
  'solo parent leave': 'solo_parent',
  'study leave': 'study',
  'vawc leave': 'vawc',
  '10-day vawc leave': 'vawc',
  'rehabilitation leave': 'rehabilitation',
  'rehabilitation privilege': 'rehabilitation',
  'special emergency leave': 'special_emergency',
  'adoption leave': 'adoption',
  'calamity leave': 'calamity',
  'terminal leave': 'terminal',
  'other': 'other',
};

const VALID_KEYS = new Set(Object.values(LABEL_TO_KEY));

/** Resolves the internal key. Prefers the explicit key sent by the client
 *  ("Other" leave stores free text as its label, so the label alone isn't enough). */
const resolveLeaveKey = (leaveTypeKey, leaveTypeLabel) => {
  if (leaveTypeKey && VALID_KEYS.has(String(leaveTypeKey))) return String(leaveTypeKey);
  const k = LABEL_TO_KEY[String(leaveTypeLabel || '').trim().toLowerCase()];
  return k || 'other';
};

// Maternity is for female employees only; Paternity for male employees only.
const SEX_RESTRICTED = { maternity: 'female', paternity: 'male' };

// Temporary employees are not allowed to avail of "Other" leave.
const TEMPORARY_BLOCKED = ['other'];

// Monetization is only open at the start or end of the year (January, December).
const MONETIZATION_MONTHS = [1, 12];

// Minimum number of attached files per leave type.
const REQUIRED_ATTACHMENTS = {
  maternity: { count: 2, docs: ['Clearance', 'Medical certificate'] },
  study: { count: 2, docs: ['Recommendation from the Dean', 'Letter of intent'] },
};

// Who must confirm the documents before approving.
const HR_MUST_VERIFY = ['maternity', 'study'];
const OVCAA_MUST_VERIFY = ['study'];

const isTemporary = (employmentType) =>
  String(employmentType || '').trim().toLowerCase() === 'temporary';

const isFacultyType = (employeeType) => {
  const t = String(employeeType || '').trim().toLowerCase();
  return t === 'teaching' || t === 'faculty';
};

/** Current month (1-12) in Philippine time, regardless of the server's timezone. */
const currentManilaMonth = () =>
  Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila', month: 'numeric' }));

const isMonetizationOpen = () => MONETIZATION_MONTHS.includes(currentManilaMonth());

const MONETIZATION_CLOSED_MESSAGE =
  'Monetization of leave credits is only available in January (start of the year) and December (end of the year).';

/** Leave-type keys this employee may NOT file. */
const getBlockedKeys = ({ sex, employmentType }) => {
  const blocked = new Set();
  const s = String(sex || '').toLowerCase();
  if (s === 'male') blocked.add('maternity');
  if (s === 'female') blocked.add('paternity');
  if (isTemporary(employmentType)) TEMPORARY_BLOCKED.forEach((k) => blocked.add(k));
  return [...blocked];
};

/** Returns an error message, or null if the employee may file this leave. */
const checkEligibility = ({ key, sex, employmentType }) => {
  const s = String(sex || '').toLowerCase();
  if (SEX_RESTRICTED[key] && s && SEX_RESTRICTED[key] !== s) {
    return key === 'maternity'
      ? 'Maternity Leave is only available to female employees.'
      : 'Paternity Leave is only available to male employees.';
  }
  if (isTemporary(employmentType) && TEMPORARY_BLOCKED.includes(key)) {
    return 'Temporary employees are not allowed to avail of Other leave.';
  }
  return null;
};

/** Returns an error message if required documents are missing, else null. */
const checkAttachments = (key, fileCount) => {
  const req = REQUIRED_ATTACHMENTS[key];
  if (req && (fileCount || 0) < req.count) {
    return `This leave requires ${req.count} attachments: ${req.docs.join(' and ')}.`;
  }
  return null;
};

// -----------------------------------------------------------------------------
// Approval routing
//   Faculty (teaching):     HR → OVCAA → OVCAF   (OVCAA handles faculty leave)
//   Staff (non-teaching):   HR → OVCAF           (staff leave is handled by HR)
// -----------------------------------------------------------------------------
const getApprovalChain = (employeeType) =>
  isFacultyType(employeeType) ? ['hr', 'ovcaa', 'ovcaf'] : ['hr', 'ovcaf'];

/** Next approver after `role`, or null when `role` is the final approver. */
const getNextApprover = (role, employeeType) => {
  const chain = getApprovalChain(employeeType);
  const i = chain.indexOf(role);
  return i >= 0 && i < chain.length - 1 ? chain[i + 1] : null;
};

const ROLE_LABELS = { hr: 'HR', ovcaa: 'OVCAA', ovcaf: 'OVCAF' };

module.exports = {
  resolveLeaveKey,
  SEX_RESTRICTED,
  TEMPORARY_BLOCKED,
  MONETIZATION_MONTHS,
  MONETIZATION_CLOSED_MESSAGE,
  REQUIRED_ATTACHMENTS,
  HR_MUST_VERIFY,
  OVCAA_MUST_VERIFY,
  isTemporary,
  isFacultyType,
  isMonetizationOpen,
  getBlockedKeys,
  checkEligibility,
  checkAttachments,
  getApprovalChain,
  getNextApprover,
  ROLE_LABELS,
};