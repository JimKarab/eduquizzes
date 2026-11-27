import { describe, expect, it } from "vitest";
import { gradeSubmission, parseClassroomCsv } from "@/lib/quiz-types";

describe("gradeSubmission", () => {
  it("grades multiple choice, true/false, matching, and short answer questions accurately", () => {
    const questions = [
      { id: "q1", question_type: "multiple_choice", correct_answer: "Αθήνα", points: 2 },
      { id: "q2", question_type: "true_false", correct_answer: true, points: 1 },
      {
        id: "q3",
        question_type: "matching",
        correct_answer: { H2O: "Νερό", O2: "Οξυγόνο" },
        points: 2,
      },
      { id: "q4", question_type: "short_answer", correct_answer: "Νεύτων", points: 1 },
    ];

    const graded = gradeSubmission(questions, {
      q1: "Αθήνα",
      q2: true,
      q3: { H2O: "Νερό", O2: "Οξυγόνο" },
      q4: "νεύτων",
    });

    expect(graded.score).toBe(6);
    expect(graded.maxScore).toBe(6);
    expect(graded.percentage).toBe(100);
  });
});

describe("parseClassroomCsv", () => {
  it("parses student names and emails while skipping header rows", () => {
    const csv = "Όνομα,Email\nΜαρία Παπαδοπούλου,maria@school.gr\nΝίκος Κώστα,nikos@school.gr";
    const parsed = parseClassroomCsv(csv);
    expect(parsed).toEqual([
      { student_name: "Μαρία Παπαδοπούλου", student_email: "maria@school.gr" },
      { student_name: "Νίκος Κώστα", student_email: "nikos@school.gr" },
    ]);
  });
});