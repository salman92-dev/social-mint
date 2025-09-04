import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";
import { UserInput, AnalysisResult, Post, GenerationSettings, Caption, EngagementPrediction, PostVariations } from "../types";

let ai: GoogleGenerativeAI | null = null;
let isInitialized = false;

export const init = (apiKey: string) => {
  if (apiKey) {
    ai = new GoogleGenerativeAI(apiKey);
    isInitialized = true;
  } else {
    ai = null;
    isInitialized = false;
  }
};

export const isServiceInitialized = () => isInitialized;

const getClient = (): GoogleGenerativeAI => {
  if (!ai) {
    throw new Error("Gemini service not initialized. Please set the API key.");
  }
  return ai;
};

// --- Helper to safely parse JSON responses ---
const parseJsonResponse = <T,>(text: string, fallback: T): T => {
  try {
    const startIndex = text.indexOf("```json");
    const endIndex = text.lastIndexOf("```");

    if (startIndex === -1 || endIndex === -1 || startIndex >= endIndex) {
      return JSON.parse(text) as T;
    }

    const jsonString = text.substring(startIndex + 7, endIndex).trim();
    return JSON.parse(jsonString) as T;
  } catch (error) {
    console.error("Failed to parse JSON response:", error);
    console.error("Original text:", text);
    return fallback;
  }
};

// --- API Functions ---

export const analyzeContent = async (input: UserInput): Promise<AnalysisResult> => {
  const client = getClient();
  const model = client.getGenerativeModel({ model: "gemini-1.5-flash" });

  const prompt = `
    Analyze the provided information for a social media content strategy.
    Based on the Topic, Details, and Website URL, determine the following:

    1. Business Type
    2. Suggested Post Format: one of 'Reel', 'Static', 'Carousel'
    3. Suggested Tone: one of 'Professional', 'Bold', 'GenZ', 'Minimal', 'Luxury'
    4. Suggested CTAs: 3-4 creative CTAs

    Input Data:
    - Topic: ${input.topic}
    - Details: ${input.details}
    - Website URL: ${input.url}

    Return JSON only.
  `;

  const response = await model.generateContent(prompt);
  const text = response.response.text();

  return parseJsonResponse(text, {
    businessType: "",
    suggestedPostFormat: "Static",
    suggestedTone: "Professional",
    suggestedCTAs: [],
  });
};

export const generatePosts = async (
  input: UserInput,
  settings: GenerationSettings,
  ctas: string[]
): Promise<Post[]> => {
  const client = getClient();
  const model = client.getGenerativeModel({ model: "gemini-1.5-flash" });

  const postTypeInstructions = {
    Reel: "Generate a short script-like content piece.",
    Static: "Generate a caption for a single image.",
    Carousel: "Generate distinct content for at least 3 slides.",
  };

  const prompt = `
    You are a social media content creator. Generate ${settings.postCount} post(s) in ${settings.language}.

    Brand: ${input.url}
    Topic: ${input.topic}
    Key Details: ${input.details}

    Post Type: ${settings.postType} → ${postTypeInstructions[settings.postType]}
    Tone: ${settings.tone}

    Rules:
    - No hashtags
    - Add line breaks for readability

    Return JSON array with fields: id, content.
  `;

  const response = await model.generateContent(prompt);
  const text = response.response.text();

  const generatedPosts = parseJsonResponse<Array<{ id: string; content: string }>>(text, []);

  return generatedPosts.map((p) => ({
    ...p,
    id: crypto.randomUUID(),
    ctas,
    postType: settings.postType,
    tone: settings.tone,
  }));
};
