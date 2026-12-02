import { describe, expect, it } from "vitest";
import {
  getAvailableMatchingChoices,
  gradeSubmission,
  parseClassroomCsv,
} from "@/lib/quiz-types";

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

  it("grades image_matching and image_pins questions accurately", () => {
    const questions = [
      {
        id: "q_img",
        question_type: "image_matching",
        correct_answer: { img_1: "Ήλιος", img_2: "Σελήνη" },
        points: 2,
      },
      {
        id: "q_pins",
        question_type: "image_pins",
        correct_answer: { pin_1: "Πυρήνας", pin_2: "Κυτταρόπλασμα" },
        points: 3,
      },
    ];

    const graded = gradeSubmission(questions, {
      q_img: { img_1: "Ήλιος", img_2: "Σελήνη" },
      q_pins: { pin_1: "Πυρήνας", pin_2: "Λάθος" },
    });

    expect(graded.score).toBe(2);
    expect(graded.maxScore).toBe(5);
    expect(graded.percentage).toBe(40);
    expect(graded.results["q_img"]).toBe(true);
    expect(graded.results["q_pins"]).toBe(false);
  });
});

describe("getAvailableMatchingChoices", () => {
  it("reduces available choices when one-to-one mode is enabled", () => {
    const choices = ["Αθήνα", "Θεσσαλονίκη", "Πάτρα"];
    const currentAnswers = { "Πρωτεύουσα": "Αθήνα" };

    expect(getAvailableMatchingChoices(choices, currentAnswers, "Συμπρωτεύουσα", false)).toEqual([
      "Θεσσαλονίκη",
      "Πάτρα",
    ]);
    expect(getAvailableMatchingChoices(choices, currentAnswers, "Πρωτεύουσα", false)).toEqual([
      "Αθήνα",
      "Θεσσαλονίκη",
      "Πάτρα",
    ]);
  });

  it("keeps all unique choices available when multiple matches are allowed", () => {
    const choices = ["Θηλαστικό", "Πτηνό", "Θηλαστικό"];
    const currentAnswers = { "Σκύλος": "Θηλαστικό" };

    expect(getAvailableMatchingChoices(choices, currentAnswers, "Γάτα", true)).toEqual([
      "Θηλαστικό",
      "Πτηνό",
    ]);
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