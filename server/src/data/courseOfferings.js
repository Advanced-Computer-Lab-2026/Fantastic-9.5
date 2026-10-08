const term = {
  academicYear: "2026/2027",
  term: "Fall",
};

const courseDefinitions = [
  ["CSEN 102", "Introduction to Computer Science", 1, 2, 2, 2, 2, ""],
  ["MATH 103", "Maths", 1, 4, 4, 0, 0, ""],
  ["CHEMp 102", "Chemistry Practical", 1, 0, 0, 2, 0, ""],
  ["CHEMt 102", "Chemistry", 1, 2, 2, 0, 0, ""],
  ["PHYS 101", "Physics", 1, 3, 2, 0, 0, ""],
  ["EDPT 201", "Production Technology", 1, 1, 2, 0, 0, ""],
  ["MATH 203", "Mathematics I", 2, 4, 4, 0, 0, "MATH 103"],
  ["PHYS 202", "Physics II", 2, 3, 2, 0, 0, "PHYS 101"],
  ["CSEN 202", "Introduction to Computer Programming", 2, 2, 2, 2, 0, "CSEN 102"],
  ["ENGD 301", "Engineering Drawing & Design", 2, 1, 2, 0, 0, ""],
  ["ELCT 201", "Digital Logic Design", 2, 2, 2, 0, 0, ""],
  ["MATH 301", "Mathematics III", 3, 4, 4, 0, 0, "MATH 103, MATH 203"],
  ["PHYSp 301", "Physics III Practical", 3, 0, 0, 2, 0, ""],
  ["PHYSt 301", "Physics III", 3, 3, 2, 0, 0, "PHYS 101, PHYS 202"],
  ["ELCT 301", "Electric Circuits I", 3, 2, 2, 2, 0, ""],
  ["CSEN 301", "Data Structures and Algorithms", 3, 2, 2, 2, 0, "CSEN 102, CSEN 202"],
  ["MATH 401", "Mathematics IV Probability and Statistics", 4, 2, 2, 0, 0, "MATH 103, MATH 203, MATH 301"],
  ["CSEN 403", "Concepts of Programming Languages", 4, 2, 2, 0, 0, "CSEN 202"],
  ["CSIS 402", "Computer Organization and System Programming", 4, 2, 2, 0, 0, "ELCT 201"],
  ["CSEN 401", "Computer Programming Lab", 4, 2, 0, 2, 0, "CSEN 202, CSEN 301"],
  ["ELCT 401", "Electric Circuits II", 4, 2, 2, 2, 0, "ELCT 301"],
  ["COMM 401", "Signal and System Theory", 4, 2, 2, 2, 0, "MATH 103"],
  ["MATH 501", "Mathematics V (Discrete Math)", 5, 2, 2, 0, 0, ""],
  ["DMET 501", "Introduction to Media Engineering", 5, 2, 2, 0, 0, "CSEN 202"],
  ["CSEN 501", "Data Base I", 5, 2, 2, 2, 0, ""],
  ["CSEN 503", "Introduction to Communication Networks", 5, 2, 2, 0, 0, "CSEN 301"],
  ["CSEN 605", "Digital System Design", 5, 2, 2, 0, 0, ""],
  ["CSEN 502", "Theory of Computation", 5, 4, 2, 0, 0, "CSEN 202"],
  ["DMET 502", "Computer Graphics", 5, 2, 2, 2, 0, "CSEN 202, CSEN 301"],
  ["CSEN 601", "Computer System Architecture", 6, 2, 2, 2, 0, "ELCT 201, CSIS 402"],
  ["CSEN 602", "Operating Systems", 6, 2, 2, 0, 0, "CSEN 301"],
  ["MNGT 601", "Introduction to Management", 6, 2, 0, 0, 0, ""],
  ["DMET 602", "Network and Media Lab", 6, 2, 0, 2, 0, "CSEN 503"],
  ["CSEN 603", "Software Engineering", 6, 2, 0, 2, 0, ""],
  ["CSEN 604", "Data Bases II", 6, 2, 0, 2, 0, "CSEN 501"],
  ["DMET 601", "Web Technologies and Usability", 6, 2, 0, 2, 0, "CSEN 202"],
  ["DMET 603", "Digital Signal Processing", 6, 2, 2, 0, 0, "COMM 401"],
  ["CSEN 701", "Embedded System Architecture", 7, 3, 2, 0, 0, ""],
  ["CSEN 703", "Analysis and Design of Algorithms", 7, 2, 2, 0, 0, ""],
  ["CSEN 702", "Microprocessors", 7, 3, 2, 0, 0, "CSEN 601"],
  ["CSEN 704", "Advanced Computer Lab", 7, 0, 0, 4, 0, ""],
  ["DMET 702", "Visualization and Animation", 7, 3, 2, 2, 0, "CSEN 202, CSEN 301, DMET 502"],
  ["DMET 703", "Video and Audio Technology", 7, 2, 2, 0, 0, "DMET 603"],
  ["DMET 704", "Multimedia & Networking", 7, 2, 2, 0, 0, "CSEN 503"],
  ["DMET 706", "Advanced Media Lab", 7, 0, 0, 4, 0, ""],
  ["DMET 901", "Computer Vision", 9, 2, 2, 0, 0, "DMET 502"],
  ["CSEN 901", "Artificial Intelligence", 9, 2, 2, 0, 0, "CSEN 301"],
  ["CSEN 903", "Advanced Computer Lab", 9, 0, 0, 4, 0, ""],
  ["DMET 902", "Advanced Video Processing", 9, 2, 2, 0, 0, "DMET 603, DMET 703"],
  ["DMET 904", "Advanced Media Lab", 9, 0, 0, 4, 0, ""],
  ["HUMA 1001", "Project Management", 10, 2, 2, 0, 0, ""],
  ["CSEN 1001", "Computer and Network Security", 10, 2, 2, 0, 0, ""],
  ["CSEN 1002", "Advanced Computer Lab", 10, 0, 0, 4, 0, ""],
  ["CSEN 1003", "Compiler", 10, 2, 2, 0, 0, "CSEN 502"],
  ["DMET 1001", "Image Processing", 10, 2, 2, 0, 0, "DMET 603"],
  ["DMET 1002", "Advanced Media Lab", 10, 0, 0, 4, 0, ""],
  ["DMET 1003", "Audio and Acoustics", 10, 2, 2, 0, 0, "DMET 603, COMM 401"],
];

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Saturday"];
const instructors = ["Dr. Hany Hassan", "Dr. Mona Adel", "Dr. Karim Nassar", "Dr. Salma Fathy"];

function majorFor(code) {
  if (code.startsWith("CSEN") || code.startsWith("CSIS")) return ["CS"];
  if (code.startsWith("DMET")) return ["DMET"];
  return ["CS", "DMET"];
}

function makeSlot(type, index, code, hours) {
  const startHour = 8 + ((index * 2) % 8);
  const endHour = startHour + 2;
  const day = days[index % days.length];
  const capacity = type === "Lab" ? 24 : 30;
  const assignedStudentCount = 0;
  return {
    type,
    groupNumber: 1,
    day,
    startTime: `${String(startHour).padStart(2, "0")}:00`,
    endTime: `${String(endHour).padStart(2, "0")}:00`,
    room: `${type === "Lab" ? "LAB" : "HALL"}-${100 + index}`,
    maximumCapacity: capacity,
    assignedStudentCount,
    remainingCapacity: capacity - assignedStudentCount,
    contactHours: hours,
    sourceCourse: code,
  };
}

function createOffering([code, name, semester, lectureHours, tutorialHours, labHours, _total, prerequisites], index) {
  const slots = [];
  if (lectureHours) slots.push(makeSlot("Lecture", index, code, lectureHours));
  if (tutorialHours) slots.push(makeSlot("Tutorial", index + 1, code, tutorialHours));
  if (labHours) slots.push(makeSlot("Lab", index + 2, code, labHours));
  return {
    id: `${term.academicYear.replace("/", "-")}-${term.term.toLowerCase()}-${code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    course: { code, name, prerequisites: prerequisites ? prerequisites.split(", ") : [] },
    academicYear: term.academicYear,
    term: term.term,
    assignedInstructors: [instructors[index % instructors.length]],
    eligibleMajors: majorFor(code),
    eligibleSemesters: [semester],
    publicationStatus: "published",
    slots,
  };
}

export const courseOfferings = courseDefinitions.map(createOffering);
export const selectedTerm = term;

export function calculateRemainingCapacity(slot) {
  return slot.maximumCapacity - slot.assignedStudentCount;
}
