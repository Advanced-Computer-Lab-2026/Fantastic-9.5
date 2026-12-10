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
// Pending-work dashboard (#122) groupings.
export const PENDING_WORK_GROUPINGS = ['studentType', 'requestType', 'advisor'];
export const ADVISING_REASONS = ['probation', 'failedOrUnattended', 'transfer', 'undeclaredMajor'];
export const ENROLLMENT_STATUSES = ['active', 'inactive'];

// Whole-schedule swap request lifecycle (#35). Only 'open' requests are active; the other
// statuses keep history for the workflow status (#6).
export const SWAP_REQUEST_STATUSES = ['open', 'completed', 'withdrawn', 'expired'];

// User-facing labels for the swap request statuses (#38). The stored status stays
// lowercase; only the presentation is capitalised here.
export const SWAP_REQUEST_STATUS_LABELS = {
  open: 'Open',
  completed: 'Completed',
  withdrawn: 'Withdrawn',
  expired: 'Expired',
};

// Schedule activity history (#123): staff actions on an advising schedule that are recorded automatically.
export const SCHEDULE_ACTIVITY_ACTIONS = ['processed', 'reopened'];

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

// ---- Sprint 2 models ------------------------------------------------------------------------
// Decision on a request that has none until staff respond (null = pending). Shared by
// mandatory-course removal (#69) and extra-hours (#87) requests.
export const REQUEST_DECISIONS = ['approved', 'rejected'];

// Advising-student slot-change requests (#40–#48).
export const SLOT_CHANGE_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'];

// Advising-student requests to add a course group that is not in their schedule yet. An approved
// request either enrolls the student (the group had a free seat) or puts them on the group's waitlist.
export const COURSE_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'];
export const COURSE_REQUEST_OUTCOMES = ['enrolled', 'waitlisted'];

// Mandatory-course removal (#64): an incorrect mandatory designation (first/second makeup
// eligibility) or deferral (more than 157 completed hours, restricted CS/Math/Physics pairs).
export const MANDATORY_REMOVAL_REASON_CATEGORIES = ['incorrectDesignation', 'deferral'];
export const MANDATORY_REMOVAL_REASON_TYPES = ['makeup1', 'makeup2', 'completedHours', 'restrictedPair'];
export const MANDATORY_REMOVAL_DEFERRAL_HOURS = 157;
export const SECOND_MAKEUP_MAX_FAILED_COURSES = 2;
export const MANDATORY_REMOVAL_SUBJECT_PREFIXES = ['CSEN', 'MATH', 'PHYS'];

// Credit-hour allowance (#59). Semesters 1–2 are not specified by the requirements.
export const CREDIT_HOUR_ALLOWANCES = [
  { fromSemester: 3, toSemester: 4, hours: 34 },
  { fromSemester: 5, toSemester: 6, hours: 30 },
  { fromSemester: 7, toSemester: 7, hours: 28 },
  { fromSemester: 8, toSemester: MAX_SEMESTER, hours: 24 },
];
// Probation students get 25% fewer hours (decimals rounded up) and can never receive extra hours.
// On the German scale probation is a GPA of 3.7 or worse (numerically 3.7 or above).
export const PROBATION_GPA_THRESHOLD = 3.7;
export const PROBATION_ALLOWANCE_REDUCTION_RATE = 0.25;

// Extra-hours requests (#83–#102). Prices are integer piastres per credit hour.
export const EXTRA_HOUR_KINDS = ['repeated', 'new'];
export const EXTRA_HOUR_PRICES_PIASTRES = { repeated: 100000, new: 80000 };
export const EXTRA_HOURS_MAX_TOTAL_HOURS = 34;
export const EXTRA_HOURS_MAX_ABOVE_ALLOWANCE = 3; // for students not graduating within a year
// Semesters 1–2 have no standard allowance in the requirements; extra-hours checks start from this base.
// TEAM: confirm with the course staff.
export const EXTRA_HOURS_UNDEFINED_ALLOWANCE_HOURS = 18;
export const EXTRA_HOURS_SETTLEMENT_OPTIONS = ['payNow', 'deferred'];
export const EXTRA_HOURS_SETTLEMENT_STATUS = {
  awaiting: 'Awaiting Payment Choice',
  paid: 'Paid',
  deferred: 'Deferred to Next Installment',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};
// The two kinds of extra-hours financial record the finance list and the record
// details show (#98-#101): a payment attempt or a deferred charge.
export const FINANCIAL_RECORD_TYPES = ['payment', 'deferred'];
export const PAYMENT_METHODS = ['wallet', 'gateway'];
export const PAYMENT_ATTEMPT_STATUSES = ['pending', 'succeeded', 'failed', 'cancelled'];
export const DEFERRED_CHARGE_STATUSES = ['outstanding', 'cancelled'];
export const REVERSAL_KINDS = ['refund', 'deferredCancellation'];

// Bachelor project (#60) is taken in Winter or Spring.
export const BACHELOR_PROJECT_SEASONS = ['winter', 'spring'];
export const BACHELOR_PROJECT_CURRICULUM_SEMESTERS = 6;
export const BACHELOR_PROJECT_MAX_FAILED_COURSES = 2;
export const BACHELOR_PROJECT_ENGLISH_CODES = ['AS102', 'SM101', 'CPS402', 'RPW401'];
export const BACHELOR_PROJECT_MAX_CORE_COURSES = 2;
export const BACHELOR_PROJECT_MAX_HUMANITIES = 2;

// Calendar sync (#116).
export const CALENDAR_PROVIDERS = ['google', 'microsoft'];
export const CALENDAR_CONNECTION_STATUSES = ['connected', 'revoked', 'error'];
export const UNIVERSITY_TIMEZONE = 'Africa/Cairo';

// #121: operational defaults; the requirement specifies no lead times.
export const ADVISING_REMINDER_LEAD_HOURS = [72, 24];
export const ADVISING_REMINDER_CHECK_INTERVAL_MS = 60 * 60 * 1000;
export const ADVISING_REMINDER_PREVIEW_STUDENTS = 5;

// #118: the probation warning evaluation runs on its own; it is idempotent per student and term.
export const PROBATION_WARNING_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

// #38: open whole-schedule swap requests become Expired once their term's swap deadline passes.
export const SWAP_EXPIRY_CHECK_INTERVAL_MS = 15 * 60 * 1000;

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

// ---- Seat management: waitlists and graduation-priority seating --------------------------------
// Waitlist entry lifecycle. Only 'waiting' entries hold a place in the queue; the others are history.
// enrolled: given the seat; left: the student left the queue; cancelled: closed because the student got
// another group of the same course component or the group disappeared; expired: the advising deadline passed.
export const WAITLIST_STATUSES = ['waiting', 'enrolled', 'left', 'cancelled', 'expired'];
export const WAITLIST_STATUS_LABELS = {
  waiting: 'Waiting',
  enrolled: 'Enrolled',
  left: 'Left',
  cancelled: 'Closed',
  expired: 'Expired',
};
// Why a waiting student was passed over for a freed seat. They keep their place and are notified once per reason.
export const WAITLIST_SKIP_REASONS = ['clash', 'creditHours', 'ineligible', 'pendingSlotChange', 'bachelorProject'];
// Safety net: freed seats are normally filled straight after the change that frees them.
export const WAITLIST_SWEEP_INTERVAL_MS = 5 * 60 * 1000;
// Graduation-priority seating: what a Coordinator did to the non-priority student, and the reason length.
export const SEAT_MOVE_ACTIONS = ['moved', 'removed'];
export const SEAT_MOVE_REASON_MIN_LENGTH = 10;
export const SEAT_MOVE_REASON_MAX_LENGTH = 500;

// Schedule Copilot (Sprint 3): engine limits, scoring weights and AI usage limits.
export const COPILOT_MAX_OPTIONS = 3;
export const COPILOT_MAX_COURSE_SETS = 12;
export const COPILOT_MAX_OPTIONAL_CANDIDATES = 8;
export const COPILOT_SEARCH_NODE_LIMIT = 200000;
export const COPILOT_RUN_TTL_MINUTES = 30;
export const COPILOT_GENERATE_PER_HOUR = 15; // per staff user
export const COPILOT_INTERPRET_PER_HOUR = 15; // per user (student assistant and note reading)
export const COPILOT_INTERPRET_MIN_CHARS = 5;
export const COPILOT_INTERPRET_MAX_CHARS = 1000; // the note's own limit: the note is what gets interpreted
export const COPILOT_MAX_INTERPRETED_ITEMS = 10;
export const COPILOT_MAX_CONSTRAINTS = 30;
export const COPILOT_NOTE_CONSTRAINT_WEIGHT = 3;
export const COPILOT_WEIGHTS = { hoursUsed: 4, curriculum: 0.3, freeDay: 1.5, gapHour: -0.5, keptSlot: 0.5 };
export const COPILOT_CONSTRAINT_SOURCES = ['preference', 'note'];
export const COPILOT_COURSE_ROLES = ['mandatory', 'locked', 'kept', 'optional'];
export const COPILOT_OPTION_IDS = ['A', 'B', 'C'];
export const COPILOT_OPTION_TAGS = ['bestMatch', 'mostHours', 'mostCompact'];
// Derived on read, never stored: appliedAt → applied, no options → noOptions, otherwise notApplied.
export const COPILOT_RUN_OUTCOMES = ['applied', 'notApplied', 'noOptions'];
// Earliest and latest times an interpreted time range may use (minutes from midnight).
export const COPILOT_TIME_WINDOW = { start: 7 * 60, end: 22 * 60 };

// Teaching periods in Cairo minutes from midnight, followed by three after-hours periods.
export const CAMPUS_REGULAR_PERIOD_COUNT = 5;
export const CAMPUS_PERIODS = [
  [495, 585], [600, 690], [705, 795], [825, 915], [945, 1035],
  [1035, 1125], [1125, 1215], [1215, 1305],
];
