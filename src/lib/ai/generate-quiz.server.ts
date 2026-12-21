import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type UserContent } from "ai";
import { createLovableAiGatewayRunIdFetch } from "./run-id";
import type { QuestionType, QuizQuestionDraft, MatchingPair } from "@/lib/quiz-types";
import {
  formatAiQuestionTypePlan,
  getAiQuestionTotal,
  hasExactQuestionTypeCounts,
  normalizeAiQuestionTypeCounts,
  selectQuestionsWithinTypeCounts,
  type AiQuestionTypeCounts,
} from "./question-type-counts";

export interface QuizSourceAttachment {
  kind: "image" | "pdf";
  filename: string;
  mimeType: string;
  base64: string;
}

export interface GenerateQuizInput {
  topic?: string;
  gradeLevel?: string;
  questionTypeCounts: AiQuestionTypeCounts;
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
const MODELS = [
  "openai/gpt-4o-mini",
  "google/gemini-1.5-flash-latest",
  "anthropic/claude-3-haiku-20240307",
];

export async function generateQuizWithAi(input: GenerateQuizInput): Promise<GeneratedQuizPayload> {
  const apiKeysEnv = process.env["LOVABLE_API_KEY"];
  if (!apiKeysEnv) {
    throw new Error("Λείπει η ρύθμιση του LOVABLE_API_KEY στον server.");
  }

  const apiKeys = apiKeysEnv.split(",").map((k) => k.trim()).filter(Boolean);
  if (apiKeys.length === 0) {
    throw new Error("Το LOVABLE_API_KEY είναι κενό ή δεν περιέχει έγκυρα κλειδιά.");
  }

  const questionTypeCounts = normalizeAiQuestionTypeCounts(input.questionTypeCounts);
  const safeCount = getAiQuestionTotal(questionTypeCounts);

  const runIdFetch = createLovableAiGatewayRunIdFetch();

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

  const userPrompt = `Δημιούργησε ένα quiz σε JSON με ΑΚΡΙΒΩΣ ${safeCount} ερωτήσεις συνολικά.
${input.topic ? `Θέμα / Οδηγίες: "${input.topic}".` : "Βάσισε όλες τις ερωτήσεις και τις απαντήσεις αποκλειστικά στο επισυναπτόμενο υλικό."}
Επίπεδο/Τάξη: ${input.gradeLevel || "Γενικό σχολικό επίπεδο"}.
Γλώσσα: ${input.language || "Ελληνικά"}.
Υποχρεωτική κατανομή ερωτήσεων ανά τύπο:
${formatAiQuestionTypePlan(questionTypeCounts)}
Μην προσθέσεις και μην αφαιρέσεις ερωτήσεις από κανέναν τύπο. Μην χρησιμοποιήσεις τύπο που δεν περιλαμβάνεται παραπάνω.${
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

  const errors: unknown[] = [];
  for (const modelId of MODELS) {
    try {
      // Select a random key from the list for each request to distribute the load.
      const apiKey = apiKeys[Math.floor(Math.random() * apiKeys.length)];
      const provider = createOpenAI({
        baseURL: GATEWAY_URL,
        apiKey,
        headers: {
          "Lovable-API-Key": apiKey,
          "X-Lovable-AIG-SDK": "vercel-ai-sdk",
        },
        fetch: runIdFetch.fetch,
      });

      const result = streamText({
        model: provider.responses(modelId),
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

      let rawText = "";
      console.log(`[${modelId}] Αναμονή για τη ροή δεδομένων από το AI...`);
      for await (const part of result.fullStream) {
        if (part.type === "text-delta") {
          // Γράφουμε το κάθε κομμάτι κατευθείαν στο τερματικό για να δούμε την πρόοδο
          process.stdout.write(part.text);
          rawText += part.text;
        }
      }
      // Προσθέτουμε μια νέα γραμμή στο τέλος της εξόδου του stream
      process.stdout.write('\n');
      console.log(`[${modelId}] Η ροή δεδομένων ολοκληρώθηκε.`);

      if (!rawText.trim()) {
        throw new Error("Το AI επέστρεψε κενή απάντηση (empty stream).");
      }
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
        const qType = (["multiple_choice", "true_false", "matching", "short_answer"].includes(String(q["question_type"])) ? String(q["question_type"]) : "multiple_choice") as QuestionType;

        let options: string[] | MatchingPair[] = [];
        let correctAnswer: string | boolean | Record<string, string> = "";

        if (qType === "multiple_choice") {
          options = Array.isArray(q["options"]) ? q["options"].map(String) : ["Επιλογή Α", "Επιλογή Β"];
          correctAnswer = String(q["correct_answer"] ?? options[0] ?? "");
        } else if (qType === "true_false") {
          options = [];
          correctAnswer = q["correct_answer"] === true || q["correct_answer"] === "true";
        } else if (qType === "matching") {
          const pairs = Array.isArray(q["options"]) ? (q["options"] as Array<{ left?: unknown; right?: unknown }>).map((p) => ({ left: String(p.left ?? ""), right: String(p.right ?? "") })) : [];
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

      const selectedQuestions = selectQuestionsWithinTypeCounts(questions, questionTypeCounts);
      if (!hasExactQuestionTypeCounts(selectedQuestions, questionTypeCounts)) {
        throw new Error("Το AI δεν τήρησε την κατανομή ερωτήσεων ανά τύπο. Δοκίμασε ξανά με την ίδια ρύθμιση.");
      }
      const plannedQuestions = selectedQuestions.map((question, index) => ({ ...question, position: index }));

      return {
        title: String(obj.title || (input.topic ? `Quiz: ${input.topic}` : "Νέο Quiz από Υλικό")),
        description: String(obj.description || ""),
        questions: plannedQuestions,
      };
    } catch (err) {
      errors.push(err);
      console.error(`Απέτυχε η δημιουργία quiz με το μοντέλο ${modelId}:`, err);
    }
  }

  throw new Error(`Η δημιουργία του quiz απέτυχε με όλα τα διαθέσιμα μοντέλα AI. ${errors.length > 0 ? `Τελευταίο σφάλμα: ${errors[errors.length - 1] instanceof Error ? errors[errors.length - 1].message : String(errors[errors.length - 1])}` : ""}`);
}