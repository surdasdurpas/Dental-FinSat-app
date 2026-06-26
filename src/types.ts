import { DicomMetadata } from "./utils/dicomParser";

export interface DiagnosticQuestionnaire {
  clinicalHistory: string;
  patientAge: string;
  patientGender: string;
  modality: "Panoramic (OPG)" | "Intraoral Periapical (IOPA)" | "Bitewing" | "CBCT Slice" | "Occlusal";
  reportingStyle: "White & Pharoah Systematic Analysis" | "Clinical Executive Summary" | "Differential Diagnosis Board Style";
  customNotes: string;
}

export interface Annotation {
  id: string;
  type: "arrow" | "circle" | "text" | "ruler";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text?: string;
  color: string;
}

export interface DentalSample {
  id: string;
  name: string;
  description: string;
  modality: string;
  suggestedHistory: string;
  defaultFindings: any; // Fallback pre-analyzed reports if no API key is set
  drawType: "apical_periodontitis" | "impacted_canine" | "periodontal_bone_loss" | "sialolith";
}

export interface SatakshiReport {
  appletHeader: {
    aiName: string;
    standardReferenced: string;
    modalityVerified: string;
  };
  systematicFindings: Array<{
    category: string;
    description: string;
    severity: "Normal" | "Mild" | "Moderate" | "Severe" | "Critical";
  }>;
  diagnosticInterpretation: string;
  differentialDiagnosis: Array<{
    condition: string;
    probability: "High" | "Medium" | "Low";
    reasoning: string;
  }>;
  recommendations: string[];
}
