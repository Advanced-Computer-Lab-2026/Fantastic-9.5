// Dummy accounts. Every account uses the same password (printed by the seed).

export const admin = { fullName: 'Tamer Abdelaziz', email: 'admin@guc.edu.eg', role: 'admin' };
export const coordinator = { fullName: 'Mona Saleh', email: 'mona.saleh@guc.edu.eg', role: 'coordinator' };

// `removed: true` → the advisor was taken out of the advising system
export const advisors = [
  { key: 'amr', fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg' },
  { key: 'rana', fullName: 'Rana Mansour', email: 'rana.mansour@guc.edu.eg' },
  { key: 'hossam', fullName: 'Hossam Gad', email: 'hossam.gad@guc.edu.eg' },
  { key: 'dina', fullName: 'Dina Fouad', email: 'dina.fouad@guc.edu.eg' },
  { key: 'sherif', fullName: 'Sherif Nabil', email: 'sherif.nabil@guc.edu.eg' },
];

// Normal students are placed in a standard schedule group of their major/semester.
export const normalStudents = [
  { fullName: 'Ali Hamdy', studentId: '64-10231', major: 'CS', semester: 1, group: 1, gpa: undefined },
  { fullName: 'Farida Nasser', studentId: '64-10877', major: 'CS', semester: 1, group: 2, gpa: undefined },
  { fullName: 'Ziad Sherif', studentId: '64-11302', major: 'DMET', semester: 1, group: 1, gpa: undefined },
  { fullName: 'Malak Ashraf', studentId: '63-8123', major: 'CS', semester: 3, group: 1, gpa: 1.7 },
  { fullName: 'Seif Ramadan', studentId: '63-8871', major: 'DMET', semester: 3, group: 2, gpa: 2.3 },
  { fullName: 'Jana Wagdy', studentId: '62-5540', major: 'CS', semester: 5, group: 1, gpa: 1.3 },
  { fullName: 'Hassan Magdy', studentId: '62-6012', major: 'DMET', semester: 5, group: 1, gpa: 2.0 },
  { fullName: 'Rawan Emad', studentId: '61-4410', major: 'CS', semester: 7, group: 2, gpa: 1.9 },
  { fullName: 'Tarek Samir', studentId: '61-4987', major: 'DMET', semester: 7, group: 1, gpa: 2.7 },
  { fullName: 'Zeyad Moustafa', studentId: '61-15622', major: 'CS', semester: 7, group: 2, gpa: undefined },
  // Deactivated account (#10)
  { fullName: 'Nada Yasser', studentId: '60-3321', major: 'CS', semester: 9, group: 1, gpa: 2.1, isActive: false },
];

// scheduleState: none | draft | readyForReview | processed
// advisor / previousAdvisor refer to advisor keys above
export const advisingStudents = [
  {
    fullName: 'Omar Khaled', studentId: '58-4521', group: 1, major: 'CS', semester: 5, standing: 'probation', gpa: 3.9,
    reason: 'probation', advisor: 'amr', scheduleState: 'processed',
  },
  {
    fullName: 'Mariam Hassan', studentId: '57-3310', group: 2, major: 'DMET', semester: 7, standing: 'good', gpa: 2.3,
    reason: 'failedOrUnattended', advisor: 'amr', scheduleState: 'readyForReview',
  },
  {
    fullName: 'Youssef Adel', studentId: '59-10234', group: 1, major: 'CS', semester: 3, standing: 'probation', gpa: 4.1,
    reason: 'probation', advisor: 'rana', scheduleState: 'draft',
  },
  {
    fullName: 'Nour Samy', studentId: '60-2231', group: 2, major: 'CS', semester: 3, standing: 'good', gpa: 1.9,
    reason: 'transfer', advisor: 'rana', scheduleState: 'none',
  },
  {
    fullName: 'Salma Tarek', studentId: '56-8812', group: 1, major: 'DMET', semester: 9, standing: 'probation', gpa: 3.8,
    reason: 'probation', advisor: 'hossam', scheduleState: 'processed',
  },
  {
    fullName: 'Karim Mostafa', studentId: '58-14002', group: 2, major: 'DMET', semester: 5, standing: 'good', gpa: 2.7,
    reason: 'failedOrUnattended', advisor: 'hossam', scheduleState: 'draft',
  },
  {
    fullName: 'Hana Ibrahim', studentId: '61-305', group: 1, major: 'CS', semester: 1, standing: 'good', gpa: undefined,
    reason: 'undeclaredMajor', advisor: 'dina', scheduleState: 'readyForReview',
  },
  {
    fullName: 'Ahmed Fathy', studentId: '57-9921', group: 2, major: 'CS', semester: 7, standing: 'good', gpa: 3.0,
    reason: 'failedOrUnattended', advisor: null, scheduleState: 'none',
  },
  {
    fullName: 'Laila Mahmoud', studentId: '59-6610', group: 1, major: 'DMET', semester: 3, standing: 'probation', gpa: 4.3,
    reason: 'probation', advisor: null, scheduleState: 'none', enrollmentStatus: 'inactive',
  },
  {
    fullName: 'Mostafa Wael', studentId: '55-7702', group: 2, major: 'CS', semester: 9, standing: 'good', gpa: 2.1,
    reason: 'transfer', advisor: 'dina', previousAdvisor: 'sherif', scheduleState: 'processed',
  },
];

export function studentEmail(fullName) {
  const parts = fullName.toLowerCase().split(' ');
  return `${parts[0]}.${parts[parts.length - 1]}@student.guc.edu.eg`;
}
