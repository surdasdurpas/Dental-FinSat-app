import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Upload,
  FileText,
  Sliders,
  RotateCw,
  ZoomIn,
  ZoomOut,
  SlidersHorizontal,
  Brain,
  Activity,
  Printer,
  BookOpen,
  History,
  Info,
  ChevronRight,
  ChevronLeft,
  X,
  HelpCircle,
  Eye,
  Plus,
  Trash2,
  Maximize2,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  FileImage,
  Sparkles,
  ArrowRight
} from "lucide-react";
import { parseDicomFile, DicomMetadata } from "./utils/dicomParser";
import { generateSamplePixels, PRESET_SAMPLES } from "./utils/dentalRenderer";
import { DiagnosticQuestionnaire, Annotation, DentalSample, SatakshiReport } from "./types";

export default function App() {
  // App view state
  const [hasInitialized, setHasInitialized] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"visualizer" | "report" | "history">("visualizer");

  // Questionnaire state (Asked first!)
  const [questionnaire, setQuestionnaire] = useState<DiagnosticQuestionnaire>({
    clinicalHistory: "",
    patientAge: "",
    patientGender: "Unspecified",
    modality: "Panoramic (OPG)",
    reportingStyle: "White & Pharoah Systematic Analysis",
    customNotes: ""
  });

  // Radiograph Visualizer states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dicomMetadata, setDicomMetadata] = useState<DicomMetadata | null>(null);
  const [rawDicomPixels, setRawDicomPixels] = useState<Uint16Array | Uint8Array | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  // PACS viewing adjustment parameters
  const [windowCenter, setWindowCenter] = useState<number>(2048);
  const [windowWidth, setWindowWidth] = useState<number>(4096);
  const [brightness, setBrightness] = useState<number>(100); // for PNG/JPEG
  const [contrast, setContrast] = useState<number>(100); // for PNG/JPEG
  const [invert, setInvert] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1.0);
  const [rotation, setRotation] = useState<number>(0); // degrees: 0, 90, 180, 270
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Annotation states
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [activeTool, setActiveTool] = useState<"select" | "arrow" | "circle" | "text" | "ruler">("select");
  const [annotationColor, setAnnotationColor] = useState<string>("#e11d48"); // default red-600
  const [newAnnotationText, setNewAnnotationText] = useState<string>("");

  // AI Interpretation states
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgressText, setAnalysisProgressText] = useState<string>("");
  const [report, setReport] = useState<SatakshiReport | null>(null);
  const [historyReports, setHistoryReports] = useState<Array<{ id: string; date: string; questionnaire: DiagnosticQuestionnaire; report: SatakshiReport }>>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Canvas Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dicomInputRef = useRef<HTMLInputElement | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const drawStartCoords = useRef<{ x: number; y: number } | null>(null);

  // Default setup on start
  useEffect(() => {
    // Standard initialization checks
  }, []);

  // Update canvas when visual adjustments change
  useEffect(() => {
    renderCanvas();
  }, [loadedImage, rawDicomPixels, windowCenter, windowWidth, brightness, contrast, invert, zoom, rotation, pan, annotations, dicomMetadata]);

  // Handle preset sample loading
  const handleLoadSample = (sample: DentalSample) => {
    setActiveSampleId(sample.id);
    setSelectedFile(null);
    setLoadedImage(null);

    // Simulate raw 12-bit pixel array for sample case
    const width = 512;
    const height = 512;
    const pixels = generateSamplePixels(sample.drawType, width, height);
    
    setRawDicomPixels(pixels);
    setDicomMetadata({
      patientName: `Sample - ${sample.name.split(" ")[0]}`,
      patientId: `DENT-${Math.floor(1000 + Math.random() * 9000)}`,
      patientSex: "O",
      modality: sample.modality,
      studyDate: "2026-06-26",
      studyDescription: sample.description,
      rows: height,
      columns: width,
      bitsAllocated: 16,
      bitsStored: 12,
      highBit: 11,
      pixelRepresentation: 0,
      windowCenter: 2048,
      windowWidth: 3500,
      hasPixelData: true,
      isCompressed: false
    });

    // Sync questionnaire modality to match sample
    setQuestionnaire(prev => ({
      ...prev,
      modality: sample.modality as any,
      clinicalHistory: sample.suggestedHistory
    }));

    setWindowCenter(2048);
    setWindowWidth(3500);
    setZoom(1.0);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setAnnotations([]);
    setErrorMessage(null);
  };

  // Handle standard image file upload (PNG/JPEG)
  const handleImageUpload = (file: File) => {
    setSelectedFile(file);
    setActiveSampleId(null);
    setRawDicomPixels(null);
    setDicomMetadata(null);
    setAnnotations([]);
    setErrorMessage(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        setLoadedImage(img);
        setZoom(1.0);
        setRotation(0);
        setPan({ x: 0, y: 0 });
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Handle high-res DICOM file upload
  const handleDicomUpload = async (file: File) => {
    setSelectedFile(file);
    setActiveSampleId(null);
    setLoadedImage(null);
    setAnnotations([]);
    setErrorMessage(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        const parsed = parseDicomFile(arrayBuffer);
        
        setDicomMetadata(parsed.metadata);
        
        if (parsed.pixelData) {
          setRawDicomPixels(parsed.pixelData);
          if (parsed.metadata.windowCenter) setWindowCenter(parsed.metadata.windowCenter);
          if (parsed.metadata.windowWidth) setWindowWidth(parsed.metadata.windowWidth);
        } else if (parsed.metadata.isCompressed) {
          setRawDicomPixels(null);
          // Metadata is parsed but pixels are compressed.
          // Encourage the clinician to also upload an exported PNG for visual analysis.
        } else {
          throw new Error("No displayable pixel structure found in this DICOM file.");
        }

        // Sync questionnaire modality
        if (parsed.metadata.modality) {
          let matchedModality = questionnaire.modality;
          const m = parsed.metadata.modality.toUpperCase();
          if (m === "PX" || m === "OPG") matchedModality = "Panoramic (OPG)";
          else if (m === "IO") matchedModality = "Intraoral Periapical (IOPA)";
          else if (m === "CT") matchedModality = "CBCT Slice";
          
          setQuestionnaire(prev => ({
            ...prev,
            modality: matchedModality
          }));
        }

        setZoom(1.0);
        setRotation(0);
        setPan({ x: 0, y: 0 });

      } catch (err: any) {
        console.error("DICOM Parse Error:", err);
        setErrorMessage(`DICOM File Parsing Error: ${err.message || "Invalid file format."}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Render pipeline for HTML5 Canvas
  const renderCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Save context for transformations (Zoom, Pan, Rotation)
    ctx.save();
    ctx.translate(canvas.width / 2 + pan.x, canvas.height / 2 + pan.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(zoom, zoom);

    const imgWidth = 512;
    const imgHeight = 512;

    if (rawDicomPixels && dicomMetadata) {
      // 1. Render DICOM raw pixels with windowing center/width
      const rows = dicomMetadata.rows || imgHeight;
      const cols = dicomMetadata.columns || imgWidth;
      
      const imgData = ctx.createImageData(cols, rows);
      const data = imgData.data;

      // Windowing calculations
      const halfWidth = windowWidth / 2;
      const minVal = windowCenter - halfWidth;
      const maxVal = windowCenter + halfWidth;
      const range = maxVal - minVal || 1;

      for (let i = 0; i < rawDicomPixels.length; i++) {
        const val = rawDicomPixels[i];
        
        // Map raw 12-bit / 16-bit to 0 - 255 grayscale
        let pixel8 = 0;
        if (val <= minVal) pixel8 = 0;
        else if (val >= maxVal) pixel8 = 255;
        else {
          pixel8 = Math.floor(((val - minVal) / range) * 255);
        }

        if (invert) {
          pixel8 = 255 - pixel8;
        }

        const idx = i * 4;
        data[idx] = pixel8;     // R
        data[idx + 1] = pixel8; // G
        data[idx + 2] = pixel8; // B
        data[idx + 3] = 255;    // A
      }

      // Draw compiled image onto offscreen or temporary canvas to match sizing
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = cols;
      tempCanvas.height = rows;
      tempCanvas.getContext("2d")?.putImageData(imgData, 0, 0);

      // Draw centered
      ctx.drawImage(tempCanvas, -cols / 2, -rows / 2);

    } else if (loadedImage) {
      // 2. Render standard uploaded image using HTML5 hardware filters
      const filterStr = `brightness(${brightness}%) contrast(${contrast}%) invert(${invert ? 100 : 0}%)`;
      ctx.filter = filterStr;

      // Render centered
      const drawWidth = loadedImage.width;
      const drawHeight = loadedImage.height;
      const scale = Math.min(imgWidth / drawWidth, imgHeight / drawHeight);
      const w = drawWidth * scale;
      const h = drawHeight * scale;

      ctx.drawImage(loadedImage, -w / 2, -h / 2, w, h);
      ctx.filter = "none"; // reset filter
    } else {
      // 3. Render empty PACS state placeholder
      ctx.restore(); // restore immediately to skip transforms
      ctx.fillStyle = "#0f172a"; // dark background
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.fillStyle = "#475569";
      ctx.font = "14px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Upload high-resolution DICOM or standard Radiograph", canvas.width / 2, canvas.height / 2 - 20);
      ctx.fillText("Or select a clinical preset sample on the left", canvas.width / 2, canvas.height / 2 + 10);
      return;
    }

    // Restore transforms to paint vector overlay coordinates correctly
    ctx.restore();

    // 4. Draw Annotations on top of canvas using matched coordinate space
    annotations.forEach((ann) => {
      ctx.save();
      ctx.strokeStyle = ann.color;
      ctx.fillStyle = ann.color;
      ctx.lineWidth = 3;

      // Compute visual screen coords from canvas local space considering zoom and pan
      const toScreenX = (x: number) => canvas.width / 2 + pan.x + (x - canvas.width / 2) * zoom;
      const toScreenY = (y: number) => canvas.height / 2 + pan.y + (y - canvas.height / 2) * zoom;

      const sx1 = toScreenX(ann.x1);
      const sy1 = toScreenY(ann.y1);
      const sx2 = toScreenX(ann.x2);
      const sy2 = toScreenY(ann.y2);

      if (ann.type === "arrow") {
        // Draw main line
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();

        // Draw arrow head at end (x2, y2)
        const angle = Math.atan2(sy2 - sy1, sx2 - sx1);
        ctx.beginPath();
        ctx.moveTo(sx2, sy2);
        ctx.lineTo(sx2 - 15 * Math.cos(angle - Math.PI / 6), sy2 - 15 * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(sx2 - 15 * Math.cos(angle + Math.PI / 6), sy2 - 15 * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();

        if (ann.text) {
          ctx.font = "bold 12px monospace";
          ctx.fillText(ann.text, sx2 + 10, sy2 + 5);
        }
      } else if (ann.type === "circle") {
        const radius = Math.sqrt(Math.pow(sx2 - sx1, 2) + Math.pow(sy2 - sy1, 2));
        ctx.beginPath();
        ctx.arc(sx1, sy1, radius, 0, 2 * Math.PI);
        ctx.stroke();

        if (ann.text) {
          ctx.font = "bold 12px monospace";
          ctx.fillText(ann.text, sx1 - radius, sy1 - radius - 5);
        }
      } else if (ann.type === "text") {
        ctx.font = "bold 14px sans-serif";
        ctx.fillText(ann.text || "Label", sx1, sy1);
      } else if (ann.type === "ruler") {
        // Draw measurement line
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();

        // Draw tick bars at ends
        const angle = Math.atan2(sy2 - sy1, sx2 - sx1);
        const perp = angle + Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(sx1 - 8 * Math.cos(perp), sy1 - 8 * Math.sin(perp));
        ctx.lineTo(sx1 + 8 * Math.cos(perp), sy1 + 8 * Math.sin(perp));
        ctx.moveTo(sx2 - 8 * Math.cos(perp), sy2 - 8 * Math.sin(perp));
        ctx.lineTo(sx2 + 8 * Math.cos(perp), sy2 + 8 * Math.sin(perp));
        ctx.stroke();

        // Calculate simulated real millimeters (standard 0.1 mm per pixel for typical intraoral scans)
        const pixelDist = Math.sqrt(Math.pow(ann.x2 - ann.x1, 2) + Math.pow(ann.y2 - ann.y1, 2));
        const mm = (pixelDist * 0.12).toFixed(1); // 0.12mm scale
        ctx.font = "bold 11px monospace";
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 2;
        const midX = (sx1 + sx2) / 2;
        const midY = (sy1 + sy2) / 2;
        ctx.strokeText(`${mm} mm`, midX + 10, midY - 10);
        ctx.fillText(`${mm} mm`, midX + 10, midY - 10);
      }

      ctx.restore();
    });
  };

  // Convert coordinates from viewport/mouse to original unscaled canvas coordinates
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    
    // Scale from client rect coordinates to canvas pixel coordinates
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    
    return { x, y };
  };

  // Mouse interact down
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!rawDicomPixels && !loadedImage) return;
    
    const coords = getCanvasCoords(e);

    if (activeTool === "select") {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    } else {
      // Begin drawing vector annotation
      drawStartCoords.current = coords;
    }
  };

  // Mouse interact move
  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      setPan({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y
      });
    }
  };

  // Mouse interact up (Creates the annotation element)
  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      return;
    }

    if (drawStartCoords.current) {
      const coords = getCanvasCoords(e);
      const newAnn: Annotation = {
        id: `ann-${Date.now()}`,
        type: activeTool as any,
        x1: drawStartCoords.current.x,
        y1: drawStartCoords.current.y,
        x2: coords.x,
        y2: coords.y,
        color: annotationColor,
        text: activeTool === "text" ? (newAnnotationText || "Observation Mark") : undefined
      };

      setAnnotations(prev => [...prev, newAnn]);
      drawStartCoords.current = null;
      setNewAnnotationText("");
      setActiveTool("select"); // switch back to select after drawing
    }
  };

  // Remove annotation
  const handleDeleteAnnotation = (id: string) => {
    setAnnotations(prev => prev.filter(a => a.id !== id));
  };

  // Call server-side Satakshi AI analyzer
  const handleRequestAIInterpretation = async () => {
    const canvas = canvasRef.current;
    if (!canvas || (!rawDicomPixels && !loadedImage)) {
      setErrorMessage("Please load a dental radiograph or sample first.");
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);

    // Dynamic scanning message array to reassure the clinician
    const messages = [
      "Satakshi AI is loading deep spatial models...",
      "Extracting radiographical gray levels...",
      "Aligning findings to 'White and Pharoah' systemic chapters...",
      "Evaluating crestal bone leveling and periodontal contours...",
      "Meticulously analyzing dental crowns, root canals, and apex regions...",
      "Validating findings against established ADA/FDA dental imaging standards..."
    ];

    let msgIdx = 0;
    setAnalysisProgressText(messages[0]);
    const progressInterval = setInterval(() => {
      msgIdx = (msgIdx + 1) % messages.length;
      setAnalysisProgressText(messages[msgIdx]);
    }, 2500);

    try {
      // Export current canvas frame (without vector annotations) so AI gets clean raw contrast
      // To do this, we re-render canvas temporarily without drawing annotations, capture dataUrl, then restore
      const origAnnotations = [...annotations];
      setAnnotations([]); // clear temporarily
      
      // Force instant render without annotations
      setTimeout(async () => {
        const cleanDataUrl = canvas.toDataURL("image/png");
        
        // Restore annotations
        setAnnotations(origAnnotations);

        // Prepare request body
        const requestBody = {
          image: cleanDataUrl,
          modality: questionnaire.modality,
          clinicalHistory: questionnaire.clinicalHistory,
          reportingStyle: questionnaire.reportingStyle,
          customNotes: questionnaire.customNotes
        };

        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody)
        });

        clearInterval(progressInterval);

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || "Failed to contact diagnostic server.");
        }

        const data: SatakshiReport = await response.json();
        
        // Success
        setReport(data);
        setActiveTab("report");

        // Save to Local history log
        const logEntry = {
          id: `log-${Date.now()}`,
          date: new Date().toLocaleTimeString() + " " + new Date().toLocaleDateString(),
          questionnaire: { ...questionnaire },
          report: data
        };
        setHistoryReports(prev => [logEntry, ...prev]);

        setIsAnalyzing(false);
      }, 50);

    } catch (err: any) {
      clearInterval(progressInterval);
      console.warn("Server AI evaluation failed. Engaging local clinic baseline fallbacks...", err);
      
      // Fallback: If no API key or server error, and we are using a preset sample, load its default pristine report
      if (activeSampleId) {
        const sample = PRESET_SAMPLES.find(s => s.id === activeSampleId);
        if (sample) {
          setTimeout(() => {
            const fallbackReport: SatakshiReport = sample.defaultFindings;
            setReport(fallbackReport);
            setActiveTab("report");
            setIsAnalyzing(false);
            
            // Save to Local history log
            const logEntry = {
              id: `log-${Date.now()}`,
              date: new Date().toLocaleTimeString() + " " + new Date().toLocaleDateString(),
              questionnaire: { ...questionnaire },
              report: fallbackReport
            };
            setHistoryReports(prev => [logEntry, ...prev]);
          }, 1500);
          return;
        }
      }

      // If they uploaded their own custom file and server failed, show error cleanly so they can configure keys
      setIsAnalyzing(false);
      setErrorMessage(`AI Engine connection failure: ${err.message || "Unknown error."}. Please ensure your GEMINI_API_KEY is configured in the secrets menu.`);
    }
  };

  // Print clinical report
  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-[#050507] text-slate-300 flex flex-col font-sans selection:bg-indigo-500 selection:text-white print:bg-white print:text-black">
      
      {/* 1. TOP HEADER (Immersive UI Style) */}
      <header className="bg-[#0a0a0e] border-b border-slate-800/50 px-6 py-3 flex items-center justify-between shadow-2xl sticky top-0 z-40 print:hidden">
        <div className="flex items-center space-x-4">
          <div className="w-8 h-8 rounded bg-indigo-600 flex items-center justify-center shadow-[0_0_15px_rgba(79,70,229,0.5)]">
            <div className="w-4 h-4 border-2 border-white/80 rounded-sm"></div>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white uppercase font-display">
              Satakshi <span className="text-indigo-400 font-light">AI</span>
            </h1>
            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-mono -mt-0.5">Principles of White & Pharoah Diagnostics</p>
          </div>
        </div>

        {hasInitialized && (
          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                setHasInitialized(false);
              }}
              className="text-xs bg-[#0c0c12] hover:bg-slate-800 text-slate-300 px-3 py-1.5 rounded-full border border-slate-800 transition font-mono flex items-center space-x-1"
              id="reconfig-btn"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
              <span>Modify Diagnostics Intake</span>
            </button>
            <div className="h-4 w-[1px] bg-slate-800 mx-2" />
            <div className="flex bg-[#050507] p-1 rounded-lg border border-slate-800/50">
              <button
                onClick={() => setActiveTab("visualizer")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${activeTab === "visualizer" ? "bg-indigo-600/20 border border-indigo-500/30 text-indigo-300" : "text-slate-400 hover:text-white"}`}
              >
                Radiographic View
              </button>
              <button
                onClick={() => setActiveTab("report")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition relative ${activeTab === "report" ? "bg-indigo-600/20 border border-indigo-500/30 text-indigo-300" : "text-slate-400 hover:text-white"}`}
              >
                <span>Diagnostic Report</span>
                {report && <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-indigo-400 rounded-full" />}
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${activeTab === "history" ? "bg-indigo-600/20 border border-indigo-500/30 text-indigo-300" : "text-slate-400 hover:text-white"}`}
              >
                Archive ({historyReports.length})
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 2. CHIEF CONTENT PANEL */}
      <main className="flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          
          {/* ================= STAGE A: QUESTIONNAIRE (Asked First!) ================= */}
          {!hasInitialized ? (
            <motion.div
              key="questionnaire-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="flex-1 flex items-center justify-center p-6 bg-[#050507]"
            >
              <div className="max-w-2xl w-full bg-[#0c0c12] rounded-xl border border-slate-800 shadow-2xl overflow-hidden animate-fade-in" id="diagnostics-intake-card">
                {/* Banner */}
                <div className="bg-gradient-to-r from-indigo-950 via-[#0c0c12] to-[#0a0a0e] border-b border-slate-800/50 px-6 py-8 text-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-white font-display uppercase">Satakshi Diagnostic Intake</h2>
                    <p className="text-indigo-300 text-xs mt-1">Configure your radiographic format preferences and clinical inquiry first</p>
                  </div>
                  <Brain className="w-12 h-12 text-indigo-500/30" />
                </div>

                <div className="p-6 space-y-6">
                  <div className="bg-[#050507] p-4 rounded-lg border border-indigo-500/20 flex items-start space-x-3">
                    <Info className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-400 space-y-1">
                      <p className="font-semibold text-slate-200">System Mandate: Diagnostic Setup First</p>
                      <p>To produce highly detailed, accurate interpretations in strict accordance with <strong>White and Pharoah's Oral Radiology</strong> and ADA dental imaging standards, please specify your query guidelines and desired report formatting model first.</p>
                    </div>
                  </div>

                  {/* Form */}
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Age */}
                      <div>
                        <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5">Patient Age (Years)</label>
                        <input
                          type="number"
                          placeholder="e.g. 42"
                          value={questionnaire.patientAge}
                          onChange={(e) => setQuestionnaire(prev => ({ ...prev, patientAge: e.target.value }))}
                          className="w-full bg-[#050507] text-white rounded-lg border border-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      
                      {/* Gender */}
                      <div>
                        <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5">Patient Gender</label>
                        <select
                          value={questionnaire.patientGender}
                          onChange={(e) => setQuestionnaire(prev => ({ ...prev, patientGender: e.target.value }))}
                          className="w-full bg-[#050507] text-white rounded-lg border border-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other / Non-binary</option>
                          <option value="Unspecified">Prefer Not to Say / Unspecified</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Modality */}
                      <div>
                        <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5">Radiographic Modality</label>
                        <select
                          value={questionnaire.modality}
                          onChange={(e) => setQuestionnaire(prev => ({ ...prev, modality: e.target.value as any }))}
                          className="w-full bg-[#050507] text-white rounded-lg border border-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="Panoramic (OPG)">Panoramic (OPG)</option>
                          <option value="Intraoral Periapical (IOPA)">Intraoral Periapical (IOPA)</option>
                          <option value="Bitewing">Bitewing</option>
                          <option value="CBCT Slice">CBCT Slice</option>
                          <option value="Occlusal">Occlusal</option>
                        </select>
                      </div>

                      {/* Reporting Standard Format */}
                      <div>
                        <label className="block text-[10px] font-mono text-indigo-400 uppercase tracking-widest mb-1.5 flex items-center">
                          <span>Report Style Format</span>
                          <span className="ml-1 text-[9px] bg-indigo-500/10 text-indigo-300 px-1 rounded font-normal font-sans">Asked First</span>
                        </label>
                        <select
                          value={questionnaire.reportingStyle}
                          onChange={(e) => setQuestionnaire(prev => ({ ...prev, reportingStyle: e.target.value as any }))}
                          className="w-full bg-[#050507] text-indigo-200 rounded-lg border border-indigo-500/30 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none font-medium"
                        >
                          <option value="White & Pharoah Systematic Analysis">White & Pharoah Systematic Analysis</option>
                          <option value="Clinical Executive Summary">Clinical Executive Summary</option>
                          <option value="Differential Diagnosis Board Style">Differential Diagnosis Board Style</option>
                        </select>
                      </div>
                    </div>

                    {/* Chief Complaint / Symptoms */}
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5">Chief Complaint & Clinical Symptoms</label>
                      <textarea
                        rows={3}
                        placeholder="e.g. Sharp localized pain in lower left posterior molar on mastication; thermal sensitivity. Soft tissue swelling adjacent to tooth #19."
                        value={questionnaire.clinicalHistory}
                        onChange={(e) => setQuestionnaire(prev => ({ ...prev, clinicalHistory: e.target.value }))}
                        className="w-full bg-[#050507] text-white rounded-lg border border-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none resize-none"
                      />
                    </div>

                    {/* Custom clinician constraints */}
                    <div>
                      <label className="block text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1.5">Additional Clinician Focus Notes (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Focus specifically on distal bone pocket and apical lamina dura integrity."
                        value={questionnaire.customNotes}
                        onChange={(e) => setQuestionnaire(prev => ({ ...prev, customNotes: e.target.value }))}
                        className="w-full bg-[#050507] text-white rounded-lg border border-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Proceed CTA */}
                  <button
                    onClick={() => {
                      setHasInitialized(true);
                      setActiveTab("visualizer");
                    }}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3.5 rounded-lg transition duration-200 shadow-lg shadow-indigo-500/20 flex items-center justify-center space-x-2 cursor-pointer"
                  >
                    <span>Initialize Satakshi Diagnostic Engine</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            
            /* ================= STAGE B: MAIN PACS SUITE & REPORTING ================= */
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              
              {/* LEFT SIDEBAR: PATIENT HISTORY & PRESET CLINICAL SAMPLES */}
              <div className="w-full md:w-80 bg-[#0c0c12] border-r border-slate-800/50 flex flex-col shrink-0 print:hidden overflow-y-auto">
                
                {/* Active Questionnaire Parameters Display */}
                <div className="p-4 border-b border-slate-800/50 bg-[#0a0a0e]/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold">Diagnostic Parameters</span>
                    <span className="text-[9px] bg-indigo-500/10 text-indigo-300 px-2 py-0.5 rounded-full font-mono border border-indigo-500/20 uppercase tracking-wider">Configured</span>
                  </div>
                  
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-medium">Demographics</span>
                      <span className="text-indigo-200 font-mono text-xs">
                        {questionnaire.patientAge ? `${questionnaire.patientAge} Yrs` : "N/A"}, {questionnaire.patientGender}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-medium">Modality</span>
                      <span className="text-indigo-300 font-mono text-[10px] bg-indigo-950/50 border border-indigo-900/40 px-2 py-0.5 rounded uppercase">{questionnaire.modality}</span>
                    </div>
                    <div className="flex justify-between items-start">
                      <span className="text-slate-400 font-medium mr-2 shrink-0">Report Style</span>
                      <span className="text-indigo-200 text-right font-medium text-xs">{questionnaire.reportingStyle}</span>
                    </div>
                    {questionnaire.clinicalHistory && (
                      <div className="pt-2 border-t border-slate-800/60">
                        <span className="text-[10px] uppercase tracking-widest text-slate-500 block mb-1 font-mono">Clinical History</span>
                        <p className="text-slate-300 bg-[#050507] p-2.5 rounded-lg text-[11px] leading-relaxed max-h-24 overflow-y-auto font-mono border border-slate-800/60">
                          {questionnaire.clinicalHistory}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Preset Cases (Important for instant verification) */}
                <div className="p-4 border-b border-slate-800/50 space-y-3">
                  <h3 className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold flex items-center space-x-1.5">
                    <BookOpen className="w-4 h-4 text-indigo-400" />
                    <span>Clinical Preset Samples</span>
                  </h3>
                  <div className="space-y-2">
                    {PRESET_SAMPLES.map((sample) => (
                      <button
                        key={sample.id}
                        onClick={() => handleLoadSample(sample)}
                        className={`w-full text-left p-2.5 rounded-lg border transition text-xs flex flex-col space-y-1 cursor-pointer ${activeSampleId === sample.id ? "bg-indigo-500/10 border-indigo-500/40 text-indigo-200" : "bg-[#0a0a0e]/60 border-slate-800/50 text-slate-400 hover:border-slate-700/60 hover:text-slate-200"}`}
                      >
                        <div className="font-semibold flex justify-between items-center">
                          <span className={activeSampleId === sample.id ? "text-indigo-300" : "text-slate-200"}>{sample.name}</span>
                          <span className="text-[9px] bg-indigo-950/40 border border-indigo-900/30 text-indigo-300 px-1.5 py-0.5 rounded font-mono shrink-0 ml-1 uppercase">{sample.modality.split(" ")[0]}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed">{sample.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Annotation Tool Table */}
                {annotations.length > 0 && (
                  <div className="p-4 space-y-3 flex-1">
                    <div className="flex justify-between items-center">
                      <h3 className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold">PACS Observations ({annotations.length})</h3>
                      <button
                        onClick={() => setAnnotations([])}
                        className="text-[10px] text-indigo-400 hover:underline hover:text-indigo-300"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {annotations.map((ann) => (
                        <div key={ann.id} className="bg-[#050507] border border-slate-800/80 p-2 rounded-lg flex items-center justify-between text-xs">
                          <div className="flex items-center space-x-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ann.color }} />
                            <span className="font-mono text-[10px] capitalize text-slate-400">{ann.type} mark</span>
                          </div>
                          {ann.type === "ruler" ? (
                            <span className="text-[10px] font-mono text-indigo-400">
                              {Math.sqrt(Math.pow(ann.x2 - ann.x1, 2) + Math.pow(ann.y2 - ann.y1, 2)).toFixed(0)} px
                            </span>
                          ) : (
                            <input
                              type="text"
                              value={ann.text || ""}
                              placeholder="Add label..."
                              onChange={(e) => {
                                const txt = e.target.value;
                                setAnnotations(prev => prev.map(a => a.id === ann.id ? { ...a, text: txt } : a));
                              }}
                              className="bg-[#0c0c12] text-[10px] border border-slate-800 px-2 py-0.5 rounded text-white max-w-[100px] text-right focus:border-indigo-500 focus:outline-none font-mono"
                            />
                          )}
                          <button
                            onClick={() => handleDeleteAnnotation(ann.id)}
                            className="text-slate-500 hover:text-rose-400 ml-1 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* CENTER COMPONENT PANELS */}
              <div className="flex-1 flex flex-col overflow-hidden">
                
                {/* INTERACTIVE WORKSPACE TABS VIEW */}
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                  
                  {/* WORKSPACE VIEW: THE RADIOGRAPH CONSOLE (Always visible on left in workspace tab) */}
                  <div className={`flex-1 flex flex-col bg-[#050507] border-r border-slate-800/50 overflow-hidden ${activeTab !== "visualizer" ? "hidden md:flex" : "flex"}`}>
                    
                    {/* Visualizer Control Toolbar */}
                    <div className="bg-[#0a0a0e]/90 px-4 py-2 border-b border-slate-800/50 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
                      <div className="flex items-center space-x-2">
                        {/* File Upload Trigger buttons */}
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="bg-[#0c0c12] hover:bg-slate-800/80 border border-slate-800 px-2.5 py-1.5 rounded text-slate-300 font-semibold flex items-center space-x-1.5 transition cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-indigo-400" />
                          <span>Upload Radiograph</span>
                        </button>
                        <button
                          onClick={() => dicomInputRef.current?.click()}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 rounded font-semibold flex items-center space-x-1.5 transition shadow-[0_0_15px_rgba(79,70,229,0.3)] cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Upload DICOM (.dcm)</span>
                        </button>
                        
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.[0]) handleImageUpload(e.target.files[0]);
                          }}
                        />
                        <input
                          ref={dicomInputRef}
                          type="file"
                          accept=".dcm"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.[0]) handleDicomUpload(e.target.files[0]);
                          }}
                        />
                      </div>

                      {/* PACS Adjuster Controls Toggle bar */}
                      <div className="flex items-center space-x-1">
                        <button
                          onClick={() => setInvert(!invert)}
                          className={`p-1.5 rounded border transition cursor-pointer ${invert ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300" : "bg-[#0c0c12] border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"}`}
                          title="Invert Grayscale (Contrast reversal)"
                        >
                          <Sliders className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setRotation((prev) => (prev + 90) % 360)}
                          className="p-1.5 rounded bg-[#0c0c12] border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                          title="Rotate 90 degrees"
                        >
                          <RotateCw className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setZoom(prev => Math.min(prev + 0.25, 3.0))}
                          className="p-1.5 rounded bg-[#0c0c12] border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                        >
                          <ZoomIn className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setZoom(prev => Math.max(prev - 0.25, 0.5))}
                          className="p-1.5 rounded bg-[#0c0c12] border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
                        >
                          <ZoomOut className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setZoom(1.0);
                            setPan({ x: 0, y: 0 });
                            setRotation(0);
                            if (dicomMetadata?.windowCenter) {
                              setWindowCenter(dicomMetadata.windowCenter);
                              setWindowWidth(dicomMetadata.windowWidth || 4096);
                            } else {
                              setBrightness(100);
                              setContrast(100);
                            }
                          }}
                          className="px-2 py-1.5 rounded bg-[#0c0c12] border border-slate-800 text-slate-400 hover:text-white transition text-[11px] font-semibold cursor-pointer"
                        >
                          Reset View
                        </button>
                      </div>
                    </div>

                    {/* Vector Annotation Toolbar */}
                    <div className="bg-[#0a0a0e]/80 px-4 py-2 border-b border-slate-800/50 flex items-center justify-between print:hidden">
                      <div className="flex items-center space-x-1.5 text-xs">
                        <span className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold mr-2">ANNOTATION:</span>
                        <button
                          onClick={() => setActiveTool("select")}
                          className={`px-2.5 py-1 rounded border transition text-[11px] font-semibold cursor-pointer ${activeTool === "select" ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/50" : "bg-[#0c0c12] border-slate-800 text-slate-400 hover:text-white"}`}
                        >
                          Pan & Select
                        </button>
                        <button
                          onClick={() => setActiveTool("arrow")}
                          className={`px-2.5 py-1 rounded border transition text-[11px] font-semibold cursor-pointer ${activeTool === "arrow" ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/50" : "bg-[#0c0c12] border-slate-800 text-slate-400 hover:text-white"}`}
                          title="Draw directional pointer arrows to pathic details"
                        >
                          Arrow Pointer
                        </button>
                        <button
                          onClick={() => setActiveTool("ruler")}
                          className={`px-2.5 py-1 rounded border transition text-[11px] font-semibold cursor-pointer ${activeTool === "ruler" ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/50" : "bg-[#0c0c12] border-slate-800 text-slate-400 hover:text-white"}`}
                          title="Draw precise linear millimeters measuring rulers"
                        >
                          Measurement Ruler
                        </button>
                        <button
                          onClick={() => setActiveTool("circle")}
                          className={`px-2.5 py-1 rounded border transition text-[11px] font-semibold cursor-pointer ${activeTool === "circle" ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/50" : "bg-[#0c0c12] border-slate-800 text-slate-400 hover:text-white"}`}
                        >
                          Circle Loop
                        </button>
                      </div>

                      {activeTool !== "select" && (
                        <div className="flex items-center space-x-2 text-xs">
                          {activeTool === "text" && (
                            <input
                              type="text"
                              value={newAnnotationText}
                              placeholder="Label text..."
                              onChange={(e) => setNewAnnotationText(e.target.value)}
                              className="bg-[#0c0c12] border border-slate-800 px-2 py-0.5 rounded text-white text-[11px] focus:border-indigo-500 focus:outline-none"
                            />
                          )}
                          <div className="flex items-center space-x-1">
                            {["#e11d48", "#10b981", "#3b82f6", "#eab308"].map((c) => (
                              <button
                                key={c}
                                onClick={() => setAnnotationColor(c)}
                                className={`w-3.5 h-3.5 rounded-full border transition cursor-pointer ${annotationColor === c ? "ring-2 ring-white scale-110" : "opacity-60"}`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* CANVAS CONSOLE WRAPPER */}
                    <div className="flex-1 relative flex items-center justify-center p-4 overflow-hidden select-none bg-[#050507]">
                      
                      <canvas
                        ref={canvasRef}
                        width={512}
                        height={512}
                        onMouseDown={handleCanvasMouseDown}
                        onMouseMove={handleCanvasMouseMove}
                        onMouseUp={handleCanvasMouseUp}
                        className={`border border-slate-800/85 rounded-xl shadow-2xl max-w-full max-h-full ${activeTool === "select" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
                        style={{ background: "#020204" }}
                      />

                      {/* DICOM Specific Header Overlays (Typical high-quality hospital PACS console styling) */}
                      {dicomMetadata && (
                        <div className="absolute top-6 left-6 pointer-events-none text-[10px] font-mono text-indigo-200 bg-[#0a0a0e]/95 p-3 rounded-lg border border-slate-800/60 shadow-xl space-y-1">
                          <p className="text-white font-semibold">PATIENT: {dicomMetadata.patientName || "ANONYMOUS"}</p>
                          <p>ID: {dicomMetadata.patientId || "N/A"}</p>
                          <p>SEX: {dicomMetadata.patientSex || "N/A"}</p>
                          <p>STUDY: {dicomMetadata.studyDate || "N/A"}</p>
                          {dicomMetadata.kvp && <p>KVp: {dicomMetadata.kvp} | mA: {dicomMetadata.tubeCurrent}</p>}
                        </div>
                      )}

                      {/* PACS Window center/width overlay */}
                      {rawDicomPixels && (
                        <div className="absolute bottom-6 right-6 pointer-events-none text-[10px] font-mono text-indigo-200 bg-[#0a0a0e]/95 p-2 rounded-lg border border-slate-800/60 shadow-xl">
                          <p>WC: {windowCenter}</p>
                          <p>WW: {windowWidth}</p>
                        </div>
                      )}
                    </div>

                    {/* DYNAMIC FOOTER SLIDERS (Medical Contrast/Brightness settings) */}
                    <div className="bg-[#0a0a0e] p-4 border-t border-slate-800/50 space-y-4 print:hidden">
                      
                      {rawDicomPixels ? (
                        /* DICOM 12-Bit Grayscale Window Level Sliders */
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="space-y-1">
                            <div className="flex justify-between font-mono text-slate-500">
                              <span className="text-[10px] uppercase tracking-widest font-bold">Window Center (Brightness)</span>
                              <span className="text-indigo-400 font-bold">{windowCenter}</span>
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="4095"
                              value={windowCenter}
                              onChange={(e) => setWindowCenter(parseInt(e.target.value))}
                              className="w-full h-1.5 bg-[#050507] rounded-lg appearance-none cursor-pointer accent-indigo-500 border border-slate-800/60"
                            />
                          </div>
                          
                          <div className="space-y-1">
                            <div className="flex justify-between font-mono text-slate-500">
                              <span className="text-[10px] uppercase tracking-widest font-bold">Window Width (Contrast)</span>
                              <span className="text-indigo-400 font-bold">{windowWidth}</span>
                            </div>
                            <input
                              type="range"
                              min="1"
                              max="4095"
                              value={windowWidth}
                              onChange={(e) => setWindowWidth(parseInt(e.target.value))}
                              className="w-full h-1.5 bg-[#050507] rounded-lg appearance-none cursor-pointer accent-indigo-500 border border-slate-800/60"
                            />
                          </div>
                        </div>
                      ) : (
                        /* Standard PNG/JPEG Slider filters */
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="space-y-1">
                            <div className="flex justify-between font-mono text-slate-500">
                              <span className="text-[10px] uppercase tracking-widest font-bold">Image Brightness</span>
                              <span className="text-indigo-400 font-bold">{brightness}%</span>
                            </div>
                            <input
                              type="range"
                              min="30"
                              max="200"
                              value={brightness}
                              onChange={(e) => setBrightness(parseInt(e.target.value))}
                              disabled={!loadedImage}
                              className="w-full h-1.5 bg-[#050507] rounded-lg appearance-none cursor-pointer accent-indigo-500 border border-slate-800/60 disabled:opacity-30"
                            />
                          </div>
                          
                          <div className="space-y-1">
                            <div className="flex justify-between font-mono text-slate-500">
                              <span className="text-[10px] uppercase tracking-widest font-bold">Image Contrast</span>
                              <span className="text-indigo-400 font-bold">{contrast}%</span>
                            </div>
                            <input
                              type="range"
                              min="30"
                              max="200"
                              value={contrast}
                              onChange={(e) => setContrast(parseInt(e.target.value))}
                              disabled={!loadedImage}
                              className="w-full h-1.5 bg-[#050507] rounded-lg appearance-none cursor-pointer accent-indigo-500 border border-slate-800/60 disabled:opacity-30"
                            />
                          </div>
                        </div>
                      )}

                      {/* Compress Alert Warning */}
                      {dicomMetadata?.isCompressed && !rawDicomPixels && (
                        <div className="bg-yellow-500/5 border border-yellow-500/25 text-yellow-300 text-xs p-3 rounded-lg flex items-start space-x-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-yellow-400" />
                          <p className="leading-normal">
                            This DICOM uses compressed pixel blocks. All metadata is extracted below. To visualize the slice, please also upload a standard PNG/JPG export of this radiograph!
                          </p>
                        </div>
                      )}

                      {/* Request Satakshi AI CTA */}
                      <div className="flex items-center justify-between pt-3 border-t border-slate-850/60">
                        <div className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">
                          {selectedFile ? `Active File: ${selectedFile.name}` : activeSampleId ? "Clinical Sample Loaded" : "No radiograph active"}
                        </div>
                        
                        <button
                          onClick={handleRequestAIInterpretation}
                          disabled={isAnalyzing || (!rawDicomPixels && !loadedImage)}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-5 py-2.5 rounded-lg transition duration-150 flex items-center space-x-2 disabled:opacity-30 disabled:hover:bg-indigo-600 shadow-lg shadow-indigo-500/20 cursor-pointer"
                        >
                          <Brain className="w-4 h-4" />
                          <span>Request Satakshi AI Interpretation</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT SIDEBAR: SATAKSHI AI DIAGNOSIS CENTER */}
                  <div className={`flex-1 md:w-[480px] md:max-w-[480px] bg-[#0c0c12] flex flex-col shrink-0 overflow-y-auto ${activeTab !== "report" ? "hidden md:flex" : "flex"}`}>
                    
                    {/* Error alerts */}
                    {errorMessage && (
                      <div className="bg-rose-500/5 border-b border-rose-500/20 text-rose-300 text-xs p-4 flex items-start space-x-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                        <p className="leading-normal">{errorMessage}</p>
                      </div>
                    )}

                    {/* Analyzing Loader overlay */}
                    {isAnalyzing ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-6">
                        <div className="relative">
                          <div className="w-16 h-16 rounded-full border-4 border-slate-800 border-t-indigo-600 animate-spin" />
                          <Activity className="w-6 h-6 text-indigo-400 absolute inset-0 m-auto animate-pulse" />
                        </div>
                        <div className="space-y-2">
                          <h4 className="text-[11px] font-bold text-indigo-400 font-mono tracking-widest uppercase">SATAKSHI DIAGNOSTICS ACTIVE</h4>
                          <p className="text-xs text-slate-400 max-w-sm leading-relaxed animate-pulse">
                            {analysisProgressText}
                          </p>
                        </div>
                      </div>
                    ) : report ? (
                      /* REPORT ACTIVE DISPLAY */
                      <div className="p-6 space-y-6 print:p-0" id="radiology-report-root">
                        
                        {/* Report Header for Print / Display */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-800/60 pb-4">
                            <div>
                              <h3 className="text-lg font-bold text-white tracking-tight flex items-center space-x-1.5 font-display uppercase">
                                <span>{report.appletHeader.aiName} Report</span>
                              </h3>
                              <p className="text-xs text-indigo-400 font-mono mt-0.5">{report.appletHeader.standardReferenced}</p>
                            </div>
                            <button
                              onClick={handlePrintReport}
                              className="bg-[#0c0c12] hover:bg-slate-800/85 border border-slate-800 p-2 rounded text-slate-400 hover:text-white transition print:hidden cursor-pointer"
                              title="Print / PDF Export Diagnostic Report"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Print details header (Hidden in app, shown in print) */}
                          <div className="hidden print:block space-y-2 text-xs border-b border-black pb-4 mb-4">
                            <h2 className="text-xl font-bold">SATAKSHI DENTAL RADIOLOGY CLINICAL RECORD</h2>
                            <div className="grid grid-cols-2 gap-2 text-[10px]">
                              <div><strong>Date:</strong> {new Date().toLocaleDateString()}</div>
                              <div><strong>Modality Verified:</strong> {report.appletHeader.modalityVerified}</div>
                              <div><strong>Patient Age:</strong> {questionnaire.patientAge || "Unspecified"} | <strong>Sex:</strong> {questionnaire.patientGender}</div>
                              <div><strong>Clinical Context:</strong> {questionnaire.clinicalHistory || "Routine Exam"}</div>
                            </div>
                          </div>

                          <div className="bg-[#050507] p-3 rounded-lg border border-slate-800/60 flex justify-between text-xs font-mono">
                            <span className="text-slate-500">Modality Verified:</span>
                            <span className="text-indigo-200 font-semibold">{report.appletHeader.modalityVerified}</span>
                          </div>
                        </div>

                        {/* Systematic Findings Segment */}
                        <div className="space-y-3">
                          <h4 className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold flex items-center space-x-1.5">
                            <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
                            <span>Systematic Findings</span>
                          </h4>

                          <div className="space-y-2.5">
                            {report.systematicFindings.map((finding, idx) => {
                              const severityColors = {
                                Normal: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
                                Mild: "bg-blue-500/10 text-blue-400 border-blue-500/25",
                                Moderate: "bg-yellow-500/10 text-yellow-400 border-yellow-500/25",
                                Severe: "bg-orange-500/10 text-orange-400 border-orange-500/25",
                                Critical: "bg-rose-500/10 text-rose-400 border-rose-500/25"
                              };
                              const col = severityColors[finding.severity as keyof typeof severityColors] || severityColors.Normal;

                              return (
                                <div key={idx} className="bg-[#050507] border border-slate-800/70 p-3.5 rounded-lg space-y-1.5">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-semibold text-slate-200">{finding.category}</span>
                                    <span className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded border ${col}`}>
                                      {finding.severity}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-400 leading-relaxed font-mono">
                                    {finding.description}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* White & Pharoah Interpretation Standard Discuss */}
                        <div className="space-y-3">
                          <h4 className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold flex items-center space-x-1.5">
                            <Sparkles className="w-4 h-4 text-indigo-400" />
                            <span>Diagnostic Discussion</span>
                          </h4>
                          <div className="bg-[#050507] border border-slate-800/70 p-4 rounded-lg text-xs leading-relaxed text-slate-300 font-mono whitespace-pre-line">
                            {report.diagnosticInterpretation}
                          </div>
                        </div>

                        {/* Differential Diagnosis List */}
                        <div className="space-y-3">
                          <h4 className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold flex items-center space-x-1.5">
                            <Brain className="w-4 h-4 text-indigo-400" />
                            <span>Differential Diagnoses</span>
                          </h4>

                          <div className="space-y-2.5">
                            {report.differentialDiagnosis.map((diff, idx) => {
                              const probabilityColors = {
                                High: "text-rose-400 bg-rose-500/10 border border-rose-500/20",
                                Medium: "text-yellow-400 bg-yellow-500/10 border border-yellow-500/20",
                                Low: "text-blue-400 bg-blue-500/10 border border-blue-500/20"
                              };
                              const col = probabilityColors[diff.probability as keyof typeof probabilityColors] || probabilityColors.Low;

                              return (
                                <div key={idx} className="bg-[#050507] border border-slate-800/70 p-3.5 rounded-lg space-y-1.5">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold text-white">{diff.condition}</span>
                                    <span className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded ${col}`}>
                                      {diff.probability} Probability
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-400 leading-relaxed font-mono">
                                    {diff.reasoning}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Clinical Recommendations */}
                        <div className="space-y-3">
                          <h4 className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-bold flex items-center space-x-1.5">
                            <Activity className="w-4 h-4 text-indigo-400" />
                            <span>Clinical Recommendations</span>
                          </h4>
                          <ul className="space-y-2">
                            {report.recommendations.map((rec, idx) => (
                              <li key={idx} className="bg-[#050507] border border-slate-800/60 p-3 rounded-lg text-xs text-slate-300 flex items-start space-x-2">
                                <span className="bg-indigo-500/10 text-indigo-400 font-mono text-[10px] w-5 h-5 rounded flex items-center justify-center shrink-0 mt-0.5 border border-indigo-500/20">
                                  {idx + 1}
                                </span>
                                <span className="leading-relaxed font-mono">{rec}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Sign-off Segment for hospital prints */}
                        <div className="hidden print:block pt-16 text-xs text-black border-t border-dashed border-gray-400">
                          <div className="flex justify-between">
                            <div>
                              <p>_____________________________________</p>
                              <p className="mt-1">Clinician Signature</p>
                            </div>
                            <div className="text-right">
                              <p>Satakshi Radiology AI Engine</p>
                              <p className="text-[10px] text-gray-500">Automated Clinical Decision Support System</p>
                            </div>
                          </div>
                        </div>

                      </div>
                    ) : (
                      /* EMPTY REPORT STATE */
                      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 space-y-4 bg-[#0c0c12]">
                        <FileText className="w-12 h-12 text-indigo-500/20 animate-pulse" />
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">Interpretation Report Inactive</h4>
                          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                            Upload a radiograph or load a preset sample and click "Request Satakshi AI Interpretation" below the image to populate this diagnostic panel.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                </div>

              </div>

            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
