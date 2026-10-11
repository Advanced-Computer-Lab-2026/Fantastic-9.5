// Security questions shown on the dev mailbox sign-in (see mailboxAuth.service.js).
// They are decoration for development: any non-empty answer is accepted.
export const SECURITY_QUESTIONS = [
  { id: 'first-pet', text: 'What was the name of your first pet?' },
  { id: 'childhood-street', text: 'What street did you grow up on?' },
  { id: 'primary-school', text: 'What was the name of your primary school?' },
  { id: 'favourite-teacher', text: 'What was the last name of your favourite teacher?' },
  { id: 'birth-city', text: 'In which city were you born?' },
  { id: 'first-car', text: 'What was the make of your first car?' },
];

export const MAX_ANSWER_LENGTH = 100;
export const MAILBOX_SESSION_TTL_SECONDS = 30 * 60;
