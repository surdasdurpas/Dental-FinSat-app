import { DentalSample } from "../types";

// Generates a 12-bit grayscale array (0 - 4095) for mock dental cases
export function generateSamplePixels(
  drawType: "apical_periodontitis" | "impacted_canine" | "periodontal_bone_loss" | "sialolith",
  width: number = 512,
  height: number = 512
): Uint16Array {
  const pixels = new Uint16Array(width * height);

  // Background values (air/soft tissue is dark, e.g. 800)
  pixels.fill(800);

  // Helper to draw a solid circle
  const drawCircle = (cx: number, cy: number, r: number, val: number, opacity: number = 1.0) => {
    for (let y = Math.max(0, cy - r); y < Math.min(height, cy + r); y++) {
      for (let x = Math.max(0, cx - r); x < Math.min(width, cx + r); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r) {
          const idx = y * width + x;
          pixels[idx] = Math.floor(pixels[idx] * (1 - opacity) + val * opacity);
        }
      }
    }
  };

  // Helper to draw a line (canals, bone margins)
  const drawLine = (x0: number, y0: number, x1: number, y1: number, thickness: number, val: number) => {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    let x = x0;
    let y = y0;

    while (true) {
      drawCircle(x, y, thickness, val, 0.8);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
  };

  // 1. Generate Alveolar Bone base (Trabecular bone is around 2200, with noise)
  const boneLine = Math.floor(height * 0.6);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      // Bone region
      if (y >= boneLine - Math.sin(x / 40) * 15) {
        // Simulating trabecular pattern with high frequency noise
        const noise = Math.sin(x / 2) * Math.cos(y / 2) * 200 + Math.random() * 100;
        pixels[idx] = 2200 + Math.floor(noise);
      }
    }
  }

  if (drawType === "apical_periodontitis") {
    // Draw two teeth (pre-molar and molar)
    // Enamel: ~3600 (very radiopaque), Dentin: ~3000, Pulp/Canal: ~800 (radiolucent)
    
    // Draw Molar (Center)
    const tx = 256;
    const ty = 220;
    
    // Tooth crown
    drawCircle(tx - 30, ty, 45, 3400);
    drawCircle(tx + 30, ty, 45, 3400);
    drawCircle(tx, ty + 20, 50, 3200);

    // Roots
    // Mesial root
    drawLine(tx - 25, ty + 40, tx - 45, ty + 160, 16, 3200);
    // Distal root
    drawLine(tx + 25, ty + 40, tx + 45, ty + 165, 16, 3200);

    // Pulp Chamber & Canals (Radiolucent)
    drawCircle(tx, ty + 10, 14, 900);
    drawLine(tx - 10, ty + 15, tx - 42, ty + 155, 3, 900); // Mesial canal
    drawLine(tx + 10, ty + 15, tx + 42, ty + 160, 3, 900); // Distal canal

    // Cortical socket line (Lamina Dura - radiopaque band around roots: ~2800)
    // Draw a thin radiopaque line around roots
    drawLine(tx - 37, ty + 40, tx - 58, ty + 165, 3, 2900);
    drawLine(tx + 37, ty + 40, tx + 58, ty + 170, 3, 2900);

    // Apical Lesion (radiolucent halo at distal root apex: ~900)
    // This represents periapical radiolucency / apical periodontitis
    drawCircle(tx + 45, ty + 165, 32, 950, 0.95);
    // Loss of Lamina dura at the apex
    drawCircle(tx + 45, ty + 165, 12, 950);

  } else if (drawType === "impacted_canine") {
    // Impacted maxillary canine (horizontal impaction above incisor roots)
    // Draw vertical incisor roots (Enamel ~3600, Dentin ~3000)
    for (let tx of [130, 200, 380]) {
      drawCircle(tx, 300, 25, 3100); // root body
      drawLine(tx, 300, tx, 420, 12, 3100);
      drawLine(tx, 300, tx, 420, 3, 900); // root canal
    }

    // Impacted canine lying obliquely (horizontally) above them (tx: 240, ty: 180)
    const cx = 250;
    const cy = 200;
    // Canine crown
    drawCircle(cx, cy, 32, 3500);
    // Canine body/root lying at 30 degrees
    drawLine(cx, cy, cx + 110, cy + 40, 15, 3100);
    drawLine(cx, cy, cx + 110, cy + 40, 3, 900); // canine canal
    
    // Follicular space (thin radiolucent rim around the impacted crown)
    drawCircle(cx - 3, cy, 36, 1000, 0.25);

  } else if (drawType === "periodontal_bone_loss") {
    // Draw 3 lower incisors/premolars side-by-side with horizontal/vertical bone level regression
    // Standard bone line lowered significantly
    const regressBoneLine = (x: number) => {
      if (x > 200 && x < 320) return 380; // severe vertical defect
      return 330; // horizontal bone loss
    };

    // Redraw alveolar bone with lower margin
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (y >= regressBoneLine(x)) {
          const noise = Math.sin(x / 2) * Math.cos(y / 2) * 180 + Math.random() * 80;
          pixels[idx] = 2100 + Math.floor(noise);
        } else {
          pixels[idx] = 800; // air/gingiva
        }
      }
    }

    // Draw Teeth
    for (let tx of [120, 250, 380]) {
      const isCenter = tx === 250;
      const crownY = 200;
      
      // Tooth Crown
      drawCircle(tx, crownY, 35, 3300);
      // Roots
      drawLine(tx, crownY, tx, crownY + 160, 14, 3000);
      drawLine(tx, crownY, tx, crownY + 160, 3, 900); // canal

      // Calculus spurs (small radiopaque triangles at CEJ bone level: ~3200)
      const cejY = crownY + 45;
      drawCircle(tx - 20, cejY, 6, 3400);
      drawCircle(tx + 20, cejY, 6, 3400);

      // Widened PDL space around root (especially central tooth with mobility)
      if (isCenter) {
        drawLine(tx - 11, crownY + 50, tx - 11, crownY + 160, 3, 850);
        drawLine(tx + 11, crownY + 50, tx + 11, crownY + 160, 3, 850);
      }
    }

  } else if (drawType === "sialolith") {
    // Submandibular salivary stone (Sialolith) near mandible angle
    // Draw Mandible outline (Radiopaque bone: ~2500)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        // Mandible body and angle
        const inMandible = (y > 100 && x < 120) || (y > 340 && y < 440 && x > 100);
        const inMandibleAngle = y > 240 && x < 350 && (y - 240) + (350 - x) < 180 && y < 440;
        
        if (inMandible || inMandibleAngle) {
          const noise = Math.sin(x / 4) * Math.cos(y / 4) * 120;
          pixels[idx] = 2400 + Math.floor(noise);
        }
      }
    }

    // Draw teeth on mandible
    for (let tx of [140, 200, 260]) {
      drawCircle(tx, 320, 18, 3200);
    }

    // Draw salivary stone (large, oval, laminating radiopacity in soft tissue: ~3700)
    // Sialolith in submandibular duct region (lower right soft tissue)
    const sx = 340;
    const sy = 240;
    drawCircle(sx, sy, 24, 3600); // Stone core
    drawCircle(sx, sy, 27, 3400, 0.4); // outer ring
  }

  return pixels;
}

export const PRESET_SAMPLES: DentalSample[] = [
  {
    id: "apical-1",
    name: "Periapical Radiolucency (Tooth #19)",
    description: "Classic presentation of chronic apical periodontitis. Shows a well-defined circular radiolucency around the distal root apex with loss of the surrounding lamina dura.",
    modality: "Intraoral Periapical (IOPA)",
    suggestedHistory: "Patient reports localized, dull throbbing pain in the lower left quadrant, sensitive to percussion. History of deep restoration in tooth #19.",
    drawType: "apical_periodontitis",
    defaultFindings: {
      appletHeader: {
        aiName: "Satakshi",
        standardReferenced: "White & Pharoah's Oral Radiology 8th Ed, ADA/FDA Dental Radiographic Guidelines",
        modalityVerified: "Intraoral Periapical (IOPA)"
      },
      systematicFindings: [
        {
          category: "Teeth & Caries",
          description: "Tooth #19 exhibits a large radiopaque intracoronal restoration extending close to the pulp chamber. No secondary recurrent caries observed.",
          severity: "Mild"
        },
        {
          category: "Periapical Regions",
          description: "A well-defined, unilocular radiolucency approximately 6mm in diameter is centered at the apex of the distal root of tooth #19. There is complete loss of lamina dura and periodontal ligament space continuity at the root apex.",
          severity: "Severe"
        },
        {
          category: "Alveolar Bone & Periodontium",
          description: "The crestal bone levels are normal. Lamina dura is intact along the mesial root and upper part of the distal root.",
          severity: "Normal"
        }
      ],
      diagnosticInterpretation: "Radiographic features are highly pathognomonic of chronic apical periodontitis or periapical granuloma secondary to pulpal necrosis of tooth #19. The well-demarcated boundary suggesting slow, chronic inflammatory resorption of the alveolar bone matching White and Pharoah's diagnostic criteria for periapical lesions of pulpal origin.",
      differentialDiagnosis: [
        {
          condition: "Periapical Granuloma / Radicular Cyst",
          probability: "High",
          reasoning: "Classic unilocular apical radiolucency associated with a restored, non-vital tooth, showing complete loss of cortical lamina dura."
        },
        {
          condition: "Periapical Cemento-Osseous Dysplasia (Early Stage)",
          probability: "Low",
          reasoning: "Usually occurs in mandibular anterior teeth in vital teeth, whereas this lesion is on a highly restored posterior molar."
        }
      ],
      recommendations: [
        "Perform clinical pulp vitality testing (cold, EPT) on tooth #19 to confirm pulpal necrosis.",
        "Assess tooth restorability; root canal therapy or surgical endodontic intervention is indicated.",
        "Follow-up with IOPA in 6 months to evaluate bone healing and cortical boundary regeneration."
      ]
    }
  },
  {
    id: "impacted-1",
    name: "Maxillary Canine Impaction (Palatal)",
    description: "Impaction of the maxillary right canine tooth. Positioned obliquely/horizontally, crowding adjacent incisor roots with soft follicular outline.",
    modality: "Intraoral Periapical (IOPA)",
    suggestedHistory: "Asymptomatic 14-year-old female presenting with delayed eruption of the maxillary right permanent canine. Over-retained primary canine is clinically visible.",
    drawType: "impacted_canine",
    defaultFindings: {
      appletHeader: {
        aiName: "Satakshi",
        standardReferenced: "White & Pharoah's Oral Radiology (Chapter on Anomalies), AAOMR Impaction Standards",
        modalityVerified: "Intraoral Periapical (IOPA)"
      },
      systematicFindings: [
        {
          category: "Anomalies",
          description: "Maxillary right permanent canine is severely impacted, oriented in an oblique horizontal direction above the roots of the central and lateral incisors.",
          severity: "Severe"
        },
        {
          category: "Teeth & Caries",
          description: "The crown of the impacted canine lies in close proximity to the middle third of the lateral incisor root. No active external root resorption of the lateral incisor is visible on this slice, but close monitoring is required.",
          severity: "Moderate"
        },
        {
          category: "Periphery & Follicle",
          description: "A thin, uniform radiolucent follicular space (< 2mm) surrounds the crown of the impacted permanent canine, indicating normal follicular envelope with no signs of dentigerous cyst formation.",
          severity: "Normal"
        }
      ],
      diagnosticInterpretation: "Skeletal horizontal impaction of permanent maxillary right canine, resembling the classical descriptions of ectopic eruption pathways in White & Pharoah. The crown is palatally displaced relative to the incisor roots. The thin cortical boundary of the follicle indicates benign non-cystic containment.",
      differentialDiagnosis: [
        {
          condition: "Palatally Impacted Maxillary permanent Canine",
          probability: "High",
          reasoning: "Classic horizontal/oblique positioning above the incisors root apex with retained primary predecessor."
        },
        {
          condition: "Dentigerous Cyst around permanent Canine",
          probability: "Low",
          reasoning: "The follicular space is strictly less than 2.5mm in width, which does not support a diagnostic criteria for a cyst."
        }
      ],
      recommendations: [
        "Refer to orthodontist and oral surgeon for joint consultation regarding surgical exposure and orthodontic traction.",
        "Recommend a CBCT scan to precisely map the 3D palatal-buccal coordinates of the crown and assess root contact with incisors.",
        "Plan extraction of the over-retained primary canine once permanent tooth traction is initiated."
      ]
    }
  },
  {
    id: "periodontal-1",
    name: "Severe Periodontal Bone Loss",
    description: "Marked generalized horizontal bone loss with localized angular vertical bone defects, accompanied by prominent subgingival calculus spurs at the CEJ.",
    modality: "Bitewing",
    suggestedHistory: "Patient presents with generalized tooth mobility, bleeding on brushing, and deep periodontal pocket depths (6-8mm) in the mandibular anterior segment.",
    drawType: "periodontal_bone_loss",
    defaultFindings: {
      appletHeader: {
        aiName: "Satakshi",
        standardReferenced: "AAP/EFP Periodontal Disease Classification Standards, White & Pharoah (Chapter on Periodontal Disease)",
        modalityVerified: "Bitewing"
      },
      systematicFindings: [
        {
          category: "Alveolar Bone & Periodontium",
          description: "Severe generalized horizontal alveolar bone loss exceeding 50% of root length. Localized vertical (angular) osseous defect observed on the mesial aspect of the central tooth, extending to the apical third.",
          severity: "Critical"
        },
        {
          category: "Teeth & Caries",
          description: "Heavy, radiopaque triangular calculus projections (subgingival calculus spurs) are visible bilaterally at the cemento-enamel junctions (CEJ) of all teeth in this view.",
          severity: "Severe"
        },
        {
          category: "Anomalies",
          description: "Widening of the periodontal ligament (PDL) space is noted surrounding the central tooth root, indicating secondary occlusal trauma or advanced mobility.",
          severity: "Severe"
        }
      ],
      diagnosticInterpretation: "Radiographic diagnosis is consistent with Stage IV, Grade C Periodontitis. The extensive horizontal bone regression and localized vertical cratering correspond to the advanced tissue destruction models outlined in White and Pharoah. The prominent interproximal calculus projections are the primary radiopaque etiologic factors.",
      differentialDiagnosis: [
        {
          condition: "Stage IV, Grade C Generalized Periodontitis",
          probability: "High",
          reasoning: "Generalized horizontal bone loss >50% of root height combined with localized vertical angular bone defects and visible subgingival calculus."
        },
        {
          condition: "Langerhans Cell Histiocytosis (Floating teeth)",
          probability: "Low",
          reasoning: "Usually presents as scooped-out bone defects without standard inflammatory calculus triggers, which are heavily present here."
        }
      ],
      recommendations: [
        "Initiate comprehensive periodontal therapy including deep scaling and root planing (SRP).",
        "Refer to Periodontist for surgical evaluation, bone grafting, or guided tissue regeneration (GTR) for the vertical osseous defect.",
        "Fabricate periodontal splinting to stabilize mobile teeth and eliminate traumatic occlusal forces.",
        "Enforce strict 3-month periodontal maintenance intervals."
      ]
    }
  },
  {
    id: "sialolith-1",
    name: "Submandibular Duct Sialolith",
    description: "A large, densely radiopaque bean-shaped salivary calculus situated in the right submandibular space, projecting near the mandibular angle.",
    modality: "Panoramic (OPG)",
    suggestedHistory: "Patient complaining of recurrent painful swelling under the right side of the jaw, especially during or immediately after meals.",
    drawType: "sialolith",
    defaultFindings: {
      appletHeader: {
        aiName: "Satakshi",
        standardReferenced: "White & Pharoah (Chapter on Salivary Gland Disease), AAOMR soft tissue calcification guidelines",
        modalityVerified: "Panoramic (OPG)"
      },
      systematicFindings: [
        {
          category: "Anomalies",
          description: "A large, well-defined, oval-shaped radiopaque mass measuring approximately 15mm x 8mm is located in the right submandibular soft tissue region, near the lower border and angle of the mandible.",
          severity: "Severe"
        },
        {
          category: "Maxillary/Mandibular Structures",
          description: "The bony cortex of the mandibular angle is intact with no erosion or cortical expansion. The lesion is clearly a soft-tissue calcification superimposed or lying adjacent to the bone.",
          severity: "Normal"
        },
        {
          category: "Teeth & Caries",
          description: "Lower molars are present and show normal bone support. No obvious odontogenic infection source is visible.",
          severity: "Normal"
        }
      ],
      diagnosticInterpretation: "Sialolith of the right submandibular gland duct (Wharton's duct). The uniform, high radiopacity and laminated, bean-shaped pattern matches the classical criteria of salivary gland calculi described in White and Pharoah. The clinical correlation of post-prandial swelling strongly supports salivary obstruction.",
      differentialDiagnosis: [
        {
          condition: "Submandibular Duct Sialolith (Wharton's Duct)",
          probability: "High",
          reasoning: "Classic bean-shaped high radiopacity located below the mandibular border with matching post-prandial pain history."
        },
        {
          condition: "Calcified Submandibular Lymph Node",
          probability: "Medium",
          reasoning: "Common in this anatomical region, but typically exhibits a more irregular, cauliflower-like radiopacity rather than a smooth, laminated, oval stone."
        }
      ],
      recommendations: [
        "Refer to Oral and Maxillofacial Surgeon for sialolithotomy or conservative sialendoscopy.",
        "Recommend sialogogues (e.g. lemon drops), gland massage, and aggressive hydration to assist passage if stone is accessible.",
        "Obtain a mandibular occlusal view (cross-sectional) to precisely locate the stone's position (buccal/lingual) relative to the mandible."
      ]
    }
  }
];
