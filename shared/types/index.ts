// ─── ClaimPilot Shared Types ───

export interface UserProfile {
  location: {
    province: string;
    postalCode: string;
    country: string;
  };
  household: {
    members: HouseholdMember[];
  };
  employment: {
    status: "employed" | "unemployed" | "self-employed" | "student" | "retired" | "disability";
    details?: string;
  };
  income: {
    range: "0-20k" | "20k-35k" | "35k-50k" | "50k-75k" | "75k-100k" | "100k+";
    approximate?: number;
  };
  residency: {
    status: "citizen" | "permanent_resident" | "temporary_resident" | "refugee" | "other";
    details?: string;
  };
}

export interface HouseholdMember {
  relationship: "self" | "spouse" | "child" | "parent" | "other";
  age: number;
  name?: string;
}

// ─── Benefit Discovery ───

export type BenefitCategory =
  | "federal_tax_credits"
  | "federal_benefits"
  | "provincial_state_benefits"
  | "housing_assistance"
  | "education_training"
  | "health_disability"
  | "child_family"
  | "utility_energy"
  | "emergency_crisis"
  | "municipal_programs";

export const BENEFIT_CATEGORIES: BenefitCategory[] = [
  "federal_tax_credits",
  "federal_benefits",
  "provincial_state_benefits",
  "housing_assistance",
  "education_training",
  "health_disability",
  "child_family",
  "utility_energy",
  "emergency_crisis",
  "municipal_programs",
];

export interface BenefitResult {
  id: string;
  name: string;
  category: BenefitCategory;
  estimatedAnnualValue: number;
  confidence: "high" | "medium" | "low";
  whyYouQualify: string;
  applicationUrl: string;
  source: string;
  requiredDocuments: string[];
  needsMoreInfo: boolean;
  question: string | null;
}

// ─── Portfolio ───

export interface Portfolio {
  totalAnnualValue: number;
  benefits: BenefitResult[];
  dependencies: BenefitDependency[];
  applicationSequence: string[];
  documentChecklist: DocumentRequirement[];
}

export interface BenefitDependency {
  from: string;
  unlocks: string;
  reason: string;
}

export interface DocumentRequirement {
  document: string;
  neededFor: string[];
}

// ─── Agent Memory ───

export interface AgentMemory {
  sessionId: string;
  content: string;
  collectedProfile: Partial<UserProfile>;
  isIntakeComplete: boolean;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  content: string;
  timestamp: string;
}

// ─── Form Filling ───

export interface FormFieldAction {
  selector: string;
  label: string;
  action: "fill" | "sensitive" | "ask" | "skip";
  value: string | null;
  question: string | null;
}

// ─── WebSocket Events ───

export type WSEvent =
  | { type: "chat_message"; payload: ChatMessage }
  | { type: "chat_typing"; payload: { isTyping: boolean } }
  | { type: "memory_updated"; payload: { summary: string } }
  | { type: "intake_complete"; payload: UserProfile }
  | { type: "hunt_started"; payload: { categories: BenefitCategory[] } }
  | { type: "benefit_discovered"; payload: BenefitResult }
  | { type: "agent_question"; payload: { agentId: string; category: BenefitCategory; question: string } }
  | { type: "agent_complete"; payload: { category: BenefitCategory; results: BenefitResult[] } }
  | { type: "hunt_complete"; payload: Portfolio }
  | { type: "form_screenshot"; payload: { benefitId: string; screenshot: string; fields: FormFieldAction[] } }
  | { type: "form_field_filled"; payload: { benefitId: string; field: FormFieldAction } }
  | { type: "form_needs_input"; payload: { benefitId: string; field: FormFieldAction } }
  | { type: "form_ready_for_approval"; payload: { benefitId: string; screenshot: string } }
  | { type: "error"; payload: { message: string; category?: BenefitCategory } };

export type WSCommand =
  | { type: "chat_message"; payload: { content: string } }
  | { type: "start_intake"; payload: Record<string, string> }
  | { type: "answer_question"; payload: { questionId: string; answer: string } }
  | { type: "start_application"; payload: { benefitId: string } }
  | { type: "fill_sensitive_field"; payload: { benefitId: string; selector: string; value: string } }
  | { type: "approve_submission"; payload: { benefitId: string } }
  | { type: "cancel_application"; payload: { benefitId: string } };
