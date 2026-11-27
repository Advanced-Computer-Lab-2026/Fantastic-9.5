// MET & DMET curriculum from REQUIREMENTS.md, plus 10 dummy electives.
// Row: [code, name, [lectureHours, tutorialHours, labHours], prerequisiteCodes, placement, creditHours?]
// placement is a semester number (same for both majors) or { CS: n, DMET: m }.
// creditHours is only given for language courses, which have no hour breakdown.

const core = [
  // Semester 1
  ['CSEN 102', 'Introduction to Computer Science', [2, 2, 2], [], 1],
  ['MATH 103', 'Maths', [4, 4, 0], [], 1],
  ['CHEMp 102', 'Chemistry (Practical)', [0, 0, 2], [], 1],
  ['CHEMt 102', 'Chemistry (Theory)', [2, 2, 0], [], 1],
  ['PHYS 101', 'Physics', [3, 2, 0], [], 1],
  ['EDPT 201', 'Production Technology', [1, 2, 0], [], 1],
  // Semester 2
  ['MATH 203', 'Mathematics I', [4, 4, 0], ['MATH 103'], 2],
  ['PHYS 202', 'Physics II', [3, 2, 0], ['PHYS 101'], 2],
  ['CSEN 202', 'Introduction to Computer Programming', [2, 2, 2], ['CSEN 102'], 2],
  ['ENGD 301', 'Engineering Drawing & Design', [1, 2, 0], [], 2],
  ['ELCT 201', 'Digital Logic Design', [2, 2, 0], [], 2],
  // Semester 3
  ['MATH 301', 'Mathematics III', [4, 4, 0], ['MATH 103', 'MATH 203'], 3],
  ['PHYSp 301', 'Physics III (p)', [0, 0, 2], [], 3],
  ['PHYSt 301', 'Physics III (t)', [3, 2, 0], ['PHYS 101', 'PHYS 202'], 3],
  ['ELCT 301', 'Electric Circuits I', [2, 2, 2], [], 3],
  ['CSEN 301', 'Data Structures and Algorithms', [2, 2, 2], ['CSEN 102', 'CSEN 202'], 3],
  // Semester 4
  ['MATH 401', 'Mathematics IV Probability and Statistics', [2, 2, 0], ['MATH 103', 'MATH 203', 'MATH 301'], 4],
  ['CSEN 403', 'Concepts of Programming Languages', [2, 2, 0], ['CSEN 202'], 4],
  ['CSIS 402', 'Computer Organization and System Programming', [2, 2, 0], ['ELCT 201'], 4],
  ['CSEN 401', 'Computer Programming Lab', [2, 0, 2], ['CSEN 202', 'CSEN 301'], 4],
  ['ELCT 401', 'Electric Circuits II', [2, 2, 2], ['ELCT 301'], 4],
  ['COMM 401', 'Signal and System Theory', [2, 2, 2], ['MATH 103'], 4],
  // Semester 5
  ['MATH 501', 'Mathematics V (Discrete Math)', [2, 2, 0], [], 5],
  ['DMET 501', 'Introduction to Media Engineering', [2, 2, 0], ['CSEN 202'], 5],
  ['CSEN 501', 'Data Base I', [2, 2, 2], [], 5],
  ['CSEN 503', 'Introduction to Communication Networks', [2, 2, 0], ['CSEN 301'], 5],
  ['CSEN 605', 'Digital System Design', [2, 2, 0], [], 5],
  ['CSEN 502', 'Theory of Computation', [4, 2, 0], ['CSEN 202'], { CS: 5 }],
  ['DMET 502', 'Computer Graphics', [2, 2, 2], ['CSEN 202', 'CSEN 301'], { DMET: 5, CS: 7 }],
  // Semester 6
  ['CSEN 601', 'Computer System Architecture', [2, 2, 2], ['ELCT 201', 'CSIS 402'], 6],
  ['CSEN 602', 'Operating Systems', [2, 2, 0], ['CSEN 301'], 6],
  ['MNGT 601', 'Introduction to Management', [2, 0, 0], [], 6],
  ['DMET 602', 'Network and Media Lab', [2, 0, 2], ['CSEN 503'], 6],
  ['CSEN 603', 'Software Engineering', [2, 0, 2], [], { CS: 6 }],
  ['CSEN 604', 'Data Bases II', [2, 0, 2], ['CSEN 501'], { CS: 6 }],
  ['DMET 601', 'Web Technologies and Usability', [2, 0, 2], ['CSEN 202'], { DMET: 6 }],
  ['DMET 603', 'Digital Signal Processing', [2, 2, 0], ['COMM 401'], { DMET: 6 }],
  // Semester 7
  ['CSEN 701', 'Embedded System Architecture', [3, 2, 0], [], 7],
  ['CSEN 703', 'Analysis and Design of Algorithms', [2, 2, 0], [], { CS: 7 }],
  ['CSEN 702', 'Microprocessors', [3, 2, 0], ['CSEN 601'], { CS: 7 }],
  ['CSEN 704', 'Advanced Computer Lab', [0, 0, 4], [], { CS: 7 }],
  ['DMET 702', 'Visualization and Animation', [3, 2, 2], ['CSEN 202', 'CSEN 301', 'DMET 502'], { DMET: 7 }],
  ['DMET 703', 'Video and Audio Technology', [2, 2, 0], ['DMET 603'], { DMET: 7 }],
  ['DMET 704', 'Multimedia & Networking', [2, 2, 0], ['CSEN 503'], { DMET: 7 }],
  ['DMET 706', 'Advanced Media Lab', [0, 0, 4], [], { DMET: 7 }],
  // Semester 9
  ['DMET 901', 'Computer Vision', [2, 2, 0], ['DMET 502'], 9],
  ['CSEN 901', 'Artificial Intelligence', [2, 2, 0], ['CSEN 301'], { CS: 9 }],
  ['CSEN 903', 'Advanced Computer Lab', [0, 0, 4], [], { CS: 9 }],
  ['DMET 902', 'Advanced Video Processing', [2, 2, 0], ['DMET 603', 'DMET 703'], { DMET: 9 }],
  ['DMET 904', 'Advanced Media Lab', [0, 0, 4], [], { DMET: 9 }],
  // Semester 10
  ['HUMA 1001', 'Project Management', [2, 2, 0], [], 10],
  // The sheet lists the seminar as "CSEN/DMET xxxx", so this code is a placeholder
  ['SEM 1001', 'Seminar', [2, 0, 0], [], 10],
  ['CSEN 1001', 'Computer and Network Security', [2, 2, 0], [], { CS: 10 }],
  ['CSEN 1002', 'Advanced Computer Lab', [0, 0, 4], [], { CS: 10 }],
  ['CSEN 1003', 'Compiler', [2, 2, 0], ['CSEN 502'], { CS: 10 }],
  ['DMET 1001', 'Image Processing', [2, 2, 0], ['DMET 603'], { DMET: 10 }],
  ['DMET 1002', 'Advanced Media Lab', [0, 0, 4], [], { DMET: 10 }],
  ['DMET 1003', 'Audio and Acoustics', [2, 2, 0], ['DMET 603', 'COMM 401'], { DMET: 10 }],
  // English and German (semesters are dummy placements within 1-4)
  ['AS 102', 'English for Academic Purposes', [0, 0, 0], [], 1, 2],
  ['SM 101', 'Scientific Methods', [0, 0, 0], [], 2, 2],
  ['CPS 402', 'Communication and Presentation Skills', [0, 0, 0], [], 3, 2],
  ['RPW 401', 'Research Paper Writing', [0, 0, 0], [], 4, 2],
  ['DE 101', 'German 1', [0, 0, 0], [], 1, 4],
  ['DE 202', 'German 2', [0, 0, 0], [], 2, 4],
  ['DE 303', 'German 3', [0, 0, 0], [], 3, 4],
  ['DE 404', 'German 4', [0, 0, 0], [], 4, 4],
];

// Humanities-type courses: HUMA 1001 and the English and German language courses
const HUMA_CODES = new Set([
  'HUMA 1001', 'AS 102', 'SM 101', 'CPS 402', 'RPW 401', 'DE 101', 'DE 202', 'DE 303', 'DE 404',
]);

const electives = [
  ['CSEN 911', 'Machine Learning', ['CSEN 301']],
  ['CSEN 912', 'Natural Language Processing', ['CSEN 301']],
  ['CSEN 913', 'Cloud Computing', ['CSEN 602']],
  ['CSEN 914', 'Distributed Systems', ['CSEN 602']],
  ['CSEN 915', 'Human-Computer Interaction', []],
  ['DMET 911', 'Game Development', ['DMET 502']],
  ['DMET 912', 'Augmented and Virtual Reality', ['DMET 502']],
  ['DMET 913', '3D Modelling', ['DMET 502']],
  ['DMET 914', 'Speech Processing', ['DMET 603']],
  ['DMET 915', 'Deep Learning for Media', ['CSEN 301']],
];

const seasonOf = (semester) => (semester % 2 === 1 ? 'winter' : 'spring');

function toCurriculum(placement) {
  if (typeof placement === 'number') {
    return [{ major: 'CS', semester: placement }, { major: 'DMET', semester: placement }];
  }
  return Object.entries(placement).map(([major, semester]) => ({ major, semester }));
}

// Plain course objects; prerequisiteCodes are resolved to ids by the seed.
export const courses = [
  ...core.map(([code, name, [lec, tut, lab], prerequisiteCodes, placement, creditHours]) => {
    const curriculum = toCurriculum(placement);
    return {
      code,
      name,
      type: HUMA_CODES.has(code) ? 'huma' : 'core',
      creditHours: creditHours ?? lec + tut + lab,
      lectureHours: lec,
      tutorialHours: tut,
      labHours: lab,
      curriculum,
      offeringSeasons: [...new Set(curriculum.map((c) => seasonOf(c.semester)))],
      prerequisiteCodes,
    };
  }),
  ...electives.map(([code, name, prerequisiteCodes]) => ({
    code,
    name,
    type: 'elective',
    creditHours: 4,
    lectureHours: 2,
    tutorialHours: 2,
    labHours: 0,
    curriculum: toCurriculum(9),
    offeringSeasons: ['winter', 'spring'],
    prerequisiteCodes,
  })),
];
