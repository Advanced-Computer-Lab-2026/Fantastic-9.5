// Single source of truth for academic rules and enums (see AGENTS.md).
// Never hardcode these values in models, services or the client.

export const ROLES = ['student', 'advisor', 'coordinator', 'admin'];

export const EMAIL_DOMAINS = {
  student: '@student.guc.edu.eg',
  staff: '@guc.edu.eg',
};

// 1–2 digits, a dash, then 1–5 digits: from 1-1 up to 64-12345
export const STUDENT_ID_PATTERN = /^\d{1,2}-\d{1,5}$/;

export const FACULTIES = ['MET'];
export const MAJORS = ['CS', 'DMET'];
export const MIN_SEMESTER = 1;
export const MAX_SEMESTER = 10;

// German grading scale: 0.7 is the best grade, 5.0 the worst
export const MIN_GPA = 0.7;
export const MAX_GPA = 5.0;

export const STUDENT_TYPES = ['normal', 'advising'];
export const ACADEMIC_STANDINGS = ['good', 'probation'];
// Request kinds an advising student can have waiting for approval. The request records themselves
// arrive in Sprint 2; the directory filter is wired to them through getPendingRequestTypes (student.service.js).
export const PENDING_REQUEST_TYPES = ['slotChange', 'mandatoryCourseRemoval', 'extraHours', 'exitExam', 'graduationPlan'];
export const ADVISING_REASONS = ['probation', 'failedOrUnattended', 'transfer', 'undeclaredMajor'];
export const ENROLLMENT_STATUSES = ['active', 'inactive'];

export const TERM_SEASONS = ['winter', 'spring', 'summer'];
export const TRANSCRIPT_SITTINGS = ['winter', 'spring', 'summer', 'makeup1', 'makeup2'];

export const COURSE_TYPES = ['core', 'elective', 'huma'];
export const COURSE_RECORD_STATUSES = ['passed', 'failed', 'unattended', 'current'];

export const SLOT_TYPES = ['lecture', 'tutorial', 'lab'];
// Curriculum sheet: every 2 contact hours is one weekly session of a group
export const CONTACT_HOURS_PER_SESSION = 2;
// GUC teaching week runs Saturday to Thursday
export const WEEK_DAYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday'];
export const MINUTES_PER_DAY = 24 * 60;

export const PREFERENCE_KINDS = [
  'preferredDay',
  'avoidedDay',
  'dayOff',
  'preferredTimeRange',
  'avoidedTimeRange',
  'preferredGroup',
];

export const WALLET_TRANSACTION_TYPES = ['refundCredit', 'paymentDebit'];
export const WALLET_CURRENCY = 'EGP';
export const WALLET_MINOR_UNIT_FACTOR = 100;

// Labels are derived from schedule actions, never persisted as status fields.
export const SCHEDULE_STATUSES = {
  notStarted: 'Not Started',
  assigned: 'Schedule Assigned',
  draft: 'Draft',
  readyForReview: 'Ready for Student Review',
  processed: 'Processed',
};

// Graduation plans (#103–#107). Credit-hour limits apply to each planned term; they are the
// student's standard allowance unless a separately approved limit exists for that term.
// TEAM: confirm these numbers with the course staff; every check reads them from here.
export const STANDARD_TERM_CREDIT_HOURS = { winter: 34, spring: 34, summer: 12 };
export const PROBATION_CREDIT_HOUR_REDUCTION = 6;
// Elective I and II in semesters 9 and 10 of the MET/DMET curriculum.
export const GRADUATION_ELECTIVES_REQUIRED = 4;
// How many upcoming Winter/Spring/Summer terms a plan may use (four academic years).
export const GRADUATION_PLAN_MAX_TERMS = 12;

// Exit-exam requests (#108). No decision means the request is still pending.
export const EXIT_EXAM_DECISIONS = ['approved', 'rejected'];

// Why a failed course cannot be repeated before graduation (#108).
export const EXIT_EXAM_REASONS = ['notOffered', 'noValidPlacement', 'other'];
