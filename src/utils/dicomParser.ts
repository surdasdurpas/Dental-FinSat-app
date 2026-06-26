export interface DicomMetadata {
  patientName?: string;
  patientId?: string;
  patientSex?: string;
  patientBirthDate?: string;
  modality?: string;
  studyDate?: string;
  studyDescription?: string;
  institutionName?: string;
  rows?: number;
  columns?: number;
  bitsAllocated?: number;
  bitsStored?: number;
  highBit?: number;
  pixelRepresentation?: number; // 0 = Unsigned, 1 = Signed
  windowCenter?: number;
  windowWidth?: number;
  kvp?: string;
  exposureTime?: string;
  tubeCurrent?: string;
  hasPixelData: boolean;
  isCompressed: boolean;
}

export interface ParsedDicom {
  metadata: DicomMetadata;
  pixelData: Uint16Array | Uint8Array | null;
}

// Map of standard DICOM tags we care about
const TAGS = {
  "0008,0020": "studyDate",
  "0008,0060": "modality",
  "0008,0080": "institutionName",
  "0008,1030": "studyDescription",
  "0010,0010": "patientName",
  "0010,0020": "patientId",
  "0010,0030": "patientBirthDate",
  "0010,0040": "patientSex",
  "0018,0060": "kvp",
  "0018,1150": "exposureTime",
  "0018,1151": "tubeCurrent",
  "0028,0010": "rows",
  "0028,0011": "columns",
  "0028,0100": "bitsAllocated",
  "0028,0101": "bitsStored",
  "0028,0102": "highBit",
  "0028,0103": "pixelRepresentation",
  "0028,1050": "windowCenter",
  "0028,1051": "windowWidth",
};

// Helper to convert array buffer to string
function getString(bytes: Uint8Array): string {
  let result = "";
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0) break; // Null terminator
    result += String.fromCharCode(bytes[i]);
  }
  return result.trim();
}

// Decode standard text VR tags
function cleanText(val: string): string {
  return val.replace(/[\^\\]/g, " ").trim();
}

export function parseDicomFile(buffer: ArrayBuffer): ParsedDicom {
  const view = new DataView(buffer);
  const uint8 = new Uint8Array(buffer);
  
  const metadata: DicomMetadata = {
    hasPixelData: false,
    isCompressed: false,
  };
  
  let pixelData: Uint16Array | Uint8Array | null = null;

  // DICOM files have 'DICM' at byte 128
  if (buffer.byteLength < 132) {
    throw new Error("File too small to be a valid DICOM file.");
  }

  const magic = String.fromCharCode(uint8[128], uint8[128 + 1], uint8[128 + 2], uint8[128 + 3]);
  if (magic !== "DICM") {
    // Attempt parsing anyway as legacy files might lack the preamble
    console.warn("Missing 'DICM' magic preamble. Attempting to parse anyway.");
  }

  let offset = 132;
  const len = buffer.byteLength;

  while (offset < len - 8) {
    // Read tag: Group (2 bytes), Element (2 bytes)
    const groupNum = view.getUint16(offset, true);
    const elementNum = view.getUint16(offset + 2, true);
    const groupStr = groupNum.toString(16).padStart(4, "0").toUpperCase();
    const elementStr = elementNum.toString(16).padStart(4, "0").toUpperCase();
    const tagKey = `${groupStr},${elementStr}`;

    offset += 4;

    // Detect VR (Value Representation)
    // DICOM can be Explicit VR (VR is written in file) or Implicit VR (VR must be looked up)
    // We check if the next two bytes are letters (Explicit VR)
    const vrChar1 = String.fromCharCode(uint8[offset]);
    const vrChar2 = String.fromCharCode(uint8[offset + 1]);
    const isExplicit = /^[A-Z]{2}$/.test(vrChar1 + vrChar2);

    let vr = "";
    let valueLength = 0;

    if (isExplicit) {
      vr = vrChar1 + vrChar2;
      offset += 2;

      // Certain VRs have 2 bytes reserved, followed by 4-byte length
      if (["OB", "OW", "OF", "UT", "SQ", "UN"].includes(vr)) {
        offset += 2; // skip reserved 2 bytes
        if (offset + 4 > len) break;
        valueLength = view.getUint32(offset, true);
        offset += 4;
      } else {
        if (offset + 2 > len) break;
        valueLength = view.getUint16(offset, true);
        offset += 2;
      }
    } else {
      // Implicit VR - tag is followed by 4-byte length
      if (offset + 4 > len) break;
      valueLength = view.getUint32(offset, true);
      offset += 4;
    }

    if (offset + valueLength > len) {
      // Out of bounds or undefined length (e.g., 0xFFFFFFFF for sequences or compressed pixels)
      if (tagKey === "7FE0,0010") {
        metadata.hasPixelData = true;
        metadata.isCompressed = true;
      }
      break;
    }

    const valueBytes = uint8.subarray(offset, offset + valueLength);

    // If tag is the Pixel Data
    if (tagKey === "7FE0,0010") {
      metadata.hasPixelData = true;
      
      // If Pixel Data is encapsulated (e.g. compressed jpeg streams), valueLength might be 0xFFFFFFFF
      if (valueLength === 0xFFFFFFFF) {
        metadata.isCompressed = true;
      } else {
        // Uncompressed pixel data
        const bits = metadata.bitsAllocated || 16;
        if (bits === 16) {
          // Parse as Uint16Array
          const pixelCount = Math.floor(valueLength / 2);
          const pixels = new Uint16Array(pixelCount);
          for (let i = 0; i < pixelCount; i++) {
            pixels[i] = view.getUint16(offset + i * 2, true);
          }
          pixelData = pixels;
        } else {
          // 8-bit pixel data
          pixelData = new Uint8Array(buffer, offset, valueLength);
        }
      }
      // Usually Pixel Data is the last major tag, we can break or continue
      offset += valueLength;
      continue;
    }

    // Process metadata tag
    if (TAGS[tagKey as keyof typeof TAGS]) {
      const fieldName = TAGS[tagKey as keyof typeof TAGS];
      
      if (["rows", "columns", "bitsAllocated", "bitsStored", "highBit", "pixelRepresentation"].includes(fieldName)) {
        // Numeric values
        let val = 0;
        if (valueLength === 2) {
          val = view.getUint16(offset, true);
        } else if (valueLength === 4) {
          val = view.getUint32(offset, true);
        }
        (metadata as any)[fieldName] = val;
      } else if (["windowCenter", "windowWidth", "kvp", "exposureTime", "tubeCurrent"].includes(fieldName)) {
        // String decimal values
        const strVal = getString(valueBytes);
        const floatVal = parseFloat(strVal);
        if (!isNaN(floatVal)) {
          (metadata as any)[fieldName] = floatVal;
        } else {
          (metadata as any)[fieldName] = strVal;
        }
      } else {
        // String values (PN, LO, SH, DA, etc)
        const strVal = getString(valueBytes);
        (metadata as any)[fieldName] = cleanText(strVal);
      }
    }

    offset += valueLength;
  }

  // Adjust default Window Center and Window Width if missing
  if (pixelData && (!metadata.windowCenter || !metadata.windowWidth)) {
    // Find min and max
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < pixelData.length; i++) {
      const p = pixelData[i];
      if (p < min) min = p;
      if (p > max) max = p;
    }
    if (min === Infinity) {
      min = 0;
      max = 255;
    }
    metadata.windowCenter = Math.floor((min + max) / 2);
    metadata.windowWidth = Math.max(1, max - min);
  }

  return {
    metadata,
    pixelData,
  };
}
