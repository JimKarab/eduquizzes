import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type UserContent } from "ai";
import { createLovableAiGatewayRunIdFetch } from "./run-id";
import type { QuestionType, QuizQuestionDraft, MatchingPair } from "@/lib/quiz-types";

export interface QuizSourceAttachment {
  kind: "image" | "pdf";
  filename: string;
  mimeType: string;
  base64: string;
}

export interface GenerateQuizInput {
  topic?: string;
  gradeLevel?: string;
  count: number;
  questionTypes: QuestionType[];
  language?: string;
  sourceText?: string;
  attachment?: QuizSourceAttachment;
}

export interface GeneratedQuizPayload {
  title: string;
  description: string;
  questions: QuizQuestionDraft[];
}

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
const MODEL_ID = "openai/gpt-6-astra";

export async function generateQuizWithAi(input: GenerateQuizInput): Promise<GeneratedQuizPayload> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) {
    throw new Error("Λείπει η ρύθμιση του LOVABLE_API_KEY στον server.");
  }

  const safeCount = Math.min(Math.max(Math.round(input.count || 5), 1), 30);
  const allowedTypes: QuestionType[] =
    input.questionTypes.length > 0
      ? input.questionTypes
      : ["multiple_choice", "true_false", "matching", "short_answer"];

  const runIdFetch = createLovableAiGatewayRunIdFetch();
  const provider = createOpenAI({
    baseURL: GATEWAY_URL,
    apiKey,
    headers: {
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
    fetch: runIdFetch.fetch,
  });

  const systemPrompt = `Είσαι έμπειρος εκπαιδευτικός βοηθός για την πλατφόρμα EduQuiz.
Δημιουργείς ποιοτικά, σαφή και παιδαγωγικά ορθά quiz σε μορφή JSON.
Επέστρεψε ΑΠΟΚΛΕΙΣΤΙΚΑ έγκυρο JSON (χωρίς markdown fences, χωρίς εξηγήσεις) με τη δομή:
{
  "title": "Σύντομος τίτλος quiz",
  "description": "Σύντομη περιγραφή 1 πρότασης",
  "questions": [
    {
      "question_type": "multiple_choice" | "true_false" | "matching" | "short_answer",
      "prompt": "Εκφώνηση ερώτησης",
      "options": ["Επιλογή 1", "Επιλογή 2", "Επιλογή 3", "Επιλογή 4"] (για multiple_choice) Ή [{"left":"Όρος 1","right":"Αντιστοιχία 1"}, ...] (3-4 ζεύγη για matching) Ή [] (για true_false και short_answer),
      "correct_answer": "Επιλογή 1" (για multiple_choice) Ή true/false (για true_false) Ή {"Όρος 1":"Αντιστοιχία 1", ...} (για matching) Ή "Σύντομη ακριβής απάντηση 1-3 λέξεων" (για short_answer),
      "points": 1
    }
  ]
}`;

  const userPrompt = `Δημιούργησε ένα quiz σε JSON με ΑΚΡΙΒΩΣ ${safeCount} ερωτήσεις.
${input.topic ? `Θέμα / Οδηγίες: "${input.topic}".` : "Βάσισε όλες τις ερωτήσεις και τις απαντήσεις αποκλειστικά στο επισυναπτόμενο υλικό."}
Επίπεδο/Τάξη: ${input.gradeLevel || "Γενικό σχολικό επίπεδο"}.
Γλώσσα: ${input.language || "Ελληνικά"}.
Επιτρεπόμενοι τύποι ερωτήσεων (μοιράστε τις ισόρροπα): ${allowedTypes.join(", ")}.${
    input.sourceText
      ? `\n\n--- ΥΛΙΚΟ / ΚΕΙΜΕΝΟ ΑΝΑΦΟΡΑΣ ---\n${input.sourceText.slice(0, 24000)}\n--- ΤΕΛΟΣ ΥΛΙΚΟΥ ---`
      : ""
  }`;

  const userContent: UserContent = [{ type: "text", text: userPrompt }];

  if (input.attachment && input.attachment.base64.trim()) {
    if (input.attachment.kind === "image") {
      userContent.push({
        type: "image",
        image: new URL(`data:${input.attachment.mimeType};base64,${input.attachment.base64}`),
      });
    } else if (input.attachment.kind === "pdf") {
      userContent.push({
        type: "file",
        filename: input.attachment.filename || "document.pdf",
        data: input.attachment.base64,
        mediaType: "application/pdf",
      });
    }
  }

  const result = streamText({
    model: provider.responses(MODEL_ID),
    system: systemPrompt,
    messages: [{ role: "user", content: userContent }],
    providerOptions: {
      openai: {
        store: false,
        forceReasoning: true,
        reasoningEffort: "low",
        reasoningSummary: "auto",
        include: ["reasoning.encrypted_content"],
      },
    },
  });

  const rawText = await result.text;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error("Το AI δεν επέστρεψε έγκυρη δομή quiz. Δοκίμασε ξανά.");
    }
    parsed = JSON.parse(match[0]);
  }

  const obj = parsed as {
    title?: string;
    description?: string;
    questions?: Array<Record<string, unknown>>;
  };

  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  const questions: QuizQuestionDraft[] = rawQuestions.map((q, index) => {
    const qType = (
      ["multiple_choice", "true_false", "matching", "short_answer"].includes(String(q["question_type"]))
        ? String(q["question_type"])
        : "multiple_choice"
    ) as QuestionType;

    let options: string[] | MatchingPair[] = [];
    let correctAnswer: string | boolean | Record<string, string> = "";

    if (qType === "multiple_choice") {
      options = Array.isArray(q["options"]) ? q["options"].map(String) : ["Επιλογή Α", "Επιλογή Β"];
      correctAnswer = String(q["correct_answer"] ?? options[0] ?? "");
    } else if (qType === "true_false") {
      options = [];
      correctAnswer = q["correct_answer"] === true || q["correct_answer"] === "true";
    } else if (qType === "matching") {
      const pairs = Array.isArray(q["options"])
        ? (q["options"] as Array<{ left?: unknown; right?: unknown }>).map((p) => ({
            left: String(p.left ?? ""),
            right: String(p.right ?? ""),
          }))
        : [];
      options = pairs;
      const map: Record<string, string> = {};
      for (const p of pairs) {
        if (p.left) map[p.left] = p.right;
      }
      correctAnswer = map;
    } else {
      options = [];
      correctAnswer = String(q["correct_answer"] ?? "");
    }

    return {
      question_type: qType,
      prompt: String(q["prompt"] ?? ""),
      options,
      correct_answer: correctAnswer,
      points: Math.max(1, Number(q["points"] ?? 1) || 1),
      position: index,
    };
  });

  return {
    title: String(obj.title || (input.topic ? `Quiz: ${input.topic}` : "Νέο Quiz από Υλικό")),
    description: String(obj.description || ""),
    questions,
  };
}