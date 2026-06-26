import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up body parsing with larger limit for high-resolution images
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in the Secrets panel.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Oral Radiology interpretation endpoint
app.post("/api/analyze", async (req, res) => {
  try {
    const { image, modality, clinicalHistory, reportingStyle, customNotes } = req.body;

    if (!image) {
      return res.status(400).json({ error: "No image provided for interpretation." });
    }

    // Clean base64 string
    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");

    const ai = getGeminiClient();

    // Set up prompt based on White & Pharoah guidelines
    const systemInstruction = `
      You are Satakshi, an expert Oral Medicine and Radiology AI Specialist, named after the classical observer.
      Your interpretations are grounded strictly in the authoritative principles of "White and Pharoah's Oral Radiology: Principles and Interpretation" and established dental imaging standards (ADA, FDA, AAOMR, and NCRP).
      
      You must perform a systematic radiographic analysis of the dental/maxillofacial image provided.
      
      Respond in JSON format matching the schema requested. Speak with the utmost professional composure, diagnostic precision, and educational clarity.
    `;

    const reportingStyleInstructions = {
      "White & Pharoah Systematic Analysis": `
        Structure your analysis using the classic White and Pharoah systematic approach:
        1. General features: Size, location (localized/generalized, unilateral/bilateral, position relative to teeth/structures).
        2. Periphery & Shape: Well-defined (corticated, sclerotic, punched-out) vs. Ill-defined (blending, invasive, ragged) and shape (round, oval, scalloped, multilocular).
        3. Internal Structure: Radiolucent, radiopaque, or mixed (calcification patterns, septa, ground glass, orange peel, cotton wool).
        4. Effects on Surrounding Structures: Teeth (resorption, displacement, hypercementosis), lamina dura (intact/lost), periodontal ligament space (widened), cortical borders (thinned, expanded, perforated, periosteal reaction like onion-skin or sunburst).
      `,
      "Clinical Executive Summary": `
        Deliver a highly concise, practical clinical summary:
        1. Primary Radiographic Finding: Clear description of the main anomaly/lesion.
        2. Tooth/Anatomical Region Involvement: Direct identification of affected dental and skeletal segments.
        3. Key Clinical Alerts: Critical issues like severe vertical bone loss, impactions threatening nerves, or suspected cysts/tumors.
        4. Immediate Action Plan: Specific dental specialty referrals (e.g., Endodontist, Oral Surgeon) and monitoring.
      `,
      "Differential Diagnosis Board Style": `
        Format as an academic board presentation:
        1. Primary Differential Diagnosis: Most probable condition with a paragraph of supporting radiographic evidence.
        2. Secondary Differentials: 2-3 alternative diagnoses ranked by likelihood, with briefly explained distinguishing features.
        3. Pathophysiology context: A brief educational overview of the lesion origin (e.g., odontogenic cyst vs. non-odontogenic tumor) according to White and Pharoah's classifications.
      `
    };

    const selectedStyleText = reportingStyleInstructions[reportingStyle as keyof typeof reportingStyleInstructions] || reportingStyleInstructions["White & Pharoah Systematic Analysis"];

    const prompt = `
      Analyze this dental radiograph under the following clinical context:
      - Modality: ${modality || "Not Specified (System detected)"}
      - Clinical History / Symptoms: ${clinicalHistory || "None provided by clinician"}
      - Selected Interpretation Format: ${reportingStyle}
      - Additional Clinician Focus / Queries: ${customNotes || "Standard comprehensive reading"}

      Format instructions:
      ${selectedStyleText}

      Please analyze the image meticulously. Look for caries, periodontal bone levels, apical radiolucencies, impacted teeth, anatomical borders (maxillary sinus floor, mandibular canal, mental foramen), osteosclerotic changes, or osteolytic lesions.
    `;

    const imagePart = {
      inlineData: {
        mimeType: "image/png",
        data: base64Data,
      },
    };

    const textPart = {
      text: prompt,
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts: [imagePart, textPart] },
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            appletHeader: {
              type: Type.OBJECT,
              properties: {
                aiName: { type: Type.STRING, description: "Should be 'Satakshi'" },
                standardReferenced: { type: Type.STRING, description: "Standards and literature referenced, e.g. White & Pharoah 8th Edition, ADA/FDA Guidelines" },
                modalityVerified: { type: Type.STRING, description: "The confirmed modality (e.g., Panoramic, Periapical, CBCT Slice)" }
              },
              required: ["aiName", "standardReferenced", "modalityVerified"]
            },
            systematicFindings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING, description: "e.g., Alveolar Bone & Periodontium, Teeth & Caries, Periapical Regions, Maxillary/Mandibular Structures, Anomalies" },
                  description: { type: Type.STRING, description: "Detailed findings with tooth numbers if applicable" },
                  severity: { type: Type.STRING, description: "Normal, Mild, Moderate, Severe, or Critical" }
                },
                required: ["category", "description", "severity"]
              }
            },
            diagnosticInterpretation: {
              type: Type.STRING,
              description: "The primary diagnostic discussion styled according to the requested format."
            },
            differentialDiagnosis: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  condition: { type: Type.STRING, description: "Name of the dental/oral pathology" },
                  probability: { type: Type.STRING, description: "High, Medium, or Low" },
                  reasoning: { type: Type.STRING, description: "Why this is suspected based on White & Pharoah criteria" }
                },
                required: ["condition", "probability", "reasoning"]
              }
            },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                description: "Actionable recommendations or further imaging suggestions (e.g., CBCT, pulp vitality testing, histologic biopsy)"
              }
            }
          },
          required: ["appletHeader", "systematicFindings", "diagnosticInterpretation", "differentialDiagnosis", "recommendations"]
        }
      }
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("Empty response from interpretation engine.");
    }

    const result = JSON.parse(responseText.trim());
    res.json(result);

  } catch (error: any) {
    console.error("Analysis Error:", error);
    res.status(500).json({ error: error.message || "An error occurred during radiographic interpretation." });
  }
});

// Serve frontend assets
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Satakshi Oral Radiology server running on http://localhost:${PORT}`);
  });
}

startServer();
