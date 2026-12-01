"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  calculateTreatmentQuantity,
  formatCalculatedQuantity,
  getCalculableRates,
  getAreaSquareFeet,
  getRatesForMode,
  validateQuantityInput,
} from "../lib/treatment-calculator.mjs";
import {
  getDisplayableDiseaseGuidance,
  getGuidanceUnavailableMessage,
} from "../lib/disease-guidance.mjs";
import { getCropDiseaseLabel, getModelScoreBand, hasDisplayablePrediction as canDisplayPrediction, isAcceptedDiseasePrediction } from "../lib/prediction-display.mjs";
import { Button, ConfirmationDialog, Modal, Navbar } from "../components/ui";
import { getAnonymousUserId } from "../lib/anonymous-session.mjs";
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  Calculator,
  Camera,
  ChartNoAxesColumnIncreasing,
  Check,
  CircleAlert,
  Dna,
  ImagePlus,
  Info,
  Eye,
  Leaf,
  LoaderCircle,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Stethoscope,
  Sun,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Trash2,
  X,
} from "lucide-react";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const currentTimestamp = () => Date.now();
const THEME_EVENT = "plant-guard-theme-change";

function PrivateHistoryImage({
  imagePath,
  anonymousUserId,
  alt,
  width,
  height,
  className,
}: {
  imagePath: string;
  anonymousUserId: string | null;
  alt: string;
  width: number;
  height: number;
  className?: string;
}) {
  const [loadedImage, setLoadedImage] = useState<{ key: string; url: string } | null>(null);
  const [visible, setVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imageKey = `${anonymousUserId ?? ""}:${imagePath}`;

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "160px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !anonymousUserId || !imagePath) return;
    let active = true;
    let createdUrl: string | null = null;
    const normalizedPath = imagePath.startsWith("/") ? imagePath : `/${imagePath}`;
    fetch(`${API_BASE_URL}${normalizedPath}`, {
      headers: { "X-Anonymous-User-ID": anonymousUserId },
      credentials: "omit",
      cache: "no-store",
    })
      .then((response) => {
        if (!response.ok) throw new Error("History image unavailable");
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setLoadedImage({ key: imageKey, url: createdUrl });
      })
      .catch(() => {
        if (active) setLoadedImage((current) => current?.key === imageKey ? null : current);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [anonymousUserId, imageKey, imagePath, visible]);

  const objectUrl = loadedImage?.key === imageKey ? loadedImage.url : null;

  return objectUrl ? (
    <Image src={objectUrl} alt={alt} width={width} height={height} unoptimized className={className} />
  ) : (
    <div ref={containerRef} className={className} role="img" aria-label={alt} />
  );
}

function subscribeToTheme(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getSavedTheme(): "light" | "dark" {
  try {
    return localStorage.getItem("plant-guard-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getServerTheme(): "light" | "dark" { return "light"; }

function saveTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("plant-guard-theme", theme); } catch { /* session-only fallback */ }
  window.dispatchEvent(new Event(THEME_EVENT));
}

interface SourceDetails {
  title: string;
  publisher: string;
  url: string;
  publication_date: string | null;
  accessed_at: string;
  supports: string;
  verification_status: "verified";
}

interface ChatMessage {
  sender: "bot" | "user";
  text: string;
  createdAt?: number;
  sources?: SourceDetails[];
}

function isTrustedChatSource(value: unknown): value is SourceDetails {
  if (!value || typeof value !== "object") return false;
  const source = value as Partial<SourceDetails>;
  if (
    typeof source.title !== "string" || !source.title.trim() ||
    typeof source.publisher !== "string" || !source.publisher.trim() ||
    typeof source.accessed_at !== "string" || !source.accessed_at.trim() ||
    typeof source.supports !== "string" || !source.supports.trim() ||
    source.verification_status !== "verified" ||
    !(source.publication_date === null || typeof source.publication_date === "string")
  ) return false;

  try {
    const parsed = new URL(source.url || "");
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    const trustedHost = host === "fao.org" || host.endsWith(".fao.org") ||
      host.endsWith(".gov") || host.endsWith(".gov.in") ||
      host.endsWith(".edu") || host.endsWith(".ac.in");
    return parsed.protocol === "https:" && !parsed.username && !parsed.password && trustedHost;
  } catch {
    return false;
  }
}

interface PredictionResult {
  message?: string;
  filename?: string;
  prediction: string;
  confidence: number;
  prediction_available?: boolean;
  model_score_band?: "HIGHER_MODEL_SCORE" | "MODERATE_MODEL_SCORE" | "LOW_MODEL_SCORE" | "VERY_LOW_MODEL_SCORE";
  top_predictions?: {
    class_id?: string;
    canonical_key?: string;
    class: string;
    crop?: string;
    condition?: string;
    display_name?: string;
    confidence: number;
    score?: number;
    global_model_score?: number;
  }[];
  status?: string;
  uncertainty_warning?: string | null;
  is_healthy?: boolean;
  is_single_class_crop?: boolean;
  single_class_disclaimer?: string | null;
  confidence_tier?: "HIGH_CONFIDENCE" | "MODERATE_AMBIGUOUS" | "LOW_CONFIDENCE_OOD";
  confidence_margin?: number;
  diagnosis_accepted?: boolean;
  diagnosis_suppressed?: boolean;
  ood_flag?: boolean;
  diagnosis_action?: string;
  is_uncertain?: boolean;
  uncertain?: boolean;
  history_saved?: boolean;
  history_warning?: string | null;
  knowledge_status?: "available" | "unavailable" | "no_verified_record";
  selected_crop?: string | null;
  crop_masked?: boolean;
  score_type?: string;
  candidate_score?: number;
  candidate_score_type?: string;
  confidence_analysis?: {
    selected_crop_model_score?: number | null;
    selected_crop_model_mass?: number | null;
    candidate_score?: number | null;
  };
  disease: {
    id: number | null;
    name: string;
    crop_name: string;
    description: string | null;
    verified?: boolean;
    source_url?: string | null;
    source?: SourceDetails | null;
    disease_id?: number;
  };
  symptoms: {
    id: number;
    name: string;
    description: string;
    verified?: boolean;
    source_url?: string | null;
    source?: SourceDetails | null;
    disease_id?: number;
  }[];
  causes: {
    id: number;
    name: string;
    description: string;
    verified?: boolean;
    source_url?: string | null;
    source?: SourceDetails | null;
    disease_id?: number;
  }[];
  treatments: {
    id: number;
    name: string;
    type: string;
    description: string;
    instructions: string;
    precautions: string;
    verified?: boolean;
    source_url?: string | null;
    source?: SourceDetails | null;
    disease_id?: number;
    application_rates: {
      id: number;
      application_method: string | null;
      measurement_unit: string;
      rate: number | null;
      basis: string;
      notes: string;
      verified: boolean;
      product_formulation: string;
      source_url: string;
      source?: SourceDetails | null;
      disease_id: number;
      measurement_unit_key?: string;
      basis_key?: string;
      displayBasis?: string;
    }[];
  }[];
  prevention: {
    id: number;
    title: string;
    description: string;
    verified?: boolean;
    source_url?: string | null;
    source?: SourceDetails | null;
    disease_id?: number;
  }[];
}

interface HistoryItem {
  id: number;
  confidence: number | null;
  created_at: string | null;
  crop_name: string;
  disease_name: string;
  disease_id: number | null;
  model_version: string | null;
  image_url?: string | null;
  confidence_tier?: "HIGH_CONFIDENCE" | "MODERATE_AMBIGUOUS" | "LOW_CONFIDENCE_OOD" | null;
  diagnosis_accepted?: boolean | null;
  is_healthy?: boolean | null;
}

interface VoiceRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
  resultIndex: number;
}

interface VoiceRecognitionErrorEvent { error: string }

interface VoiceRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: VoiceRecognitionEvent) => void) | null;
  onerror: ((event: VoiceRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface VoiceWindow extends Window {
  SpeechRecognition?: new () => VoiceRecognitionLike;
  webkitSpeechRecognition?: new () => VoiceRecognitionLike;
}

interface DatabaseDiseaseInfo {
  about: string | null;
  symptoms: PredictionResult["symptoms"];
  causes: PredictionResult["causes"];
  treatment: PredictionResult["treatments"];
  prevention: PredictionResult["prevention"];
}

interface CropOption {
  id: number;
  name: string;
  scientific_name?: string | null;
}

interface PredictionCropOption {
  name: string;
  class_count: number;
}

interface DiseaseOption {
  id: number;
  name: string;
  crop_name: string;
}

interface DirectoryDiseaseDetails extends DiseaseOption {
  description: string | null;
  source_url: string | null;
  source?: SourceDetails | null;
  verified: boolean;
  disease_id: number;
  symptoms: PredictionResult["symptoms"];
  causes: PredictionResult["causes"];
  treatments: PredictionResult["treatments"];
  prevention: PredictionResult["prevention"];
}

interface CalculatorDiseaseDetails extends DiseaseOption {
  treatments: PredictionResult["treatments"];
}

interface NotificationItem {
  id: number;
  prediction_id: number | null;
  title: string;
  message: string;
  notification_type: string | null;
  scheduled_at: string | null;
  is_read: boolean;
  created_at: string | null;
}

type Language = "en" | "ta";

const translations: Record<Language, Record<string, string>> = {
  en: {
    navHome: "Home",
    navDetect: "Detect",
    navHow: "How It Works",
    navLibrary: "Crops & Diseases",
    navAbout: "About",
    navHistory: "History",
    historyTitle: "Prediction History",
    historySubtitle: "Prediction images are saved and can be viewed in prediction history.",
    historySearch: "Search crop or disease",
    historyCropFilter: "All crops",
    historyDateFilter: "Any date",
    historyLast7Days: "Last 7 days",
    historyLast30Days: "Last 30 days",
    historySort: "Sort order",
    historyNewest: "Newest first",
    historyOldest: "Oldest first",
    historyNoMatches: "No predictions match these filters.",
    historyView: "View record",
    historyDelete: "Delete record",
    historyDeleteTitle: "Delete this prediction?",
    historyDeleteConfirm: "Delete",
    historyDeleteCancel: "Keep record",
    historyDeleteDescription: "This removes the selected prediction and its saved image from your anonymous history.",
    historyDeleteError: "Could not delete this prediction. Please retry.",
    historyRecordDetails: "Prediction record",
    anonymousHistoryNote: "Your records are linked to this browser's anonymous ID. Clearing browser storage or using another device may make them inaccessible.",
    historyLoading: "Loading prediction history...",
    historyEmpty: "No saved predictions yet.",
    historyError: "Unable to load prediction history.",
    sessionUnavailable: "Anonymous session storage is unavailable. Detection still works, but personal history cannot be saved.",
    retry: "Retry",
    notifications: "Notifications",
    themeLight: "Switch to light theme",
    themeDark: "Switch to dark theme",
    notificationsSubtitle: "Plant health updates",
    notificationsLoading: "Loading notifications...",
    notificationsClose: "Close",
    notificationsMarkRead: "Mark read",
    notificationsMarkAllRead: "Mark all read",
    notificationsClearAll: "Clear all",
    notificationsClearConfirm: "Clear all notifications for this browser session?",
    notificationsActionError: "Could not update notifications. Please retry.",
    notificationsEmpty: "No completed prediction notifications yet.",
    noNotifications: "No notifications right now.",
    directoryTitle: "Crop and disease directory",
    directorySubtitle: "Browse crop and disease labels returned by the Plant Guard database. These labels do not imply reliable diagnosis or verified treatment guidance.",
    directorySearch: "Search crops or disease labels",
    directoryAllCrops: "All crops",
    directoryLoading: "Loading crop and disease entries…",
    directoryUnavailable: "Crop and disease entries are unavailable right now.",
    directoryEmpty: "No entries match this search.",
    directoryVerifiedNote: "Disease guidance appears only when a record has a reviewed source. Missing details are marked clearly; pesticide quantities are never guessed.",
    directoryViewDetails: "View disease details",
    directoryDetailsLoading: "Loading source-checked details…",
    directoryDetailsUnavailable: "Source-checked details are not available for this entry yet.",
    assistantOnline: "Assistant online",
    analyzeAnotherPlant: "Analyze Another Plant",
    welcomeBot: "Hello. Ask me about plant diseases, symptoms, prevention, or how to use the disease detector.",
    heroBadge: "AI-powered plant health detection",
    heroCTA: "Scan a Leaf",
    heroSecondary: "How It Works →",
    heroBenefitScreen: "AI-assisted leaf screening",
    heroBenefitGuidance: "Crop guidance with trusted sources",
    heroBenefitHistory: "Keep a record of your scans",
    heroMain: "A healthier harvest starts with a closer look.",
    heroSubtitle: "Spot possible signs on a leaf, understand what the scan sees, and explore practical crop guidance backed by trusted sources.",
    faqTitle: "Frequently asked questions",
    faqHistoryQuestion: "Will I need to create an account?",
    faqHistoryAnswer: "No. Plant Guard AI creates an anonymous browser ID for your history. Clearing browser storage or changing devices may make saved records inaccessible.",
    faqScoreQuestion: "Is the model score a probability or a confirmed diagnosis?",
    faqScoreAnswer: "No. It is an uncalibrated model score. Predictions are candidates and can be wrong, especially on field photos.",
    faqGuidanceQuestion: "Why might treatment information be unavailable?",
    faqGuidanceAnswer: "Treatment and prevention guidance is shown only when the knowledge base has a verified source. Do not use an unverified entry as a treatment instruction.",
    faqPhotoQuestion: "What kind of image should I use?",
    faqPhotoAnswer: "Use a clear, well-lit photo with a single leaf in focus. The supported model classes do not cover every plant or disease.",
    uploadLabel: "Upload leaf image",
    predictionCropLabel: "Crop (optional)",
    predictionCropAuto: "Let the model choose",
    predictionCropHelp: "Selecting a crop restricts candidates to that crop. Choose it only if you know the plant; a wrong choice can hide the correct class.",
    cropConditionalScoreNote: "Scores are normalized only across the selected crop's classes. They are uncalibrated and cannot be compared across crops.",
    selectedCropScoreNote: "Main score uses the original model score for this crop's top class. The list below shows rankings normalized within the selected crop; neither score is a calibrated probability.",
    chooseImage: "Choose Image",
    takePhoto: "Use camera",
    cameraTitle: "Take a leaf photo",
    cameraLoading: "Opening camera…",
    cameraCapture: "Capture photo",
    cameraRetake: "Retake",
    cameraConfirm: "Use this photo",
    cameraClose: "Close camera",
    cameraUnsupported: "Camera access is not available in this browser. Choose an image from your gallery instead.",
    cameraPermission: "Camera permission was denied. Allow camera access in your browser settings, or choose an image from your gallery.",
    cameraFailed: "The camera could not start. Check that it is not being used by another app, or choose an image from your gallery.",
    voiceLanguageUnavailable: "A compatible voice for this language is not available on this device. The written reply is still available.",
    footerProduct: "Plant care",
    analyzePlant: "Analyze Plant",
    chooseAnother: "Choose Another",
    readyToAnalyze: "Ready to analyze",
    plantHealthScanner: "Plant Health Scanner",
    aiAnalysis: "AI Analysis",
    aiModel: "AI Model",
    confidence: "Model Score",
    guidance: "Guidance",
    detectedCondition: "Detected Condition",
    healthyResult: "No disease detected — the leaf may be healthy.",
    healthyResultNote: "This model cannot confirm that a leaf is healthy. If you can still see symptoms, try another clear photo or ask a qualified agricultural expert.",
    uncertainResult: "No reliable prediction available",
    predictionCandidate: "Possible model prediction",
    lowPredictionWarning: "Possible prediction — please verify before taking action.",
    higherModelScore: "Higher model score",
    moderateModelScore: "Moderate model score",
    lowModelScore: "Low model score",
    veryLowModelScore: "Very low model score",
    unableIdentify: "Unable to identify this image",
    uncertainResultNote: "The model does not include both healthy and diseased classes for this crop, so it cannot distinguish them reliably. Try a clear single-leaf photo or consult a qualified agricultural expert.",
    modelConfidence: "Raw Model Score (Not Calibrated)",
    scoreDisclaimer: "Raw model scores are not calibrated probabilities and do not confirm a diagnosis.",
    fieldAccuracyNotice: "A recent field-validation split scored 17.9% top-1 on 268 images across 17 classes. Field performance is weak; this limited check is not a performance guarantee.",
    verifiedOnly: "Verified information only",
    modelClassesSummary: "38 supported model classes",
    fieldLimitSummary: "Field results need expert review",
    heroIllustration: "Illustration of a healthy plant leaf",
    guidanceAvailabilityNote: "Agricultural guidance is shown only when the knowledge base includes a verified source.",
    invalidImageContent: "This image cannot be analyzed. Choose a clear, non-blank plant photo at least 64 by 64 pixels.",
    whatDoesThisMean: "What does this result mean?",
    aboutCondition: "About This Condition",
    commonSymptoms: "Common Symptoms",
    possibleCauses: "Possible Causes",
    treatment: "Treatment",
    applicationRates: "Application Rates",
    preventionTips: "Prevention Tips",
    treatmentCalculator: "Treatment Calculator",
    affectedArea: "Quantity",
    quantityMode: "Quantity mode",
    acres: "Acres",
    cents: "Cents",
    hectares: "Hectares",
    numberOfPlants: "Number of Plants",
    quantityHelp: "1 acre = 100 cents = 43,560 sq ft; 1 hectare ≈ 2.471 acres = 10,000 sq m. Area rates are converted to the source unit. Plant counts use only per-plant rates.",
    convertedArea: "Converted area",
    quantityPlaceholder: "Enter a positive quantity",
    quantityEmpty: "Enter a quantity.",
    quantityPositive: "Quantity must be greater than zero.",
    selectedContext: "Prediction context",
    selectCrop: "Crop",
    selectDisease: "Disease or treatment context",
    chooseDisease: "Select a disease",
    loadingDisease: "Loading disease information...",
    diseaseLoadFailed: "Disease details could not be loaded. Select another disease or keep the prediction context.",
    noDiseasesForCrop: "No database disease entries are available for this crop.",
    cropLabel: "Crop",
    diseaseLabel: "Disease",
    enteredQuantity: "Entered quantity",
    convertedQuantity: "Converted amount for this rate",
    squareFeet: "Area in square feet",
    candidateCalculation: "This estimate uses the current AI crop and disease prediction. Verify the disease and follow the current product label before applying treatment.",
    manualCalculation: "This estimate uses the selected knowledge-base disease entry. Confirm that it matches the crop before applying treatment.",
    wholePlantCount: "Enter a whole number of plants.",
    modeRateUnavailable: "No verified application rate is available for this quantity mode. Do not convert between area and plant count without a verified rule.",
    areaInvalid: "Enter a valid number using digits and a decimal point only.",
    areaPositive: "Affected area must be greater than zero.",
    rateUnavailable: "Application rate not available for this crop and treatment. Consult the product label or a qualified agricultural expert.",
    sourceReference: "Verified source",
    selectedProduct: "Selected Product",
    applicationMethod: "Application Method",
    rate: "Rate",
    requiredQuantity: "Required Quantity",
    buildProcess: "Simple Process",
    howWorks: "How Plant Guard AI works",
    upload: "Upload",
    getGuidance: "Get Guidance",
    keyFeatures: "Key Features",
    aiDetection: "AI Detection",
    confidenceScore: "Raw Model Score",
    plantGuidance: "Plant Guidance",
    aiAssistant: "AI Assistant",
    aboutProject: "About The Project",
    startAnalysis: "Start Analysis",
    importantDisclaimer: "Important Disclaimer",
    chatPlaceholder: "Ask about plant health...",
    chatThinking: "Thinking...",
    chatClear: "Clear conversation",
    chatClearConfirm: "Clear this conversation from this browser?",
    voiceListen: "Ask by voice",
    voiceStop: "Stop voice input/output",
    voiceMute: "Mute spoken replies",
    voiceUnmute: "Enable spoken replies",
    voiceUnsupported: "Voice input is not supported in this browser. You can still type your question.",
    voicePermissionError: "Microphone access was denied. You can still type your question.",
    voiceError: "Voice input is unavailable right now. You can still type your question.",
    chatSuggestionSymptoms: "What symptoms should I look for?",
    chatSuggestionPrevention: "How can I prevent disease spread?",
    chatSuggestionUse: "How do I use the leaf detector?",
    chatFailed: "I could not reach the Plant Guard AI assistant. Please try again.",
    chatRetry: "Retry last question",
    voicePrivacyDisclosure: "Voice input uses your browser's speech-recognition service. Depending on browser settings, audio may be processed by that provider; Plant Guard AI does not receive raw microphone audio.",
    chatLanguage: "Voice language",
    voiceListening: "Listening… speak your question",
    voiceSpeaking: "Speaking response",
    voiceNoSpeech: "Voice replies are unavailable in this browser; your answer is shown as text.",
    voiceSpeechError: "The browser could not speak this reply. The answer remains available as text.",
    chatbotTitle: "Plant Guard AI",
    plantHealthAssistant: "AI Plant Health Assistant",
    chatInline: "Assistant online",
    diseaseDetection: "Disease Detection",
    analyzePlantTitle: "Analyze your plant",
    analyzePlantSubtitle: "Upload a clear image of a plant leaf and let the AI model analyze it.",
    selectFilePrompt: "Choose a clear photo showing the plant leaf. Better images can help the model produce a more useful prediction.",
    supportedFormats: "Supported image formats: JPG, JPEG, PNG, WEBP",
    invalidImageType: "Choose a JPG, JPEG, PNG, or WEBP image.",
    imageFileTooLarge: "Image files must be 10 MB or smaller.",
    dropImage: "Drop an image here, or choose a file below.",
    unreadableImage: "This file could not be read as an image. Choose another image.",
    imageTooSmall: "The image is too small. Choose an image at least 64 pixels wide and high.",
    imageTooLarge: "The image is too large. Choose an image with no more than 40 million pixels.",
    selectedImage: "Selected image",
    plantImagePreview: "Your plant image",
    ready: "Ready",
    modelLabel: "AI Result",
    plantAnalysisComplete: "Plant analysis complete",
    predictionSummary: "Here is the prediction generated by Plant Guard AI.",
    aboutProjectText: "About The Project",
    quickNavigation: "Quick Navigation",
    projectLabel: "Project",
    languageLabel: "Language",
    english: "English",
    tamil: "தமிழ்",
    deepLearning: "Deep Learning",
    imageAnalysis: "Image Analysis",
    plantCare: "Plant Care",
    detectionSystem: "Detection system",
    poweredDetection: "Powered Detection",
    modelClasses: "Model Classes",
    digitalAssistance: "Digital Assistance",
    simpleProcess: "Simple Process",
    howItWorksIntro: "A simple review flow: upload a leaf, inspect candidate classes, then consult source-backed information where available.",
    step01: "STEP 01",
    step02: "STEP 02",
    step03: "STEP 03",
    howUploadDescription: "Upload a clear image of a plant leaf using the Plant Guard AI disease detector.",
    howProcessingDescription: "The image is processed by the FastAPI backend and analyzed using a trained deep learning model.",
    howGuidanceDescription: "Review the candidate result and any agricultural information that passes source verification.",
    featureRecognition: "Deep learning based plant disease prediction.",
    featureConfidence: "Review the raw model score. It is not a calibrated probability.",
    featureGuidance: "Verified agricultural information is shown only when supported by a trusted source.",
    featureAssistant: "Ask basic questions about plant health using the assistant.",
    healthierPlants: "Technology for healthier plants",
    projectIntro: "Plant Guard AI is a student mini-project that demonstrates how artificial intelligence and deep learning can assist with plant disease identification.",
    projectSystem: "The system combines a modern Next.js frontend with a FastAPI backend and a trained EfficientNet-based image classification model.",
    tryDiseaseDetection: "Try Disease Detection",
    platformDescription: "An AI-assisted plant health platform designed to make disease identification easier and more accessible.",
    featureDiseaseDetection: "AI-Powered Disease Detection",
    featureDiseaseDetectionText: "Identifies possible plant diseases from uploaded leaf images.",
    featureConfidenceResults: "Raw Model Score",
    featureConfidenceResultsText: "Shows the model score and labels it as uncalibrated.",
    featureInfoSymptoms: "Disease Information and Symptoms",
    featureInfoSymptomsText: "Shows database entries only when their source meets the verification rules.",
    featureTreatmentPrevention: "Treatment and Prevention Guidance",
    featureTreatmentPreventionText: "Displays agricultural guidance only when its source meets the verification rules.",
    featureTreatmentCalculator: "Treatment Calculator",
    featureTreatmentCalculatorText: "Calculates an estimate only when a matching verified application rate exists.",
    readyCheckPlant: "Ready to check your plant?",
    ctaDescription: "Upload a plant leaf image and explore what Plant Guard AI can detect.",
    footerSummary: "AI-assisted plant disease screening and plant-care information.",
    quickNav: "Quick Navigation",
    homeLink: "Home",
    diseaseDetectionLink: "Disease Detection",
    howItWorksLink: "How It Works",
    aboutLink: "About",
    projectLink: "Project",
    miniProject: "Mini Project",
    footerCopyright: "© Plant Guard AI",
    footerAdvisory: "AI predictions are advisory, may be incorrect, and are not confirmed diagnoses.",
    footerTreatmentSafety: "Follow verified product-label directions and consult a qualified agricultural expert before treatment decisions.",
    techFooterText: "AI Plant Health Assistant",
    statusLabel: "Detection system",
  },
  ta: {
    navHome: "முகப்பு",
    navDetect: "கண்டறிதல்",
    navHow: "இது எப்படி வேலை செய்கிறது",
    navLibrary: "பயிர்கள் மற்றும் நோய்கள்",
    navAbout: "பற்றி",
    navHistory: "வரலாறு",
    historyTitle: "கணிப்பு வரலாறு",
    historySubtitle: "கணிப்பு படங்கள் சேமிக்கப்படுகின்றன; அவற்றை கணிப்பு வரலாற்றில் பார்க்கலாம்.",
    historySearch: "பயிர் அல்லது நோயைத் தேடுங்கள்",
    historyCropFilter: "அனைத்து பயிர்களும்",
    historyDateFilter: "எந்த தேதியும்",
    historyLast7Days: "கடந்த 7 நாட்கள்",
    historyLast30Days: "கடந்த 30 நாட்கள்",
    historySort: "வரிசை",
    historyNewest: "புதியவை முதலில்",
    historyOldest: "பழையவை முதலில்",
    historyNoMatches: "இந்த வடிகட்டிகளுக்கு பொருந்தும் கணிப்புகள் இல்லை.",
    historyView: "பதிவைப் பார்க்க",
    historyDelete: "பதிவை நீக்கு",
    historyDeleteTitle: "இந்தக் கணிப்பை நீக்கவா?",
    historyDeleteConfirm: "நீக்கு",
    historyDeleteCancel: "வைத்திருக்கவும்",
    historyDeleteDescription: "இந்தக் கணிப்பும் சேமிக்கப்பட்ட படமும் உங்கள் அநாமதேய வரலாற்றிலிருந்து நீக்கப்படும்.",
    historyDeleteError: "இந்தக் கணிப்பை நீக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    historyRecordDetails: "கணிப்பு பதிவு",
    anonymousHistoryNote: "உங்கள் பதிவுகள் இந்த உலாவியின் அநாமதேய அடையாளத்துடன் இணைக்கப்பட்டுள்ளன. உலாவிச் சேமிப்பை அழித்தால் அல்லது வேறு சாதனத்தைப் பயன்படுத்தினால் அவற்றை அணுக முடியாமல் போகலாம்.",
    historyLoading: "கணிப்பு வரலாறு ஏற்றப்படுகிறது...",
    historyEmpty: "சேமிக்கப்பட்ட கணிப்புகள் எதுவும் இல்லை.",
    historyError: "கணிப்பு வரலாற்றை ஏற்ற முடியவில்லை.",
    sessionUnavailable: "அநாமதேய அமர்வு சேமிப்பு கிடைக்கவில்லை. கண்டறிதல் இயங்கும்; தனிப்பட்ட வரலாறு சேமிக்கப்படாது.",
    retry: "மீண்டும் முயற்சி",
    notifications: "அறிவிப்புகள்",
    themeLight: "ஒளி தோற்றத்திற்கு மாறு",
    themeDark: "இருள் தோற்றத்திற்கு மாறு",
    notificationsSubtitle: "தாவர ஆரோக்கிய புதுப்பிப்புகள்",
    notificationsLoading: "அறிவிப்புகள் ஏற்றப்படுகின்றன...",
    notificationsClose: "மூடு",
    notificationsMarkRead: "படித்ததாகக் குறி",
    notificationsMarkAllRead: "அனைத்தையும் படித்ததாகக் குறி",
    notificationsClearAll: "அனைத்தையும் நீக்கு",
    notificationsClearConfirm: "இந்த உலாவி அமர்வுக்கான அனைத்து அறிவிப்புகளையும் நீக்கவா?",
    notificationsActionError: "அறிவிப்புகளை மாற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    notificationsEmpty: "முடிந்த கணிப்புகளுக்கான அறிவிப்புகள் இன்னும் இல்லை.",
    noNotifications: "தற்சமயம் அறிவிப்புகள் இல்லை.",
    directoryTitle: "பயிர் மற்றும் நோய் பட்டியல்",
    directorySubtitle: "Plant Guard தரவுத்தளத்தில் உள்ள பயிர் மற்றும் நோய் வகைகளைப் பாருங்கள். இந்தப் பட்டியல் துல்லியமான நோய் கண்டறிதலையோ சரிபார்க்கப்பட்ட சிகிச்சையையோ உறுதி செய்யாது.",
    directorySearch: "பயிர் அல்லது நோய் வகையைத் தேடுங்கள்",
    directoryAllCrops: "அனைத்து பயிர்களும்",
    directoryLoading: "பயிர் மற்றும் நோய் தகவல்கள் ஏற்றப்படுகின்றன...",
    directoryUnavailable: "பயிர் மற்றும் நோய் தகவல்கள் இப்போது கிடைக்கவில்லை.",
    directoryEmpty: "இந்தத் தேடலுக்கு பொருத்தமான தகவல் இல்லை.",
    directoryVerifiedNote: "ஆதாரம் சரிபார்க்கப்பட்ட நோய் வழிகாட்டல் மட்டுமே காட்டப்படும். இல்லாத விவரங்கள் தெளிவாகக் குறிக்கப்படும்; மருந்தளவு யூகிக்கப்படாது.",
    directoryViewDetails: "நோய் விவரங்களைப் பார்க்கவும்",
    directoryDetailsLoading: "ஆதாரச் சரிபார்க்கப்பட்ட விவரங்கள் ஏற்றப்படுகின்றன…",
    directoryDetailsUnavailable: "இந்தப் பதிவுக்கு ஆதாரச் சரிபார்க்கப்பட்ட விவரங்கள் இன்னும் கிடைக்கவில்லை.",
    assistantOnline: "செயல்பாட்டில் உள்ளது",
    analyzeAnotherPlant: "மற்றொரு தாவரத்தை பகுப்பாய்வு செய்யுங்கள்",
    welcomeBot: "வணக்கம். தாவர நோய்கள், அறிகுறிகள், தடுப்பு அல்லது நோய் கண்டறிதல் பற்றி கேளுங்கள்.",
    heroBadge: "AI-ஆல் இயக்கப்படும் தாவர ஆரோக்கிய கண்டறிதல்",
    heroCTA: "இலையைப் படமெடு",
    heroSecondary: "இது எப்படி வேலை செய்கிறது →",
    heroBenefitScreen: "AI உதவியுடன் இலைப் பரிசோதனை",
    heroBenefitGuidance: "நம்பகமான ஆதாரங்களுடன் பயிர் வழிகாட்டல்",
    heroBenefitHistory: "உங்கள் பரிசோதனைகளைச் சேமியுங்கள்",
    heroMain: "ஆரோக்கியமான அறுவடைக்கு ஒரு நெருக்கமான பார்வை.",
    heroSubtitle: "இலையில் தென்படும் அறிகுறிகளைப் புரிந்துகொண்டு, பரிசோதனை முடிவுகளை அறிந்து, நம்பகமான ஆதாரங்களுடன் பயிர் வழிகாட்டலைப் பாருங்கள்.",
    faqTitle: "அடிக்கடி கேட்கப்படும் கேள்விகள்",
    faqHistoryQuestion: "கணக்கு உருவாக்க வேண்டுமா?",
    faqHistoryAnswer: "வேண்டாம். வரலாற்றிற்காக Plant Guard AI உலாவியில் அநாமதேய அடையாளத்தை உருவாக்குகிறது. உலாவித் தரவை அழித்தால் அல்லது சாதனத்தை மாற்றினால் சேமித்த பதிவுகளை அணுக முடியாமல் போகலாம்.",
    faqScoreQuestion: "மாதிரி மதிப்பெண் உறுதியான நோயறிதலா?",
    faqScoreAnswer: "இல்லை. இது அளவுத்திருத்தம் செய்யப்படாத மாதிரி மதிப்பெண். குறிப்பாக வயல் புகைப்படங்களில் கணிப்பு தவறாக இருக்கலாம்.",
    faqGuidanceQuestion: "சிகிச்சைத் தகவல் ஏன் கிடைக்காமல் இருக்கலாம்?",
    faqGuidanceAnswer: "சரிபார்க்கப்பட்ட ஆதாரம் உள்ளபோது மட்டுமே சிகிச்சை மற்றும் தடுப்பு வழிகாட்டுதல் காட்டப்படும். சரிபார்க்கப்படாத பதிவை சிகிச்சை வழிமுறையாகப் பயன்படுத்த வேண்டாம்.",
    faqPhotoQuestion: "எந்த வகையான படத்தைப் பயன்படுத்த வேண்டும்?",
    faqPhotoAnswer: "ஒரு இலை தெளிவாகத் தெரியும், நல்ல வெளிச்சமுள்ள படத்தைப் பயன்படுத்தவும். ஆதரிக்கப்படும் மாதிரி வகைகள் எல்லா தாவரங்களையும் நோய்களையும் உள்ளடக்காது.",
    uploadLabel: "இலைப் படத்தை பதிவேற்றுக",
    predictionCropLabel: "பயிர் (விருப்பத்தேர்வு)",
    predictionCropAuto: "மாதிரி பயிரைத் தேர்ந்தெடுக்கட்டும்",
    predictionCropHelp: "பயிரைத் தேர்ந்தெடுத்தால், அந்தப் பயிருக்கான வகைகள் மட்டுமே காட்டப்படும். தாவரம் உறுதியாகத் தெரிந்தால் மட்டும் தேர்ந்தெடுக்கவும்; தவறான தேர்வு சரியான வகையை மறைக்கலாம்.",
    cropConditionalScoreNote: "மதிப்பெண்கள் தேர்ந்தெடுத்த பயிரின் வகைகளுக்குள் மட்டுமே கணக்கிடப்படும். அவை அளவுத்திருத்தம் செய்யப்படவில்லை; பிற பயிர்களின் மதிப்பெண்களுடன் ஒப்பிட முடியாது.",
    selectedCropScoreNote: "மேலுள்ள மதிப்பெண், இந்தப் பயிருக்கான சிறந்த வகுப்பின் அசல் மாதிரி மதிப்பெண். கீழுள்ள பட்டியல் தேர்ந்தெடுத்த பயிரின் வகைகளுக்குள் மட்டும் தரவரிசைப்படுத்தப்பட்டுள்ளது; எந்த மதிப்பும் அளவுத்திருத்தம் செய்யப்பட்ட நிகழ்தகவு அல்ல.",
    chooseImage: "படத்தை தேர்ந்தெடு",
    takePhoto: "கேமராவைப் பயன்படுத்து",
    cameraTitle: "இலைப் புகைப்படம் எடுக்கவும்",
    cameraLoading: "கேமரா திறக்கப்படுகிறது…",
    cameraCapture: "புகைப்படம் எடு",
    cameraRetake: "மீண்டும் எடு",
    cameraConfirm: "இந்தப் படத்தைப் பயன்படுத்து",
    cameraClose: "கேமராவை மூடு",
    cameraUnsupported: "இந்த உலாவியில் கேமரா கிடைக்கவில்லை. கேலரியிலிருந்து படத்தைத் தேர்ந்தெடுக்கவும்.",
    cameraPermission: "கேமரா அனுமதி மறுக்கப்பட்டது. உலாவி அமைப்பில் கேமரா அனுமதியை வழங்கவும் அல்லது கேலரியிலிருந்து படத்தைத் தேர்ந்தெடுக்கவும்.",
    cameraFailed: "கேமராவைத் தொடங்க முடியவில்லை. வேறு செயலி கேமராவைப் பயன்படுத்துகிறதா எனச் சரிபார்க்கவும் அல்லது கேலரியிலிருந்து படத்தைத் தேர்ந்தெடுக்கவும்.",
    voiceLanguageUnavailable: "இந்தச் சாதனத்தில் இந்த மொழிக்கான இணக்கமான குரல் கிடைக்கவில்லை. எழுத்துப் பதிலைப் பார்க்கலாம்.",
    footerProduct: "தாவரப் பராமரிப்பு",
    analyzePlant: "தாவரத்தை பகுப்பாய்வு செய்",
    chooseAnother: "மற்றொரு படத்தை தேர்ந்தெடு",
    readyToAnalyze: "பகுப்பாய்வு தயாராக உள்ளது",
    plantHealthScanner: "தாவர ஆரோக்கிய ஸ்கேனர்",
    aiAnalysis: "AI பகுப்பாய்வு",
    aiModel: "AI மாதிரி",
    confidence: "மாதிரி மதிப்பெண்",
    guidance: "வழிகாட்டல்",
    detectedCondition: "கண்டறியப்பட்ட நிலை",
    healthyResult: "நோய் கண்டறியப்படவில்லை — இலை ஆரோக்கியமாக இருக்கலாம்.",
    healthyResultNote: "இந்த மாதிரி இலை ஆரோக்கியமானது என்பதை உறுதிப்படுத்த முடியாது. அறிகுறிகள் தொடர்ந்து தெரிந்தால், தெளிவான மற்றொரு படத்தை முயற்சிக்கவும் அல்லது தகுதியான வேளாண் நிபுணரிடம் ஆலோசனை பெறவும்.",
    uncertainResult: "நம்பகமான கணிப்பு கிடைக்கவில்லை",
    predictionCandidate: "சாத்தியமான மாதிரி கணிப்பு",
    lowPredictionWarning: "சாத்தியமான கணிப்பு — நடவடிக்கை எடுப்பதற்கு முன் சரிபார்க்கவும்.",
    higherModelScore: "அதிக மாதிரி மதிப்பெண்",
    moderateModelScore: "மிதமான மாதிரி மதிப்பெண்",
    lowModelScore: "குறைந்த மாதிரி மதிப்பெண்",
    veryLowModelScore: "மிகக் குறைந்த மாதிரி மதிப்பெண்",
    unableIdentify: "இந்தப் படத்தை அடையாளம் காண முடியவில்லை",
    uncertainResultNote: "இந்தப் பயிருக்கான ஆரோக்கியமான மற்றும் நோயுற்ற வகுப்புகள் இரண்டும் மாதிரியில் இல்லை; எனவே அவற்றை நம்பகமாக வேறுபடுத்த முடியாது. ஒரு இலையின் தெளிவான படத்தை முயற்சிக்கவும் அல்லது தகுதியான வேளாண் நிபுணரிடம் ஆலோசனை பெறவும்.",
    modelConfidence: "மாதிரியின் மூல மதிப்பெண் (அளவுத்திருத்தம் செய்யப்படவில்லை)",
    scoreDisclaimer: "மாதிரியின் மூல மதிப்பெண்கள் அளவுத்திருத்தம் செய்யப்பட்ட நிகழ்தகவுகள் அல்ல; நோயறிதலையும் உறுதிப்படுத்துவதில்லை.",
    fieldAccuracyNotice: "17 வகுப்புகளை உள்ளடக்கிய 268 களச் சரிபார்ப்புப் படங்களில் சமீபத்திய top-1 மதிப்பெண் 17.9% ஆக இருந்தது. களச் செயல்திறன் குறைவாக உள்ளது; இது வரையறுக்கப்பட்ட சோதனை மட்டுமே, செயல்திறன் உறுதி அல்ல.",
    verifiedOnly: "சரிபார்க்கப்பட்ட தகவல் மட்டும்",
    modelClassesSummary: "மாதிரியில் 38 வகைகள்",
    fieldLimitSummary: "கள முடிவுகளுக்கு நிபுணர் ஆய்வு தேவை",
    heroIllustration: "ஆரோக்கியமான தாவர இலையின் வரைபடம்",
    guidanceAvailabilityNote: "அறிவு தளத்தில் நம்பகமான ஆதாரம் உள்ளபோது மட்டுமே வேளாண் வழிகாட்டல் காட்டப்படும்.",
    invalidImageContent: "இந்தப் படத்தைப் பகுப்பாய்வு செய்ய முடியாது. தெளிவான, வெற்றுப் படமல்லாத, குறைந்தது 64 × 64 பிக்சல் தாவரப் படத்தைத் தேர்ந்தெடுக்கவும்.",
    whatDoesThisMean: "இந்த முடிவு அர்த்தப்படுத்துவது எது?",
    aboutCondition: "இந்த நிலை பற்றிய தகவல்",
    commonSymptoms: "பொதுவான அறிகுறிகள்",
    possibleCauses: "சாத்தியமான காரணங்கள்",
    treatment: "சிகிச்சை",
    applicationRates: "பயன்பாட்டு வீதங்கள்",
    preventionTips: "தடுப்பு குறிப்புகள்",
    treatmentCalculator: "சிகிச்சை கால்குலேட்டர்",
    affectedArea: "அளவு",
    quantityMode: "அளவு முறை",
    acres: "ஏக்கர்",
    cents: "சென்ட்",
    hectares: "ஹெக்டேர்",
    numberOfPlants: "தாவரங்களின் எண்ணிக்கை",
    quantityHelp: "1 ஏக்கர் = 100 சென்ட் = 43,560 சதுர அடி; 1 ஹெக்டேர் ≈ 2.471 ஏக்கர் = 10,000 சதுர மீட்டர். பரப்பளவு வீதங்கள் ஆதாரத்தின் அலகிற்கு மாற்றப்படும். தாவர எண்ணிக்கைக்கு ஒரு தாவர வீதம் மட்டுமே பயன்படுத்தப்படும்.",
    convertedArea: "மாற்றிய பரப்பளவு",
    quantityPlaceholder: "பூஜ்ஜியத்தை விட அதிகமான அளவை உள்ளிடவும்",
    quantityEmpty: "அளவை உள்ளிடவும்.",
    quantityPositive: "அளவு பூஜ்ஜியத்தை விட அதிகமாக இருக்க வேண்டும்.",
    selectedContext: "கணிப்பு சூழல்",
    selectCrop: "பயிர்",
    selectDisease: "நோய் அல்லது சிகிச்சை சூழல்",
    chooseDisease: "நோயைத் தேர்ந்தெடுக்கவும்",
    loadingDisease: "நோய் தகவல் ஏற்றப்படுகிறது...",
    diseaseLoadFailed: "நோய் விவரங்களை ஏற்ற முடியவில்லை. வேறு நோயைத் தேர்ந்தெடுக்கவும் அல்லது கணிப்பு சூழலைப் பயன்படுத்தவும்.",
    noDiseasesForCrop: "இந்தப் பயிருக்கு தரவுத்தள நோய் பதிவு இல்லை.",
    cropLabel: "பயிர்",
    diseaseLabel: "நோய்",
    enteredQuantity: "உள்ளிட்ட அளவு",
    convertedQuantity: "இந்த வீதத்திற்கான மாற்றிய அளவு",
    squareFeet: "சதுர அடியில் பரப்பளவு",
    candidateCalculation: "இந்த மதிப்பீடு தற்போதைய AI பயிர் மற்றும் நோய் கணிப்பைப் பயன்படுத்துகிறது. சிகிச்சைக்கு முன் நோயை உறுதிப்படுத்தி, தயாரிப்பு லேபிளைப் பின்பற்றவும்.",
    manualCalculation: "இந்த மதிப்பீடு தேர்ந்தெடுத்த அறிவுத் தரவுத்தள நோய் பதிவைப் பயன்படுத்துகிறது. சிகிச்சைக்கு முன் அது பயிருடன் பொருந்துகிறதா என்பதை உறுதிப்படுத்தவும்.",
    wholePlantCount: "தாவரங்களின் முழு எண்ணிக்கையை உள்ளிடவும்.",
    modeRateUnavailable: "இந்த அளவு முறைக்கு சரிபார்க்கப்பட்ட பயன்பாட்டு வீதம் இல்லை. சரிபார்க்கப்பட்ட விதியின்றி பரப்பளவையும் தாவர எண்ணிக்கையையும் மாற்ற வேண்டாம்.",
    areaInvalid: "எண்கள் மற்றும் தசமப் புள்ளியை மட்டும் பயன்படுத்தி சரியான எண்ணை உள்ளிடவும்.",
    areaPositive: "பாதிக்கப்பட்ட பரப்பு பூஜ்ஜியத்தை விட அதிகமாக இருக்க வேண்டும்.",
    rateUnavailable: "இந்த பயிர் மற்றும் சிகிச்சைக்கான பயன்பாட்டு வீதம் கிடைக்கவில்லை. தயாரிப்பு லேபிளை அல்லது தகுதியான வேளாண் நிபுணரை அணுகவும்.",
    sourceReference: "சரிபார்க்கப்பட்ட ஆதாரம்",
    selectedProduct: "தேர்ந்தெடுக்கப்பட்ட தயாரிப்பு",
    applicationMethod: "பயன்பாட்டு முறை",
    rate: "வீதம்",
    requiredQuantity: "தேவையான அளவு",
    buildProcess: "எளிய செயல்முறை",
    howWorks: "Plant Guard AI எப்படி வேலை செய்கிறது",
    upload: "பதிவேற்றம்",
    getGuidance: "வழிகாட்டலைப் பெறுக",
    keyFeatures: "முக்கிய அம்சங்கள்",
    aiDetection: "AI கண்டறிதல்",
    confidenceScore: "மாதிரியின் மூல மதிப்பெண்",
    plantGuidance: "தாவர வழிகாட்டல்",
    aiAssistant: "AI உதவியாளர்",
    aboutProject: "திட்டம் பற்றி",
    startAnalysis: "பகுப்பாய்வை தொடங்கு",
    importantDisclaimer: "முக்கிய அறிவிப்பு",
    chatPlaceholder: "தாவர ஆரோக்கியம் பற்றி கேளுங்கள்...",
    chatThinking: "சிந்திக்கிறது...",
    chatClear: "உரையாடலை அழி",
    chatClearConfirm: "இந்த உலாவியில் உள்ள உரையாடலை அழிக்கவா?",
    voiceListen: "குரலில் கேளுங்கள்",
    voiceStop: "குரல் உள்ளீடு அல்லது வெளியீட்டை நிறுத்து",
    voiceMute: "குரல் பதில்களை அமைதியாக்கு",
    voiceUnmute: "குரல் பதில்களை இயக்கு",
    voiceUnsupported: "இந்த உலாவியில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை. தட்டச்சு செய்து தொடரலாம்.",
    voicePermissionError: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. தட்டச்சு செய்து தொடரலாம்.",
    voiceError: "குரல் உள்ளீடு இப்போது கிடைக்கவில்லை. தட்டச்சு செய்து தொடரலாம்.",
    chatSuggestionSymptoms: "என்ன அறிகுறிகளைப் பார்க்க வேண்டும்?",
    chatSuggestionPrevention: "நோய் பரவுவதை எப்படித் தடுக்கலாம்?",
    chatSuggestionUse: "இலை கண்டறிதலை எப்படிப் பயன்படுத்துவது?",
    chatFailed: "Plant Guard AI உதவியாளரை அணுக முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
    chatRetry: "கடைசி கேள்வியை மீண்டும் முயற்சி",
    voicePrivacyDisclosure: "குரல் உள்ளீடு உங்கள் உலாவியின் பேச்சு அறிதல் சேவையைப் பயன்படுத்துகிறது. உலாவி அமைப்பைப் பொறுத்து ஒலி அந்த சேவையால் செயலாக்கப்படலாம்; Plant Guard AI மூல மைக்ரோஃபோன் ஒலியைப் பெறாது.",
    chatLanguage: "குரல் மொழி",
    voiceListening: "கேட்கிறது… உங்கள் கேள்வியைச் சொல்லுங்கள்",
    voiceSpeaking: "பதிலைப் பேசுகிறது",
    voiceNoSpeech: "இந்த உலாவியில் குரல் பதில் இல்லை; பதில் உரையாகக் காட்டப்படும்.",
    voiceSpeechError: "உலாவியால் இந்தப் பதிலைப் பேச முடியவில்லை. பதில் உரையாக உள்ளது.",
    chatbotTitle: "Plant Guard AI",
    plantHealthAssistant: "AI தாவர ஆரோக்கிய உதவியாளர்",
    chatInline: "உதவியாளர் ஆன்லைன்",
    diseaseDetection: "நோய் கண்டறிதல்",
    analyzePlantTitle: "உங்கள் தாவரத்தை பகுப்பாய்வு செய்க",
    analyzePlantSubtitle: "ஒரு தாவர இலைப் படத்தை பதிவேற்றவும், AI மாதிரி அதை பகுப்பாய்வு செய்யட்டும்.",
    selectFilePrompt: "தாவர இலைக் காட்டும் தெளிவான படத்தைத் தேர்ந்தெடுக்கவும். தெளிவான படங்கள் சிறந்த முடிவை வழங்கலாம்.",
    supportedFormats: "ஆதரிக்கப்படும் பட வடிவங்கள்: JPG, JPEG, PNG, WEBP",
    invalidImageType: "JPG, JPEG, PNG அல்லது WEBP படத்தைத் தேர்ந்தெடுக்கவும்.",
    imageFileTooLarge: "படக் கோப்பு 10 MB அல்லது அதற்குக் குறைவாக இருக்க வேண்டும்.",
    dropImage: "படத்தை இங்கே விடுங்கள் அல்லது கீழே கோப்பைத் தேர்ந்தெடுக்கவும்.",
    unreadableImage: "இந்தக் கோப்பைப் படமாகத் திறக்க முடியவில்லை. வேறு படத்தைத் தேர்ந்தெடுக்கவும்.",
    imageTooSmall: "படம் மிகவும் சிறியது. குறைந்தது 64 × 64 பிக்சல்கள் உள்ள படத்தைத் தேர்ந்தெடுக்கவும்.",
    imageTooLarge: "படம் மிகவும் பெரியது. 40 மில்லியன் பிக்சல்களுக்கு மிகாத படத்தைத் தேர்ந்தெடுக்கவும்.",
    selectedImage: "தேர்ந்தெடுக்கப்பட்ட படம்",
    plantImagePreview: "உங்கள் தாவரப் படம்",
    ready: "தயார்",
    modelLabel: "AI முடிவு",
    plantAnalysisComplete: "தாவர பகுப்பாய்வு முடிந்தது",
    predictionSummary: "Plant Guard AI உருவாக்கிய கணிப்பை இங்கே பார்க்கலாம்.",
    quickNavigation: "விரைவு வழிசெலுத்தல்",
    projectLabel: "திட்டம்",
    languageLabel: "மொழி",
    english: "English",
    tamil: "தமிழ்",
    deepLearning: "ஆழ்ந்த கற்றல்",
    imageAnalysis: "பட பகுப்பாய்வு",
    plantCare: "தாவர பராமரிப்பு",
    detectionSystem: "கண்டறிதல் அமைப்பு",
    poweredDetection: "AI-இயக்கப்பட்ட கண்டறிதல்",
    modelClasses: "மாதிரி வகைகள்",
    digitalAssistance: "டிஜிட்டல் உதவி",
    simpleProcess: "எளிய செயல்முறை",
    howItWorksIntro: "இலையைப் பதிவேற்றி, மாதிரி வகைகளைப் பாருங்கள்; ஆதாரம் கிடைத்தால் சரிபார்க்கப்பட்ட தகவலைப் படியுங்கள்.",
    step01: "படி 01",
    step02: "படி 02",
    step03: "படி 03",
    howUploadDescription: "Plant Guard AI நோய் கண்டறிதல் கருவியைப் பயன்படுத்தி, தாவர இலைப் படத்தை தெளிவாக பதிவேற்றவும்.",
    howProcessingDescription: "இலை படம் FastAPI பின்தளத்தால் செயலாக்கப்பட்டு, பயிற்சி பெற்ற ஆழ்ந்த கற்றல் மாதிரியால் பகுப்பாய்வு செய்யப்படுகிறது.",
    howGuidanceDescription: "மாதிரி கணித்த முடிவையும், ஆதாரச் சரிபார்ப்பைத் தாண்டிய வேளாண் தகவலையும் பாருங்கள்.",
    featureRecognition: "ஆழ்ந்த கற்றல் அடிப்படையிலான தாவர நோய் கணிப்பு.",
    featureConfidence: "மூல மாதிரி மதிப்பைப் பாருங்கள். இது அளவுத்திருத்தப்பட்ட நிகழ்தகவு அல்ல.",
    featureGuidance: "நம்பகமான ஆதாரம் உள்ளபோது மட்டுமே சரிபார்க்கப்பட்ட வேளாண் தகவல் காட்டப்படும்.",
    featureAssistant: "உதவியாளரைப் பயன்படுத்தி தாவர ஆரோக்கியம் பற்றிய அடிப்படை கேள்விகளைக் கேளுங்கள்.",
    healthierPlants: "ஆரோக்கியமான தாவரங்களுக்கான தொழில்நுட்பம்",
    projectIntro: "Plant Guard AI என்பது தாவர நோய் கண்டறிதலில் AI மற்றும் ஆழ்ந்த கற்றல் எவ்வாறு உதவ முடியும் என்பதை விளக்கும் ஒரு மாணவர் சிறிய திட்டம்.",
    projectSystem: "இந்த அமைப்பு, Modern Next.js முன்பக்கத்தையும் FastAPI பின்தளத்தையும், பயிற்சி பெற்ற EfficientNet அடிப்படையிலான பட வகைப்பாடு மாதிரியையும் ஒருங்கிணைக்கிறது.",
    tryDiseaseDetection: "நோய் கண்டறிதலை முயற்சிக்கவும்",
    platformDescription: "தாவர நோய் கண்டறிதலை எளிதாகவும் அணுகக்கூடியதாகவும் மாற்றும் AI-உதவி தாவர ஆரோக்கிய தளம்.",
    featureDiseaseDetection: "AI-உதவி நோய் கண்டறிதல்",
    featureDiseaseDetectionText: "பதிவேற்றப்பட்ட இலைப் படங்களிலிருந்து சாத்தியமான தாவர நோய்களைக் கண்டறிகிறது.",
    featureConfidenceResults: "மூல மாதிரி மதிப்பு",
    featureConfidenceResultsText: "அளவுத்திருத்தம் செய்யப்படாத மாதிரி மதிப்பைத் தெளிவாகக் காட்டுகிறது.",
    featureInfoSymptoms: "நோய் தகவல் மற்றும் அறிகுறிகள்",
    featureInfoSymptomsText: "ஆதாரச் சரிபார்ப்பு விதிகளைப் பூர்த்தி செய்தால் மட்டுமே தரவுத்தளத் தகவல் காட்டப்படும்.",
    featureTreatmentPrevention: "சிகிச்சை மற்றும் தடுப்பு வழிகாட்டல்",
    featureTreatmentPreventionText: "சரிபார்ப்பு விதிகளைப் பூர்த்தி செய்யும் ஆதாரம் இருந்தால் மட்டுமே வேளாண் வழிகாட்டல் காட்டப்படும்.",
    featureTreatmentCalculator: "சிகிச்சை கால்குலேட்டர்",
    featureTreatmentCalculatorText: "பொருந்தும் சரிபார்க்கப்பட்ட பயன்பாட்டு வீதம் இருந்தால் மட்டுமே மதிப்பீடு கணக்கிடப்படும்.",
    readyCheckPlant: "உங்கள் தாவரத்தைச் சரிபார்க்க வேண்டுமா?",
    ctaDescription: "ஒரு தாவர இலைப் படத்தை பதிவேற்றி, Plant Guard AI என்ன கண்டறிய முடியும் என்பதை ஆராயுங்கள்.",
    footerSummary: "AI உதவியுடன் தாவர நோய் அறிகுறிகளைப் பரிசோதித்து, தாவரப் பராமரிப்பு தகவலை வழங்குகிறது.",
    quickNav: "விரைவு வழிசெலுத்தல்",
    homeLink: "முகப்பு",
    diseaseDetectionLink: "நோய் கண்டறிதல்",
    howItWorksLink: "இது எப்படி வேலை செய்கிறது",
    aboutLink: "பற்றி",
    projectLink: "திட்டம்",
    miniProject: "சிறிய திட்டம்",
    footerCopyright: "© Plant Guard AI",
    footerAdvisory: "AI கணிப்புகள் ஆலோசனைக்கானவை; அவை தவறாக இருக்கலாம், உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல.",
    footerTreatmentSafety: "சரிபார்க்கப்பட்ட தயாரிப்பு லேபிள் வழிமுறைகளைப் பின்பற்றவும்; சிகிச்சை முடிவுகளுக்கு தகுதியான வேளாண் நிபுணரிடம் ஆலோசனை பெறவும்.",
    techFooterText: "AI தாவர ஆரோக்கிய உதவியாளர்",
    statusLabel: "கண்டறிதல் அமைப்பு",
  },
};

function getLocalizedDisplayName(value: string | undefined, language: Language) {
  if (!value) {
    return value ?? "";
  }

  if (language !== "ta") {
    return value;
  }

  const translations: Record<string, string> = {
    Tomato: "தக்காளி",
    "Tomato Late Blight": "தக்காளி லேட் ப்ளைட்",
    "Late blight": "லேட் ப்ளைட்",
    "Early blight": "ஆரம்பகால ப்ளைட்",
    "Powdery mildew": "பவுடரி மில்டெவ்",
    "Bacterial spot": "பாக்டீரியா ஸ்பாட்",
    "Leaf spot": "இலை புள்ளி",
    "Apple scab": "ஆப்பிள் ஸ்கேப்",
    "Black rot": "பிளாக் ராட்",
    Healthy: "ஆரோக்கியமான",
    Apple: "ஆப்பிள்",
    Blueberry: "புளூபெர்ரி",
    "Cherry (including sour)": "செர்ரி",
    "Corn (maize)": "மக்காச்சோளம்",
    Grape: "திராட்சை",
    Orange: "ஆரஞ்சு",
    Peach: "பீச்",
    "Pepper, bell": "குடைமிளகாய்",
    Potato: "உருளைக்கிழங்கு",
    Raspberry: "ராஸ்பெர்ரி",
    Soybean: "சோயாபீன்",
    Squash: "ஸ்குவாஷ்",
    Strawberry: "ஸ்ட்ராபெரி",
  };

  const normalized = value.trim();

  for (const [english, tamil] of Object.entries(translations)) {
    if (normalized.toLowerCase() === english.toLowerCase()) {
      return tamil;
    }
  }

  for (const [english, tamil] of Object.entries(translations)) {
    if (normalized.toLowerCase().includes(english.toLowerCase())) {
      return normalized.replace(new RegExp(english, "gi"), tamil);
    }
  }

  return normalized;
}

function SourceCitation({ source, language }: { source?: SourceDetails | null; language: Language }) {
  if (!source) return null;
  const tamil = language === "ta";
  return (
    <div className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-xs leading-5 text-green-950">
      <a href={source.url} target="_blank" rel="noreferrer" className="font-semibold underline">
        {source.title} — {source.publisher}
      </a>
      {source.publication_date && <p>{tamil ? "வெளியீட்டு தேதி:" : "Published:"} {source.publication_date}</p>}
      <p>{tamil ? "அணுகிய தேதி:" : "Accessed:"} {source.accessed_at}</p>
      <p>{tamil ? "ஆதரிக்கும் தகவல்:" : "Supports:"} {source.supports}</p>
    </div>
  );
}

export default function Home() {
  const theme = useSyncExternalStore(subscribeToTheme, getSavedTheme, getServerTheme);
  const [anonymousUserId, setAnonymousUserId] = useState<string | null>(null);
  const [anonymousSessionReady, setAnonymousSessionReady] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [predictionCrops, setPredictionCrops] = useState<PredictionCropOption[]>([]);
  const [selectedPredictionCrop, setSelectedPredictionCrop] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [calculatorQuantity, setCalculatorQuantity] = useState("");
  const [calculatorMode, setCalculatorMode] = useState<"acres" | "cents" | "hectares" | "plants">("acres");
  const [calculatorTouched, setCalculatorTouched] = useState(false);
  const [selectedRateId, setSelectedRateId] = useState<number | null>(null);
  const [calculatorCrops, setCalculatorCrops] = useState<CropOption[]>([]);
  const [calculatorDiseases, setCalculatorDiseases] = useState<DiseaseOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [directorySearch, setDirectorySearch] = useState("");
  const [directoryCrop, setDirectoryCrop] = useState("");
  const [directoryDisease, setDirectoryDisease] = useState<DiseaseOption | null>(null);
  const [directoryDetails, setDirectoryDetails] = useState<DirectoryDiseaseDetails | null>(null);
  const [directoryDetailsLoading, setDirectoryDetailsLoading] = useState(false);
  const [directoryDetailsError, setDirectoryDetailsError] = useState(false);
  const [calculatorCrop, setCalculatorCrop] = useState("");
  const [calculatorDiseaseId, setCalculatorDiseaseId] = useState<number | null>(null);
  const [calculatorDiseaseDetails, setCalculatorDiseaseDetails] = useState<CalculatorDiseaseDetails | null>(null);
  const [calculatorDiseaseLoadError, setCalculatorDiseaseLoadError] = useState(false);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationsActionError, setNotificationsActionError] = useState("");
  const [notificationActionBusy, setNotificationActionBusy] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyCropFilter, setHistoryCropFilter] = useState("");
  const [historyDateFilter, setHistoryDateFilter] = useState<"all" | "7" | "30">("all");
  const [historyFilterTimestamp, setHistoryFilterTimestamp] = useState(0);
  const [historySort, setHistorySort] = useState<"newest" | "oldest">("newest");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [historyActionError, setHistoryActionError] = useState("");
  const [historyDeleteCandidate, setHistoryDeleteCandidate] = useState<HistoryItem | null>(null);
  const [historyDeleteBusy, setHistoryDeleteBusy] = useState(false);
  const [viewedHistory, setViewedHistory] = useState<HistoryItem | null>(null);
  const [viewedHistoryDetails, setViewedHistoryDetails] = useState<DirectoryDiseaseDetails | null>(null);
  const [viewedHistoryDetailsErrorId, setViewedHistoryDetailsErrorId] = useState<number | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatRetryMessage, setChatRetryMessage] = useState("");
  const [chatStorageReady, setChatStorageReady] = useState(false);
  const [voiceSupported] = useState(() => typeof window !== "undefined" && Boolean((window as VoiceWindow).SpeechRecognition || (window as VoiceWindow).webkitSpeechRecognition));
  const [speechSynthesisSupported] = useState(() => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicePaused, setVoicePaused] = useState(false);
  const [voiceState, setVoiceState] = useState<"idle" | "listening" | "speaking">("idle");
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [lastSpokenText, setLastSpokenText] = useState("");
  const [lastSpokenLanguage, setLastSpokenLanguage] = useState<Language>("en");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraCapturedImage, setCameraCapturedImage] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window === "undefined") {
      return "en";
    }

    try {
      const savedLanguage = localStorage.getItem("plant-guard-language") ?? sessionStorage.getItem("plant-guard-language");
      return savedLanguage === "ta" ? "ta" : "en";
    } catch {
      return "en";
    }
  });
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: "bot",
      text: translations.en.welcomeBot,
    },
  ]);
  const resultSectionRef = useRef<HTMLElement | null>(null);
  const previewSectionRef = useRef<HTMLDivElement | null>(null);
  const errorMessageRef = useRef<HTMLDivElement | null>(null);
  const pendingPreviewScrollRef = useRef(false);
  const scrollRequestIdRef = useRef(0);
  const [scrollRequest, setScrollRequest] = useState<{
    target: "result" | "error";
    id: number;
  } | null>(null);
  const chatMessagesRef = useRef<HTMLDivElement | null>(null);
  const voiceRecognitionRef = useRef<VoiceRecognitionLike | null>(null);
  const voiceUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechGenerationRef = useRef(0);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const t = translations[language];
  const calculatorModeLabel = calculatorMode === "acres"
    ? t.acres
    : calculatorMode === "cents"
      ? t.cents
      : calculatorMode === "hectares"
        ? t.hectares
        : t.numberOfPlants;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setAnonymousUserId(getAnonymousUserId());
        setAnonymousSessionReady(true);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/supported-crops`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.crops)) throw new Error("Model crop list unavailable");
        return data.crops as PredictionCropOption[];
      })
      .then((crops) => { if (active) setPredictionCrops(crops); })
      .catch(() => { if (active) setPredictionCrops([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!directoryDisease) {
      return;
    }
    let active = true;
    fetch(`${API_BASE_URL}/api/diseases/${directoryDisease.id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || data.error || data.id !== directoryDisease.id) throw new Error("Disease details unavailable");
        return data as DirectoryDiseaseDetails;
      })
      .then((data) => { if (active) setDirectoryDetails(data); })
      .catch(() => { if (active) setDirectoryDetailsError(true); })
      .finally(() => { if (active) setDirectoryDetailsLoading(false); });
    return () => { active = false; };
  }, [directoryDisease]);

  useEffect(() => {
    if (viewedHistory?.is_healthy === true || !viewedHistory?.disease_id) {
      return;
    }
    let active = true;
    fetch(`${API_BASE_URL}/api/diseases/${viewedHistory.disease_id}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || data.error || data.id !== viewedHistory.disease_id) throw new Error("History guidance unavailable");
        return data as DirectoryDiseaseDetails;
      })
      .then((data) => { if (active) { setViewedHistoryDetails(data); setViewedHistoryDetailsErrorId(null); } })
      .catch(() => { if (active) setViewedHistoryDetailsErrorId(viewedHistory.disease_id); })
    return () => { active = false; };
  }, [viewedHistory?.id, viewedHistory?.disease_id, viewedHistory?.is_healthy]);

  useEffect(() => {
    if (!anonymousSessionReady) {
      return;
    }
    if (!anonymousUserId) {
      Promise.resolve().then(() => setChatStorageReady(true));
      return;
    }
    let restoredMessages: ChatMessage[] = [];
    try {
      const stored = localStorage.getItem(`plant-guard-chat-v1:${anonymousUserId}`);
      const parsed: unknown = stored ? JSON.parse(stored) : null;
      if (Array.isArray(parsed)) {
        restoredMessages = parsed.filter((item): item is ChatMessage => (
          item && (item.sender === "bot" || item.sender === "user") && typeof item.text === "string"
        )).map((item) => ({
          sender: item.sender,
          text: item.text,
          ...(typeof item.createdAt === "number" && Number.isFinite(item.createdAt) ? { createdAt: item.createdAt } : {}),
          ...(Array.isArray(item.sources) ? { sources: item.sources.filter(isTrustedChatSource) } : {}),
        })).slice(-100);
      }
    } catch {
      // Local chat history is optional and may be unavailable or malformed.
    }
    Promise.resolve().then(() => {
      if (restoredMessages.length > 0) setMessages(restoredMessages);
      setChatStorageReady(true);
    });
  }, [anonymousSessionReady, anonymousUserId]);

  useEffect(() => {
    if (!chatStorageReady || !anonymousUserId) return;
    try {
      localStorage.setItem(`plant-guard-chat-v1:${anonymousUserId}`, JSON.stringify(messages.slice(-100)));
    } catch {
      // Typing remains available when the browser cannot persist local chat history.
    }
  }, [anonymousUserId, chatStorageReady, messages]);

  useEffect(() => () => {
    voiceRecognitionRef.current?.stop();
    speechGenerationRef.current += 1;
    window.speechSynthesis?.cancel();
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!speechSynthesisSupported) return;
    const synth = window.speechSynthesis;
    const refreshVoices = () => setSpeechVoices(synth.getVoices());
    refreshVoices();
    synth.addEventListener("voiceschanged", refreshVoices);
    return () => synth.removeEventListener("voiceschanged", refreshVoices);
  }, [speechSynthesisSupported]);

  useEffect(() => {
    if (!cameraOpen || !navigator.mediaDevices?.getUserMedia) return;
    let active = true;
    navigator.mediaDevices?.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    }).then(async (stream) => {
      if (!active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play().catch(() => undefined);
      }
    }).catch((error: unknown) => {
      if (!active) return;
      const name = error instanceof DOMException ? error.name : "";
      setCameraError(name === "NotAllowedError" || name === "SecurityError" ? t.cameraPermission : t.cameraFailed);
    }).finally(() => {
      if (active) setCameraLoading(false);
    });
    return () => {
      active = false;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [cameraOpen, t.cameraFailed, t.cameraPermission, t.cameraUnsupported]);

  const scrollIntoView = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, []);

  const requestScroll = (target: "result" | "error") => {
    scrollRequestIdRef.current += 1;
    setScrollRequest({ target, id: scrollRequestIdRef.current });
  };

  useEffect(() => {
    if (!preview) {
      return;
    }

    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const refreshHistory = useCallback(async () => {
    if (!anonymousUserId) {
      setHistory([]);
      setHistoryError(true);
      setHistoryLoading(false);
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/api/history?limit=100`, {
        headers: { "X-Anonymous-User-ID": anonymousUserId },
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "History request failed");
      }
      setHistory(Array.isArray(data.history) ? data.history : []);
      setHistoryError(false);
    } catch {
      setHistory([]);
      setHistoryError(true);
    } finally {
      setHistoryLoading(false);
    }
  }, [anonymousUserId]);

  useEffect(() => {
    if (!anonymousSessionReady) return;
    if (!anonymousUserId) {
      Promise.resolve().then(() => {
        setHistoryError(true);
        setHistoryLoading(false);
      });
      return;
    }
    let active = true;
    fetch(`${API_BASE_URL}/api/history?limit=100`, {
      headers: { "X-Anonymous-User-ID": anonymousUserId },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || "History request failed");
        }
        return data;
      })
      .then((data) => {
        if (active) {
          setHistory(Array.isArray(data.history) ? data.history : []);
          setHistoryError(false);
        }
      })
      .catch(() => {
        if (active) {
          setHistory([]);
          setHistoryError(true);
        }
      })
      .finally(() => {
        if (active) {
          setHistoryLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [anonymousSessionReady, anonymousUserId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_BASE_URL}/api/crops`).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error("Crop request failed"); return data; }),
      fetch(`${API_BASE_URL}/api/diseases`).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error("Disease request failed"); return data; }),
    ]).then(([cropData, diseaseData]) => {
      if (!active) return;
      setCalculatorCrops(Array.isArray(cropData.crops) ? cropData.crops : []);
      setCalculatorDiseases(Array.isArray(diseaseData.diseases) ? diseaseData.diseases : []);
      setCatalogError(false);
    }).catch(() => {
      if (active) setCatalogError(true);
    }).finally(() => {
      if (active) setCatalogLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (calculatorDiseaseId === null || (result && calculatorDiseaseId === result.disease.id)) {
      return;
    }

    let active = true;
    const expectedCrop = result?.disease.id === calculatorDiseaseId
      ? result.disease.crop_name
      : calculatorCrop;
    fetch(`${API_BASE_URL}/api/diseases/${calculatorDiseaseId}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.treatments) || data.crop_name !== expectedCrop) {
          throw new Error("Disease details unavailable");
        }
        return data as CalculatorDiseaseDetails;
      })
      .then((data) => {
        if (active) {
          setCalculatorDiseaseDetails(data);
          setCalculatorDiseaseLoadError(false);
        }
      })
      .catch(() => {
        if (active) {
          setCalculatorDiseaseDetails(null);
          setCalculatorDiseaseLoadError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [calculatorCrop, calculatorDiseaseId, result]);

  useEffect(() => {
    try {
      localStorage.setItem("plant-guard-language", language);
      sessionStorage.setItem("plant-guard-language", language);
    } catch {
      // The language remains available for this visit if browser storage is blocked.
    }
    document.documentElement.lang = language === "ta" ? "ta" : "en";
  }, [language]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) return;
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".pg-reveal"));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("pg-reveal--shown");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    targets.forEach((target, index) => {
      target.style.setProperty("--pg-reveal-delay", `${Math.min(index % 4, 3) * 70}ms`);
      target.classList.add("pg-reveal--pending");
      observer.observe(target);
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!scrollRequest) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      if (scrollRequest.target === "error") {
        errorMessageRef.current?.focus({ preventScroll: true });
        scrollIntoView(errorMessageRef.current);
      } else {
        scrollIntoView(resultSectionRef.current);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [scrollIntoView, scrollRequest]);

  useEffect(() => {
    if (chatMessagesRef.current) {
      chatMessagesRef.current.scrollTo({
        top: chatMessagesRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, chatOpen]);

  const handleLanguageChange = (nextLanguage: Language) => {
    setLanguage(nextLanguage);

    setMessages((current) => {
      const hasOnlyWelcomeMessage =
        current.length === 1 && current[0]?.sender === "bot";

      if (hasOnlyWelcomeMessage) {
        return [{ sender: "bot", text: translations[nextLanguage].welcomeBot }];
      }

      return current;
    });
  };

  const notificationCount = notifications.filter((item) => !item.is_read).length;
  const visibleHistory = useMemo(() => {
    const query = historyQuery.trim().toLocaleLowerCase();
    const cutoff = historyDateFilter === "all" ? null : historyFilterTimestamp - Number(historyDateFilter) * 24 * 60 * 60 * 1000;
    return history.filter((item) => {
      const matchesQuery = !query || `${item.crop_name} ${item.disease_name}`.toLocaleLowerCase().includes(query);
      const matchesCrop = !historyCropFilter || item.crop_name === historyCropFilter;
      const timestamp = item.created_at ? Date.parse(item.created_at) : Number.NaN;
      const matchesDate = cutoff === null || (Number.isFinite(timestamp) && timestamp >= cutoff);
      return matchesQuery && matchesCrop && matchesDate;
    }).sort((a, b) => {
      const aTime = a.created_at ? Date.parse(a.created_at) : 0;
      const bTime = b.created_at ? Date.parse(b.created_at) : 0;
      return historySort === "newest" ? bTime - aTime : aTime - bTime;
    });
  }, [history, historyCropFilter, historyDateFilter, historyFilterTimestamp, historyQuery, historySort]);

  const fetchNotifications = async () => {
    if (!anonymousUserId) {
      setNotificationsError(t.sessionUnavailable);
      return;
    }
    setNotificationsLoading(true);
    setNotificationsError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications?language=${language}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Anonymous-User-ID": anonymousUserId,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load notifications.");
      }

      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    } catch (err) {
      console.error(err);
      setNotifications([]);
      setNotificationsError("Unable to load notifications right now.");
    } finally {
      setNotificationsLoading(false);
    }
  };

  const markNotificationRead = async (notificationId: number) => {
    if (!anonymousUserId) return;
    setNotificationActionBusy(true);
    setNotificationsActionError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications/${notificationId}/read`, {
        method: "PATCH",
        headers: { "X-Anonymous-User-ID": anonymousUserId },
      });
      if (!response.ok) throw new Error("Notification update failed");
      setNotifications((current) => current.map((item) => item.id === notificationId ? { ...item, is_read: true } : item));
    } catch {
      setNotificationsActionError(t.notificationsActionError);
    } finally {
      setNotificationActionBusy(false);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!anonymousUserId) return;
    setNotificationActionBusy(true);
    setNotificationsActionError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications/read-all`, {
        method: "POST",
        headers: { "X-Anonymous-User-ID": anonymousUserId },
      });
      if (!response.ok) throw new Error("Notification update failed");
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })));
    } catch {
      setNotificationsActionError(t.notificationsActionError);
    } finally {
      setNotificationActionBusy(false);
    }
  };

  const clearAllNotifications = async () => {
    if (!anonymousUserId || !window.confirm(t.notificationsClearConfirm)) return;
    setNotificationActionBusy(true);
    setNotificationsActionError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications`, {
        method: "DELETE",
        headers: { "X-Anonymous-User-ID": anonymousUserId },
      });
      if (!response.ok) throw new Error("Notification delete failed");
      setNotifications([]);
    } catch {
      setNotificationsActionError(t.notificationsActionError);
    } finally {
      setNotificationActionBusy(false);
    }
  };

  const deleteHistoryRecord = async () => {
    if (!historyDeleteCandidate) return;
    if (!anonymousUserId) {
      setHistoryActionError(t.historyDeleteError);
      return;
    }
    setHistoryDeleteBusy(true);
    setHistoryActionError("");
    try {
      const candidate = historyDeleteCandidate;
      const response = await fetch(`${API_BASE_URL}/api/history/${candidate.id}`, {
        method: "DELETE",
        headers: { "X-Anonymous-User-ID": anonymousUserId },
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success !== true || Number(payload.id) !== candidate.id) {
        throw new Error("Prediction delete failed");
      }
      const deletedId = candidate.id;
      setHistory((current) => current.filter((item) => item.id !== deletedId));
      setViewedHistory((current) => current?.id === deletedId ? null : current);
      setHistoryDeleteCandidate(null);
    } catch {
      setHistoryActionError(t.historyDeleteError);
    } finally {
      setHistoryDeleteBusy(false);
    }
  };

  const scrollToSection = (sectionId: string) => {
    scrollIntoView(document.getElementById(sectionId));
  };

  const handleSelectedFile = (file?: File) => {
    if (!file) {
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setSelectedFile(null);
      setPreview(null);
      setResult(null);
      setError(t.imageFileTooLarge);
      return;
    }

    const allowedExtensions = /\.(jpe?g|png|webp)$/i;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedExtensions.test(file.name) || (file.type && !allowedTypes.includes(file.type))) {
      pendingPreviewScrollRef.current = false;
      setSelectedFile(null);
      setPreview(null);
      setResult(null);
      setError(t.invalidImageType);
      setScrollRequest(null);
      return;
    }

    pendingPreviewScrollRef.current = true;
    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setError("");
    setScrollRequest(null);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    handleSelectedFile(event.currentTarget.files?.[0]);
    event.currentTarget.value = "";
  };

  const closeCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraOpen(false);
    setCameraCapturedImage(null);
  };

  const openCamera = () => {
    setCameraError("");
    setCameraCapturedImage(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraLoading(false);
      setCameraError(t.cameraUnsupported);
      setCameraOpen(true);
      return;
    }
    setCameraLoading(true);
    setCameraOpen(true);
  };

  const captureCameraPhoto = () => {
    const video = cameraVideoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError(t.cameraFailed);
      return;
    }
    const scale = Math.min(1, 2048 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError(t.cameraFailed);
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    setCameraError("");
    setCameraCapturedImage(canvas.toDataURL("image/jpeg", 0.92));
  };

  const confirmCameraPhoto = async () => {
    if (!cameraCapturedImage) return;
    try {
      const response = await fetch(cameraCapturedImage);
      const blob = await response.blob();
      handleSelectedFile(new File([blob], `plant-photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
      closeCamera();
    } catch {
      setCameraError(t.cameraFailed);
    }
  };

  const analyzePlant = async () => {
    if (!selectedFile) {
      return;
    }

    setLoading(true);
    setResult(null);
    setError("");
    setScrollRequest(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("language", language);
    if (selectedPredictionCrop) formData.append("crop", selectedPredictionCrop);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/upload`,
        {
          method: "POST",
          headers: anonymousUserId ? { "X-Anonymous-User-ID": anonymousUserId } : undefined,
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          response.status === 400 ? t.invalidImageContent : data.detail || "Unable to analyze image."
        );
      }

      setResult(data);
      requestScroll("result");
      setCalculatorCrop(data.disease.crop_name || "");
      setCalculatorDiseaseId(data.disease.id);
      setCalculatorDiseaseDetails(null);
      setCalculatorDiseaseLoadError(false);
      setSelectedRateId(null);
      setCalculatorQuantity("");
      if (data.history_saved) {
        setHistoryLoading(true);
        void refreshHistory();
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error && err.name === "Error"
          ? err.message
          : "Unable to connect to Plant Guard AI backend. Make sure FastAPI is running."
      );
      requestScroll("error");
    } finally {
      setLoading(false);
    }
  };

  const resetAnalysis = () => {
    setSelectedFile(null);
    setPreview(null);
    setResult(null);
    setError("");
    pendingPreviewScrollRef.current = false;
    setScrollRequest(null);
    setCalculatorQuantity("");
    setCalculatorTouched(false);
    setSelectedRateId(null);
  };

  const hasAcceptedDiseasePrediction = isAcceptedDiseasePrediction(result);
  const hasDisplayablePrediction = canDisplayPrediction(result);
  const modelScoreBand = result?.model_score_band || getModelScoreBand(result?.confidence);
  const modelScoreBandLabel = modelScoreBand === "HIGHER_MODEL_SCORE" ? t.higherModelScore
    : modelScoreBand === "MODERATE_MODEL_SCORE" ? t.moderateModelScore
      : modelScoreBand === "LOW_MODEL_SCORE" ? t.lowModelScore
        : modelScoreBand === "VERY_LOW_MODEL_SCORE" ? t.veryLowModelScore : null;

  const calculatorUsesPrediction = hasAcceptedDiseasePrediction;
  const calculatorPredictionCrop = result?.disease.id
    ? calculatorDiseases.find((disease) => disease.id === result.disease.id)?.crop_name
      ?? result.disease.crop_name
    : result?.disease.crop_name ?? "";
  const activeCalculatorCrop = calculatorUsesPrediction ? calculatorPredictionCrop : calculatorCrop;
  const calculatorContext = useMemo<CalculatorDiseaseDetails | null>(() => (
    calculatorUsesPrediction && result
      ? {
          id: result.disease.id as number,
          name: result.disease.name,
          crop_name: result.disease.crop_name,
          treatments: result.treatments,
        }
      : calculatorDiseaseDetails?.id === calculatorDiseaseId
        && calculatorDiseaseDetails.crop_name === activeCalculatorCrop
        ? calculatorDiseaseDetails
        : null
  ), [activeCalculatorCrop, calculatorDiseaseDetails, calculatorDiseaseId, calculatorUsesPrediction, result]);
  const calculatorContextLoading = Boolean(
    calculatorDiseaseId !== null
    && !calculatorUsesPrediction
    && !calculatorDiseaseLoadError
    && calculatorDiseaseDetails?.id !== calculatorDiseaseId
  );
  const calculatorCropOptions = Array.from(new Set([
    ...calculatorCrops.map((crop) => crop.name),
    ...(calculatorPredictionCrop ? [calculatorPredictionCrop] : []),
  ]));
  const calculatorDiseaseOptions = calculatorDiseases.filter((disease) => disease.crop_name === activeCalculatorCrop);
  if (result?.disease.id && calculatorPredictionCrop === activeCalculatorCrop
    && !calculatorDiseaseOptions.some((disease) => disease.id === result.disease.id)) {
    calculatorDiseaseOptions.unshift({
      id: result.disease.id,
      name: result.disease.name,
      crop_name: result.disease.crop_name,
    });
  }
  const directoryRows = calculatorCrops.map((crop) => ({
    crop,
    diseases: calculatorDiseases.filter((disease) => disease.crop_name === crop.name),
  })).filter(({ crop, diseases }) => {
    const matchesCrop = !directoryCrop || crop.name === directoryCrop;
    const query = directorySearch.trim().toLocaleLowerCase();
    const searchableText = [crop.name, getLocalizedDisplayName(crop.name, language), ...diseases.flatMap((disease) => [disease.name, getLocalizedDisplayName(disease.name, language)])].join(" ").toLocaleLowerCase();
    const matchesSearch = !query || searchableText.includes(query);
    return matchesCrop && matchesSearch;
  });

  const displayedRates = useMemo(
    () => calculatorUsesPrediction && (result?.is_healthy || result?.is_uncertain)
      ? []
      : getCalculableRates(calculatorContext?.treatments, calculatorContext?.id ?? null),
    [calculatorContext, calculatorUsesPrediction, result]
  );
  const modeRates = useMemo(
    () => getRatesForMode(displayedRates, calculatorMode),
    [displayedRates, calculatorMode]
  );

  const selectedRate = useMemo(
    () =>
      modeRates.find((option) => option.rateId === selectedRateId) ??
      modeRates[0] ??
      null,
    [modeRates, selectedRateId]
  );

  const quantityValidation = validateQuantityInput(calculatorQuantity, calculatorMode);
  const areaSquareFeet = getAreaSquareFeet(calculatorQuantity, calculatorMode);
  const treatmentCalculation = calculateTreatmentQuantity(calculatorQuantity, calculatorMode, selectedRate);
  const selectedTreatment = calculatorContext?.treatments.find(
    (treatment) => treatment.id === selectedRate?.treatmentId
  );

  const hasValidCalculation =
    treatmentCalculation.error === null &&
    treatmentCalculation.total !== null;

  const findPendingBotMessageIndex = (
    currentMessages: { sender: "bot" | "user"; text: string }[],
    placeholderText: string
  ) => {
    const pendingPlaceholders = new Set([
      "Thinking...",
      "சிந்திக்கிறது...",
      placeholderText,
    ]);

    return currentMessages.findLastIndex(
      (item) => item.sender === "bot" && pendingPlaceholders.has(item.text)
    );
  };

  const speakChatResponse = (text: string, responseLanguage: Language = language) => {
    setLastSpokenText(text);
    setLastSpokenLanguage(responseLanguage);
    if (voiceMuted || !speechSynthesisSupported || typeof window === "undefined") return;
    const synth = window.speechSynthesis;
    speechGenerationRef.current += 1;
    const generation = speechGenerationRef.current;
    synth.cancel();
    const languageTag = responseLanguage === "ta" ? "ta-IN" : "en-IN";
    const compatibleVoice = speechVoices.find((voice) => voice.lang.toLowerCase() === languageTag.toLowerCase())
      ?? speechVoices.find((voice) => voice.lang.toLowerCase().startsWith(`${responseLanguage}-`));
    if (responseLanguage === "ta" && !compatibleVoice) {
      setVoiceState("idle");
      setVoicePaused(false);
      setVoiceError(t.voiceLanguageUnavailable);
      return;
    }
    setVoiceError("");
    const pieces = text.match(/[^.!?।\n]+[.!?।\n]*/gu) ?? [text];
    const chunks = pieces.flatMap((piece) => {
      const words = piece.trim().split(/\s+/u);
      const parts: string[] = [];
      let line = "";
      for (const word of words) {
        if (line && `${line} ${word}`.length > 220) { parts.push(line); line = ""; }
        line = line ? `${line} ${word}` : word;
      }
      if (line) parts.push(line);
      return parts;
    }).filter(Boolean);
    const speakNext = () => {
      if (generation !== speechGenerationRef.current) return;
      const chunk = chunks.shift();
      if (!chunk) {
        setVoiceState("idle");
        setVoicePaused(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = languageTag;
      if (compatibleVoice) utterance.voice = compatibleVoice;
      utterance.rate = responseLanguage === "ta" ? 0.92 : 1;
      utterance.onstart = () => { if (generation === speechGenerationRef.current) { setVoiceState("speaking"); setVoicePaused(false); } };
      utterance.onend = () => { if (generation === speechGenerationRef.current) speakNext(); };
      utterance.onerror = () => {
        if (generation !== speechGenerationRef.current) return;
        setVoiceState("idle");
        setVoicePaused(false);
        setVoiceError(t.voiceSpeechError);
      };
      voiceUtteranceRef.current = utterance;
      synth.speak(utterance);
    };
    speakNext();
  };

  const sendChatMessage = async (messageOverride?: string) => {
    const message = (messageOverride ?? chatMessage).trim();
    const responseLanguage = language;

    if (!message || chatLoading) {
      return;
    }
    setChatRetryMessage("");

    setMessages((current) => [
      ...current,
      {
        sender: "user",
        text: message,
        createdAt: currentTimestamp(),
      },
      {
        sender: "bot",
        text: t.chatThinking,
        createdAt: currentTimestamp(),
      },
    ]);

    setChatMessage("");
    setChatLoading(true);

    const startedAt = currentTimestamp();
    if (language === "ta") {
      console.log("[chat:ta] request-start", {
        message: message.slice(0, 120),
        disease: result?.disease?.name || null,
        startedAt,
      });
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message,
          crop: result?.disease.crop_name || undefined,
          disease: result?.disease.name || undefined,
          confidence: result?.confidence ?? undefined,
          disease_id: result?.disease.id ?? undefined,
          diagnosis_accepted: result?.diagnosis_accepted ?? undefined,
          language: responseLanguage,
        }),
      });

      const data = await response.json();

      if (language === "ta") {
        console.log("[chat:ta] response", {
          status: response.status,
          elapsedMs: currentTimestamp() - startedAt,
          responseLength: data?.response?.length || 0,
        });
      }

      if (!response.ok) {
        throw new Error(data.detail || "Unable to get a grounded response.");
      }

      setMessages((current) => {
        const updated = [...current];
        const botIndex = findPendingBotMessageIndex(updated, t.chatThinking);

        if (botIndex >= 0) {
          updated[botIndex] = {
            sender: "bot",
            text: data.response || "I could not return a response.",
            createdAt: currentTimestamp(),
            sources: Array.isArray(data.sources) ? data.sources.filter(isTrustedChatSource) : [],
          };
        }

        return updated;
      });
      speakChatResponse(data.response || "I could not return a response.", responseLanguage);
    } catch (err) {
      console.error(err);

      if (language === "ta") {
        console.log("[chat:ta] error", {
          elapsedMs: currentTimestamp() - startedAt,
        });
      }

      setMessages((current) => {
        const updated = [...current];
        const botIndex = findPendingBotMessageIndex(updated, t.chatThinking);

        if (botIndex >= 0) {
          updated[botIndex] = {
            sender: "bot",
            text: t.chatFailed,
            createdAt: currentTimestamp(),
          };
        }

        return updated;
      });
      setChatRetryMessage(message);
    } finally {
      setChatLoading(false);
    }
  };

  const startVoiceInput = () => {
    if (voiceState === "listening") {
      voiceRecognitionRef.current?.stop();
      setVoiceState("idle");
      return;
    }
    if (!voiceSupported) {
      setVoiceError(t.voiceUnsupported);
      return;
    }
    const speechWindow = window as VoiceWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError(t.voiceUnsupported);
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.lang = language === "ta" ? "ta-IN" : "en-IN";
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const transcript = Array.from(event.results).slice(event.resultIndex).map((result) => result[0]?.transcript ?? "").join(" ").trim();
        if (!transcript) return;
        setChatMessage(transcript);
        const finalResult = Array.from(event.results).some((result) => result.isFinal);
        if (finalResult) {
          recognition.stop();
          void sendChatMessage(transcript);
        }
      };
      recognition.onerror = (event) => {
        setVoiceState("idle");
        setVoiceError(event.error === "not-allowed" || event.error === "service-not-allowed" ? t.voicePermissionError : t.voiceError);
      };
      recognition.onend = () => setVoiceState((current) => current === "listening" ? "idle" : current);
      voiceRecognitionRef.current = recognition;
      setVoiceError("");
      setVoiceState("listening");
      recognition.start();
    } catch {
      setVoiceState("idle");
      setVoiceError(t.voiceError);
    }
  };

  const stopVoice = () => {
    voiceRecognitionRef.current?.stop();
    speechGenerationRef.current += 1;
    window.speechSynthesis?.cancel();
    setVoiceState("idle");
    setVoicePaused(false);
  };

  const toggleVoiceMute = () => {
    setVoiceMuted((muted) => {
      const nextMuted = !muted;
      if (nextMuted) {
        speechGenerationRef.current += 1;
        window.speechSynthesis?.cancel();
        setVoiceState("idle");
        setVoicePaused(false);
      }
      return nextMuted;
    });
  };

  const toggleSpeechPause = () => {
    if (!speechSynthesisSupported) return;
    if (voicePaused) window.speechSynthesis.resume();
    else window.speechSynthesis.pause();
    setVoicePaused((paused) => !paused);
  };

  const clearChatConversation = () => {
    if (!window.confirm(t.chatClearConfirm)) return;
    stopVoice();
    setMessages([{ sender: "bot", text: t.welcomeBot, createdAt: currentTimestamp() }]);
    setChatRetryMessage("");
    try {
      if (anonymousUserId) localStorage.removeItem(`plant-guard-chat-v1:${anonymousUserId}`);
    } catch {
      // Clearing in-memory conversation still succeeds if browser storage is unavailable.
    }
  };

  const diseaseData = result
    ? {
        plant: getLocalizedDisplayName(result.disease.crop_name, language),
        disease: getLocalizedDisplayName(result.disease.name, language),
      }
    : null;

  const displayableDiseaseGuidance = result ? getDisplayableDiseaseGuidance(result) : null;
  const diseaseInfo: DatabaseDiseaseInfo = displayableDiseaseGuidance
    ? {
        about: displayableDiseaseGuidance.about,
        symptoms: displayableDiseaseGuidance.symptoms,
        causes: displayableDiseaseGuidance.causes,
        treatment: displayableDiseaseGuidance.treatments,
        prevention: displayableDiseaseGuidance.prevention,
      }
    : { about: null, symptoms: [], causes: [], treatment: [], prevention: [] };

  const noVerifiedGuidance = getGuidanceUnavailableMessage(language);
  const diagnosisDisclaimer = language === "ta"
    ? "இது ஒரு AI மாதிரி கணிப்பு மட்டுமே; உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல."
    : "This is an AI model prediction, not a confirmed diagnosis.";
  const directoryGuidance = directoryDetails ? getDisplayableDiseaseGuidance({
    disease: directoryDetails,
    symptoms: directoryDetails.symptoms,
    causes: directoryDetails.causes,
    treatments: directoryDetails.treatments,
    prevention: directoryDetails.prevention,
  }) : null;
  const viewedHistoryGuidance = viewedHistoryDetails && viewedHistory && viewedHistory.is_healthy !== true && viewedHistoryDetails.id === viewedHistory.disease_id
    ? getDisplayableDiseaseGuidance({
        disease: viewedHistoryDetails,
        symptoms: viewedHistoryDetails.symptoms,
        causes: viewedHistoryDetails.causes,
        treatments: viewedHistoryDetails.treatments,
        prevention: viewedHistoryDetails.prevention,
        diagnosis_accepted: viewedHistory.diagnosis_accepted === true,
        is_healthy: false,
        confidence_tier: viewedHistory.confidence_tier,
      })
    : null;

  const confidence = result
    ? Math.max(
        0,
        Math.min(Number(result.confidence), 100)
      )
    : 0;

  return (
    <main className="pg-app min-h-screen bg-slate-50 text-slate-800">

      {/* NAVBAR */}
      <Navbar
        brand={
          <button onClick={() => scrollToSection("home")} className="text-left" aria-label="Plant Guard AI home">
            <span className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-[var(--pg-brand-900)]">
              <Leaf size={22} strokeWidth={1.8} aria-hidden="true" />
              Plant Guard AI
            </span>
            <span className="block pl-7 text-xs font-medium text-[var(--pg-ink-muted)]">{t.plantHealthAssistant}</span>
          </button>
        }
        links={[
          { label: t.navHome, onClick: () => scrollToSection("home") },
          { label: t.navDetect, onClick: () => scrollToSection("analyzer") },
          { label: t.navHow, onClick: () => scrollToSection("how-it-works") },
          { label: t.navLibrary, onClick: () => scrollToSection("library") },
          { label: t.navHistory, onClick: () => scrollToSection("history") },
          { label: t.navAbout, onClick: () => scrollToSection("about") },
        ]}
        actions={
          <>
            <label className="pg-desktop-language items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm">
              <span className="text-xs uppercase tracking-wide text-slate-400">{t.languageLabel}</span>

              <select
                value={language}
                onChange={(event) => handleLanguageChange(event.target.value as Language)}
                className="bg-transparent font-semibold text-slate-700 outline-none"
                aria-label="Select website language"
              >
                <option value="en">{t.english}</option>
                <option value="ta">{t.tamil}</option>
              </select>
            </label>

            <label className="pg-mobile-language">
              <span className="sr-only">{t.languageLabel}</span>
              <select
                value={language}
                onChange={(event) => handleLanguageChange(event.target.value as Language)}
                aria-label="Select website language"
              >
                <option value="en">{t.english}</option>
                <option value="ta">{t.tamil}</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => saveTheme(theme === "dark" ? "light" : "dark")}
              className="inline-flex min-h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-green-50"
              aria-label={theme === "dark" ? t.themeLight : t.themeDark}
              title={theme === "dark" ? t.themeLight : t.themeDark}
            >
              {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>

            <div className="relative">
              <button
                onClick={async () => {
                  const nextState = !notificationsOpen;
                  setNotificationsOpen(nextState);

                  if (nextState && !notificationsLoading) {
                    await fetchNotifications();
                  }
                }}
                className="pg-notification-button relative inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-green-50"
                aria-label={t.notifications}
              >
                <Bell size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{t.notifications}</span>

                {notificationCount > 0 && (
                  <span className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {notificationCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="pg-notification-panel fixed inset-x-3 bottom-20 top-auto z-[70] max-h-[min(75vh,36rem)] w-auto overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-14 sm:max-h-none sm:w-80">

                  <div className="flex items-center justify-between border-b p-4">
                    <div>
                      <h3 className="font-bold text-slate-800">
                        {t.notifications}
                      </h3>

                      <p className="text-xs text-slate-500">
                        {t.notificationsSubtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-700" aria-label={`${notificationCount} unread notifications`}>
                        {notificationCount}
                      </span>
                      {notificationCount > 0 && <button type="button" onClick={() => void markAllNotificationsRead()} disabled={notificationActionBusy} className="text-[11px] font-semibold text-green-800 disabled:opacity-50">{t.notificationsMarkAllRead}</button>}
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto p-2">
                    {notificationsLoading && (
                      <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
                        {t.notificationsLoading}
                      </div>
                    )}

                    {!notificationsLoading && notificationsError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        {notificationsError}
                      </div>
                    )}

                    {notificationsActionError && <p role="alert" className="m-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{notificationsActionError}</p>}

                    {!notificationsLoading && !notificationsError && notifications.length === 0 && (
                      <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
                        {t.notificationsEmpty}
                      </div>
                    )}

                    {!notificationsLoading && !notificationsError && notifications.length > 0 && notifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={"flex w-full gap-3 rounded-xl p-3 text-left transition " + (notification.is_read ? "" : "bg-green-50")}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800">
                            {notification.title}
                          </p>

                          <p className="text-xs text-slate-500">
                            {notification.message}
                          </p>
                          {notification.created_at && (
                            <p className="mt-1 text-[11px] text-slate-400">
                              {new Date(notification.created_at).toLocaleString(language === "ta" ? "ta-IN" : "en-US")}
                            </p>
                          )}
                          <div className="mt-2 flex gap-3">
                            {notification.prediction_id && <button type="button" onClick={() => { setViewedHistory(history.find((item) => item.id === notification.prediction_id) ?? null); setNotificationsOpen(false); scrollToSection("history"); }} className="text-xs font-semibold text-green-800">{t.historyView}</button>}
                            {!notification.is_read && <button type="button" disabled={notificationActionBusy} onClick={() => void markNotificationRead(notification.id)} className="text-xs font-semibold text-slate-600 disabled:opacity-50">{t.notificationsMarkRead}</button>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t bg-slate-50 p-3 text-center">
                    {notifications.length > 0 && <button type="button" onClick={() => void clearAllNotifications()} disabled={notificationActionBusy} className="mr-4 text-xs font-semibold text-red-700 disabled:opacity-50">{t.notificationsClearAll}</button>}
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs font-semibold text-green-700"
                    >
                      {t.notificationsClose}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        }
      />

      <section id="home" className="pg-hero scroll-mt-24">
        <div className="pg-hero-inner">
          <div className="pg-hero-copy">
            <div className="pg-hero-kicker">
              <span className="pg-hero-kicker-dot" aria-hidden="true" />
              <span>{t.heroBadge}</span>
            </div>
            <h1>{t.heroMain}</h1>
            <p className="pg-hero-subtitle">{t.heroSubtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={() => scrollToSection("analyzer")}>{t.heroCTA}</Button>
              <Button variant="secondary" onClick={() => scrollToSection("how-it-works")}>{t.heroSecondary}</Button>
            </div>
            <div className="pg-hero-points" aria-label={t.guidanceAvailabilityNote}>
              <span><i aria-hidden="true" />{t.heroBenefitScreen}</span>
              <span><i aria-hidden="true" />{t.heroBenefitGuidance}</span>
              <span><i aria-hidden="true" />{t.heroBenefitHistory}</span>
            </div>
          </div>
          <div className="pg-hero-plant-scene" aria-hidden="true">
            <div className="pg-hero-sunlight" />
            <svg className="pg-hero-plant" viewBox="0 0 560 620" role="presentation" focusable="false">
              <defs>
                <linearGradient id="pg-stem" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#416b3f"/><stop offset=".5" stopColor="#79a64e"/><stop offset="1" stopColor="#b3c974"/></linearGradient>
                <linearGradient id="pg-leaf-light" x1="0" y1="1" x2=".9" y2="0"><stop stopColor="#397345"/><stop offset=".48" stopColor="#69a650"/><stop offset="1" stopColor="#b6cf73"/></linearGradient>
                <linearGradient id="pg-leaf-shade" x1=".1" y1="1" x2=".9" y2="0"><stop stopColor="#315d3b"/><stop offset=".58" stopColor="#568949"/><stop offset="1" stopColor="#9bbd61"/></linearGradient>
                <radialGradient id="pg-soil" cx="50%" cy="25%"><stop stopColor="#846044"/><stop offset=".48" stopColor="#62452f"/><stop offset="1" stopColor="#423426"/></radialGradient>
                <filter id="pg-leaf-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="7"/><feOffset dy="8"/><feComponentTransfer><feFuncA type="linear" slope=".2"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
              </defs>
              <ellipse className="pg-hero-soil-shadow" cx="282" cy="527" rx="220" ry="44" />
              <g className="pg-hero-soil">
                <path d="M34 501 C97 467 160 483 218 493 C286 506 370 473 434 485 C476 493 510 502 530 519 C474 543 405 551 331 548 C231 545 111 554 48 533Z" fill="url(#pg-soil)"/>
                <path d="M38 502 C132 475 181 499 245 504 C329 511 412 480 524 506" fill="none" stroke="#a07a51" strokeWidth="5" strokeLinecap="round" opacity=".62"/>
                <g className="pg-soil-grain" fill="#c49a69" opacity=".5"><circle cx="92" cy="516" r="3"/><circle cx="146" cy="505" r="2"/><circle cx="192" cy="526" r="3"/><circle cx="371" cy="515" r="2.5"/><circle cx="422" cy="500" r="3"/><circle cx="473" cy="523" r="2"/><circle cx="293" cy="533" r="2"/></g>
              </g>
              <g className="pg-hero-sprout">
                <path className="pg-hero-stem" d="M281 510 C280 450 289 394 278 334 C269 284 265 236 284 174" fill="none" stroke="url(#pg-stem)" strokeWidth="13" strokeLinecap="round" pathLength="1"/>
                <g className="pg-hero-leaf pg-hero-leaf--lower-left" filter="url(#pg-leaf-shadow)"><path d="M279 426 C223 416 172 380 157 327 C210 322 264 352 279 426Z" fill="url(#pg-leaf-shade)"/><path d="M275 421 C236 394 202 363 167 335" fill="none" stroke="#bbcf89" strokeWidth="3" opacity=".78"/><path d="M236 390 L224 361 M253 403 L245 374 M213 373 L193 368" fill="none" stroke="#b4c97b" strokeWidth="1.5" opacity=".58"/></g>
                <g className="pg-hero-leaf pg-hero-leaf--lower-right" filter="url(#pg-leaf-shadow)"><path d="M283 460 C332 429 382 424 422 449 C392 492 336 508 283 460Z" fill="url(#pg-leaf-light)"/><path d="M290 462 C336 459 375 454 414 450" fill="none" stroke="#d2df9c" strokeWidth="3" opacity=".72"/><path d="M329 459 L345 439 M355 456 L372 442 M379 453 L391 443" fill="none" stroke="#c6d68e" strokeWidth="1.5" opacity=".58"/></g>
                <g className="pg-hero-leaf pg-hero-leaf--upper-left" filter="url(#pg-leaf-shadow)"><path d="M277 342 C224 325 195 289 194 244 C242 246 275 280 277 342Z" fill="url(#pg-leaf-light)"/><path d="M274 337 C245 304 222 278 201 250" fill="none" stroke="#d0df9a" strokeWidth="3" opacity=".75"/><path d="M249 308 L247 280 M263 323 L267 297 M232 291 L216 289" fill="none" stroke="#c2d68a" strokeWidth="1.5" opacity=".6"/></g>
                <g className="pg-hero-leaf pg-hero-leaf--upper-right" filter="url(#pg-leaf-shadow)"><path d="M281 294 C315 244 365 219 410 231 C393 280 346 311 281 294Z" fill="url(#pg-leaf-shade)"/><path d="M287 291 C329 269 367 246 405 234" fill="none" stroke="#c6d88d" strokeWidth="3" opacity=".74"/><path d="M330 270 L326 244 M350 259 L350 236 M371 249 L378 233" fill="none" stroke="#bfd184" strokeWidth="1.5" opacity=".58"/></g>
                <g className="pg-hero-leaf pg-hero-leaf--crown" filter="url(#pg-leaf-shadow)"><path d="M284 190 C254 150 254 106 280 70 C309 108 311 152 284 190Z" fill="url(#pg-leaf-light)"/><path d="M284 183 C282 145 281 113 280 78" fill="none" stroke="#e0e9ae" strokeWidth="3" opacity=".8"/><path d="M282 148 L268 127 M283 132 L296 112 M281 111 L270 96" fill="none" stroke="#d2df9c" strokeWidth="1.5" opacity=".62"/></g>
              </g>
            </svg>
            <div className="pg-hero-scene-wordmark"><Leaf size={21} strokeWidth={1.7} /><span>Plant Guard <i>AI</i></span></div>
          </div>
        </div>
      </section>

      {/* ANALYZER */}
      <section
        id="analyzer"
        className="pg-analyzer scroll-mt-24 px-5 py-20 lg:py-24"
      >
        <div className="mx-auto max-w-6xl">

          <div className="mx-auto max-w-3xl text-center">
            <span className="text-sm font-bold uppercase tracking-widest text-green-700">
              {t.diseaseDetection}
            </span>

            <h2 className="mt-3 text-4xl font-black text-slate-900">
              {t.analyzePlantTitle}
            </h2>

            <p className="mt-4 text-lg text-slate-600">
              {t.analyzePlantSubtitle}
            </p>
          </div>

          <div className="pg-upload-workspace mt-12 rounded-[2rem] border border-slate-200 bg-white p-5 shadow-xl md:p-8">

            {/* UPLOAD CARD */}
            <div
              className={`pg-dropzone rounded-[1.5rem] border-2 border-dashed p-8 text-center transition-colors md:p-12 ${isDraggingFile ? "border-green-600 bg-green-100" : "border-green-200 bg-gradient-to-br from-green-50 to-emerald-50"}`}
              onDragOver={(event) => { event.preventDefault(); setIsDraggingFile(true); }}
              onDragLeave={(event) => { if (event.currentTarget === event.target) setIsDraggingFile(false); }}
              onDrop={(event) => { event.preventDefault(); setIsDraggingFile(false); handleSelectedFile(event.dataTransfer.files?.[0]); }}
            >

              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-white text-[var(--pg-brand-800)] shadow-md">
                <ImagePlus size={34} strokeWidth={1.7} aria-hidden="true" />
              </div>

              <h3 className="mt-6 text-2xl font-black text-slate-900">
                {t.uploadLabel}
              </h3>

              <p className="mx-auto mt-3 max-w-lg text-slate-500">
                {t.selectFilePrompt}
              </p>
              <p className="mt-2 text-sm text-slate-500">{t.dropImage}</p>

              {predictionCrops.length > 0 && (
                <div className="mx-auto mt-5 max-w-md text-left">
                  <label htmlFor="prediction-crop" className="mb-2 block text-sm font-bold text-slate-700">{t.predictionCropLabel}</label>
                  <select id="prediction-crop" value={selectedPredictionCrop} onChange={(event) => setSelectedPredictionCrop(event.target.value)} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-800">
                    <option value="" disabled hidden>{t.predictionCropAuto}</option>
                    {predictionCrops.map((crop) => <option key={crop.name} value={crop.name}>{getLocalizedDisplayName(crop.name, language)}</option>)}
                  </select>
                  <p className="mt-2 text-xs leading-5 text-slate-500">{t.predictionCropHelp}</p>
                </div>
              )}

              <div className="mt-7 flex flex-wrap justify-center gap-3">
              <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl bg-green-700 px-6 py-3 font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-green-800 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green-700">
                <Upload size={18} strokeWidth={1.8} aria-hidden="true" />
                {t.chooseImage}

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <button type="button" onClick={openCamera} className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-green-200 bg-white px-6 py-3 font-bold text-green-900 shadow-sm transition hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700">
                <Camera size={18} strokeWidth={1.8} aria-hidden="true" />
                {t.takePhoto}
              </button>
              </div>

              <p className="mt-4 text-xs text-slate-400">
                {t.supportedFormats}
              </p>

              {selectedFile && (
                <div className="mx-auto mt-6 max-w-md rounded-2xl bg-white p-4 text-left shadow-sm">
                  <p className="text-xs font-medium text-slate-400">
                    {t.selectedImage}
                  </p>

                  <p className="mt-1 truncate font-semibold text-green-700">
                    {selectedFile.name}
                  </p>
                </div>
              )}

            </div>

            {/* PREVIEW */}
            {preview && (
              <div ref={previewSectionRef} className="mt-10 scroll-mt-24">

                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide text-green-700">
                      {language === "ta" ? "முன்னோட்டம்" : "Preview"}
                    </p>

                    <h3 className="mt-1 text-2xl font-black">
                      {t.plantImagePreview}
                    </h3>
                  </div>

                  <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
                    {t.ready}
                  </span>
                </div>

                <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-50">
                  <Image
                    src={preview}
                    alt={language === "ta" ? "தேர்ந்தெடுக்கப்பட்ட தாவர இலை" : "Selected plant leaf"}
                    width={1000}
                    height={700}
                    unoptimized
                    className="mx-auto max-h-[500px] w-full object-contain"
                    onLoad={(event) => {
                      const image = event.currentTarget;
                      if (image.naturalWidth < 32 || image.naturalHeight < 32) {
                        pendingPreviewScrollRef.current = false;
                        setSelectedFile(null);
                        setPreview(null);
                        setError(t.imageTooSmall);
                        return;
                      }
                      if (image.naturalWidth * image.naturalHeight > 40_000_000) {
                        pendingPreviewScrollRef.current = false;
                        setSelectedFile(null);
                        setPreview(null);
                        setError(t.imageTooLarge);
                        return;
                      }
                      if (pendingPreviewScrollRef.current) {
                        pendingPreviewScrollRef.current = false;
                        scrollIntoView(previewSectionRef.current);
                      }
                    }}
                    onError={() => {
                      pendingPreviewScrollRef.current = false;
                      setSelectedFile(null);
                      setPreview(null);
                      setError(t.unreadableImage);
                    }}
                  />
                </div>

                <div className="mt-6 flex flex-wrap justify-center gap-3">

                  <button
                    onClick={analyzePlant}
                    disabled={loading}
                    className="rounded-2xl bg-green-700 px-8 py-4 font-bold text-white shadow-lg transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? <LoaderCircle className="animate-spin" size={18} aria-hidden="true" /> : <Activity size={18} aria-hidden="true" />}
                    {loading ? t.aiAnalysis : t.analyzePlant}
                  </button>

                  <button
                    onClick={resetAnalysis}
                    disabled={loading}
                    className="rounded-2xl border border-slate-300 bg-white px-7 py-4 font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    {t.chooseAnother}
                  </button>

                </div>

              </div>
            )}

            {/* ERROR */}
            {error && (
              <div
                ref={errorMessageRef}
                tabIndex={-1}
                role="alert"
                className="mt-8 scroll-mt-24 rounded-2xl border border-red-200 bg-red-50 p-5 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                <div className="flex gap-3">
                  <CircleAlert size={21} className="shrink-0 text-red-700" aria-hidden="true" />
                  <div>
                    <h3 className="font-bold text-red-800">
                      {language === "ta" ? "பகுப்பாய்வு தோல்வியடைந்தது" : "Analysis failed"}
                    </h3>

                    <p className="mt-1 text-sm text-red-700">
                      {error}
                    </p>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>
      </section>

      {/* RESULT */}
      {result && !hasAcceptedDiseasePrediction && !hasDisplayablePrediction && (
        <section id="result" ref={resultSectionRef} className="pg-result-panel scroll-mt-24 bg-slate-100 px-5 py-16" role="status" aria-live="polite">
          <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg md:p-12">
            <CircleAlert size={32} className="mx-auto text-amber-600" aria-hidden="true" />
            <h2 className="mt-4 text-3xl font-black text-slate-900">
              {hasDisplayablePrediction
                ? `${getLocalizedDisplayName(result.disease.crop_name || result.top_predictions?.[0]?.crop || "", language)} – ${getCropDiseaseLabel(getLocalizedDisplayName(result.disease.crop_name || result.top_predictions?.[0]?.crop || "", language), getLocalizedDisplayName(result.disease.name || result.top_predictions?.[0]?.condition || result.prediction, language))}`
                : t.unableIdentify}
            </h2>
            {hasDisplayablePrediction ? <p className="mt-3 text-sm font-bold uppercase tracking-wide text-amber-800">{t.predictionCandidate}</p> : null}
            <p className="mt-4 text-base leading-7 text-slate-600">
              {hasDisplayablePrediction
                ? (modelScoreBand === "LOW_MODEL_SCORE" || modelScoreBand === "VERY_LOW_MODEL_SCORE"
                  ? t.lowPredictionWarning
                  : result.uncertainty_warning || t.scoreDisclaimer)
                : result.uncertainty_warning || t.unableIdentify}
            </p>
            {hasDisplayablePrediction && <p className="mt-4 text-lg font-extrabold text-slate-900">{t.modelConfidence}: {confidence.toFixed(2)}%{modelScoreBandLabel ? ` · ${modelScoreBandLabel}` : ""}</p>}
            <p className="mt-3 text-sm text-slate-500">{t.scoreDisclaimer}</p>
            <p className="mt-4 text-sm text-slate-500">{diagnosisDisclaimer}</p>
            <button type="button" onClick={resetAnalysis} className="mt-7 rounded-xl border border-green-700 bg-white px-6 py-3 font-bold text-green-800 hover:bg-green-50">{t.analyzeAnotherPlant}</button>
          </div>
        </section>
      )}

      {result && diseaseData && hasDisplayablePrediction && (
        <section
          id="result"
          ref={resultSectionRef}
          className="pg-result-panel scroll-mt-24 bg-slate-100 px-5 py-20"
        >
          <div className="mx-auto max-w-6xl">

            <div className="mx-auto max-w-3xl text-center">
              <span className="text-sm font-bold uppercase tracking-widest text-green-700">
                {t.modelLabel}
              </span>

              <h2 className="mt-3 text-4xl font-black text-slate-900">
                {t.plantAnalysisComplete}
              </h2>

              <p className="mt-3 text-slate-600">
                {t.predictionSummary}
              </p>
            </div>

            {/* MAIN RESULT */}
            <div className="pg-result-card mt-12 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-xl">

              <div className="bg-gradient-to-br from-green-700 to-emerald-600 p-8 text-center text-white md:p-12">

                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-white">
                  <Leaf size={30} strokeWidth={1.7} aria-hidden="true" />
                </div>

                <p className="mt-5 text-sm font-bold uppercase tracking-widest text-green-100">
                  {t.detectedCondition}
                </p>

                <h2 className="mt-2 text-4xl font-black md:text-5xl">
                  {diseaseData.plant} – {getCropDiseaseLabel(diseaseData.plant, diseaseData.disease)}
                </h2>

                <p className="mt-4 text-lg text-green-50">{diagnosisDisclaimer}</p>

              </div>

              <div className="p-6 md:p-10">

                {/* CONFIDENCE */}
                <div className="rounded-2xl bg-slate-50 p-6">

                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-500">
                        {t.modelConfidence.toUpperCase()}
                      </p>

                      <p className="mt-1 text-3xl font-black text-slate-900">
                        {confidence.toFixed(2)}%
                      </p>
                      {modelScoreBandLabel && <p className="mt-1 text-sm font-bold text-slate-700">{modelScoreBandLabel}</p>}
                    </div>
                    <Info size={25} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  </div>

                  <div className="mt-5 h-4 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-700"
                      style={{
                        width:
                          Math.min(confidence, 100) + "%",
                      }}
                    />
                  </div>

                  <div className="mt-3 text-sm text-slate-600">
                    <p>{result.crop_masked ? t.selectedCropScoreNote : (result.uncertainty_warning || (result.is_uncertain ? t.uncertainResultNote : (language === "ta"
                      ? "இந்த மதிப்பெண் அளவுத்திருத்தம் செய்யப்பட்ட நிகழ்தகவு அல்ல. முடிவை அறிகுறிகளுடன் ஒப்பிட்டு சரிபார்க்கவும்."
                      : "This score is not a calibrated probability. Check the result against visible symptoms.")))}</p>
                  {result.status && (
                    <p className="mt-2 text-sm font-bold text-slate-800" role="status">{result.status}</p>
                  )}
                  {result.is_single_class_crop && result.single_class_disclaimer && (
                    <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900" role="note">
                      {result.single_class_disclaimer}
                    </p>
                  )}
                  </div>
                  {result.history_warning && (
                    <p className="mt-2 text-sm text-amber-700">{result.history_warning}</p>
                  )}

                </div>

                <p className="mt-4 text-sm font-medium text-amber-800" role="note">
                  {t.fieldAccuracyNotice}
                </p>

                {/* EXPLANATION */}
                <div className="mt-6 rounded-2xl border border-green-100 bg-green-50 p-6">

                  <div className="flex gap-4">
                    <div>
                      <h3 className="text-xl font-black text-green-900">
                        {t.whatDoesThisMean}
                      </h3>

                      <p className="mt-2 leading-7 text-green-900/70">
                        {diagnosisDisclaimer}
                      </p>
                    </div>
                  </div>

                </div>

              </div>

            </div>

            {result.diagnosis_accepted === false && (
              <div role="note" className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm font-medium leading-6 text-amber-950">
                {language === "ta"
                  ? `கீழே உள்ள சரிபார்க்கப்பட்ட விவரங்கள் ${diseaseData.disease} என்ற உறுதிப்படுத்தப்படாத மாதிரி வேட்பாளருக்கானவை. சிகிச்சைக்கு முன் நோயை உறுதிப்படுத்தவும். பூச்சிக்கொல்லி மற்றும் அளவு வழிகாட்டல் வழங்கப்படாது.`
                  : `The verified details below describe only the unconfirmed model candidate, ${diseaseData.disease}. Confirm the disease before treatment. Pesticide instructions and rates are withheld.`}
              </div>
            )}
            {!diseaseInfo.about && diseaseInfo.symptoms.length === 0 && diseaseInfo.causes.length === 0 && diseaseInfo.treatment.length === 0 && diseaseInfo.prevention.length === 0 && (
              <div role="status" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950">
                {result.knowledge_status === "unavailable"
                  ? (language === "ta" ? "கணிப்பு முடிந்தது; அறிவுத் தரவுத்தளத்தை இப்போது அணுக முடியவில்லை. சரிபார்க்கப்பட்ட பயிர் வழிகாட்டல் காட்டப்படவில்லை." : "Prediction completed, but the knowledge service is temporarily unavailable. Verified crop guidance is not shown.")
                  : result.diagnosis_accepted === false
                    ? (result.uncertainty_warning || diagnosisDisclaimer)
                    : noVerifiedGuidance}
              </div>
            )}
            <div className="mt-8 grid gap-6 md:grid-cols-2">

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-md">
                <div className="flex items-center gap-3">
                  <BookOpen size={22} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  <h3 className="text-xl font-black">
                    {t.aboutCondition}
                  </h3>
                </div>

                {diseaseInfo.about ? <p className="mt-5 leading-7 text-slate-600">{diseaseInfo.about}</p> : <p className="mt-5 text-sm text-slate-500">{noVerifiedGuidance}</p>}
                {diseaseInfo.about && <SourceCitation source={result.disease.source} language={language} />}
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-md">
                <div className="flex items-center gap-3">
                  <Search size={22} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  <h3 className="text-xl font-black">
                    {t.commonSymptoms}
                  </h3>
                </div>

                <ul className="mt-5 space-y-3">
                  {diseaseInfo.symptoms.length > 0 ? diseaseInfo.symptoms.map(
                    (symptom, index) => (
                      <li
                        key={index}
                        className="flex gap-3 text-slate-600"
                      >
                        <Check size={16} className="mt-1 shrink-0 text-green-600" aria-hidden="true" />

                        <div>
                          <strong>{symptom.name}</strong>
                          {symptom.description
                            ? ` — ${symptom.description}`
                            : ""}
                          <SourceCitation source={symptom.source} language={language} />
                        </div>
                      </li>
                    )
                  ) : <li className="text-sm text-slate-500">{noVerifiedGuidance}</li>}
                </ul>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-md">
                <div className="flex items-center gap-3">
                  <Dna size={22} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  <h3 className="text-xl font-black">
                    {t.possibleCauses}
                  </h3>
                </div>

                <ul className="mt-5 space-y-3">
                  {diseaseInfo.causes.length > 0 ? diseaseInfo.causes.map((cause) => (
                    <li key={cause.id} className="flex gap-3 text-slate-600">
                      <span className="mt-1 text-purple-600">•</span>
                      <div>
                        <strong>{cause.name}</strong>
                        {cause.description
                          ? ` — ${cause.description}`
                          : ""}
                        <SourceCitation source={cause.source} language={language} />
                      </div>
                    </li>
                  )) : <li className="text-sm text-slate-500">{noVerifiedGuidance}</li>}
                </ul>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-md">
                <div className="flex items-center gap-3">
                  <Stethoscope size={22} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  <h3 className="text-xl font-black">
                    {t.treatment}
                  </h3>
                </div>

                <div className="mt-5 space-y-5">
                  {diseaseInfo.treatment.map((treatment) => (
                    <div key={treatment.id} className="text-slate-600">
                      <p className="font-bold text-slate-800">
                        {treatment.name}
                        {treatment.type ? ` (${treatment.type})` : ""}
                      </p>

                      {treatment.description && (
                        <p className="mt-1">{treatment.description}</p>
                      )}

                      {treatment.instructions && (
                        <p className="mt-2 text-sm">
                          <strong>{language === "ta" ? "வழிமுறைகள்:" : "Instructions:"}</strong>{" "}
                          {treatment.instructions}
                        </p>
                      )}

                      {treatment.precautions && (
                        <p className="mt-1 text-sm">
                          <strong>{language === "ta" ? "ஜாக்கிரதைகள்:" : "Precautions:"}</strong>{" "}
                          {treatment.precautions}
                        </p>
                      )}
                      <SourceCitation source={treatment.source} language={language} />

                      {treatment.application_rates.length > 0 && (
                        <div className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">
                          <p className="font-bold text-orange-900">
                            {t.applicationRates}
                          </p>
                          <ul className="mt-2 space-y-2">
                            {treatment.application_rates.map((rate) => (
                              <li key={rate.id}>
                                <p><strong>{language === "ta" ? "பொருள் / கலவை:" : "Product / formulation:"}</strong> {rate.product_formulation}</p>
                                <p className="mt-1"><strong>{language === "ta" ? "பயன்பாட்டு அளவு:" : "Application rate:"}</strong> {rate.rate ?? "Not specified"} {rate.measurement_unit}{rate.basis ? ` (${rate.basis})` : ""}</p>
                                {rate.application_method && <p className="mt-1"><strong>{language === "ta" ? "முறை:" : "Method:"}</strong> {rate.application_method}</p>}
                                {rate.notes ? ` — ${rate.notes}` : ""}
                                <SourceCitation source={rate.source} language={language} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))}
                  {diseaseInfo.treatment.length === 0 && <p className="text-sm text-slate-500">{noVerifiedGuidance}</p>}

                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-md">
                <div className="flex items-center gap-3">
                  <ShieldCheck size={22} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  <h3 className="text-xl font-black">
                    {t.preventionTips}
                  </h3>
                </div>

                <ul className="mt-5 space-y-3">
                  {diseaseInfo.prevention.length > 0 ? diseaseInfo.prevention.map(
                    (item, index) => (
                      <li
                        key={index}
                        className="flex gap-3 text-slate-600"
                      >
                        <Check size={16} className="mt-1 shrink-0 text-green-600" aria-hidden="true" />

                        <div>
                          <strong>{item.title}</strong>
                          {item.description
                            ? ` — ${item.description}`
                            : ""}
                          <SourceCitation source={item.source} language={language} />
                        </div>
                      </li>
                    )
                  ) : <li className="text-sm text-slate-500">{noVerifiedGuidance}</li>}
                </ul>
              </div>

            </div>

            {hasAcceptedDiseasePrediction && <>
            {/* CALCULATOR */}
            <div className="mt-8 rounded-3xl border border-green-200 bg-gradient-to-br from-green-50 to-emerald-50 p-7 shadow-md md:p-9">

              <div className="text-center">
                <Calculator size={28} className="mx-auto text-[var(--pg-brand-700)]" aria-hidden="true" />
                <h3 className="mt-3 text-2xl font-black text-green-900">
                  {t.treatmentCalculator}
                </h3>

                <p className="mx-auto mt-2 max-w-2xl text-slate-600">
                  {language === "ta"
                    ? "இந்த நோய்க்கான விவசாய அறிவு தள பயன்பாட்டு வீதங்களைப் பயன்படுத்தி தேவையான சிகிச்சை அளவை மதிப்பிடுங்கள்."
                    : "Estimate the required treatment quantity using the disease-specific application rates from the agricultural knowledge base."}
                </p>
              </div>

              <div className="mx-auto mt-8 max-w-4xl">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <label htmlFor="quantity-mode" className="mb-2 block text-sm font-bold text-slate-700">
                    {t.quantityMode}
                  </label>
                  <select
                    id="quantity-mode"
                    value={calculatorMode}
                    onChange={(event) => {
                      setCalculatorMode(event.target.value as "acres" | "cents" | "hectares" | "plants");
                      setSelectedRateId(null);
                    }}
                    className="mb-5 w-full rounded-2xl border border-slate-300 bg-white px-5 py-4 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-100"
                  >
                    <option value="acres">{t.acres}</option>
                    <option value="cents">{t.cents}</option>
                    <option value="hectares">{t.hectares}</option>
                    <option value="plants">{t.numberOfPlants}</option>
                  </select>

                  <label htmlFor="affected-area" className="mb-3 block text-sm font-bold text-slate-700">
                    {t.affectedArea} ({calculatorModeLabel})
                  </label>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      id="affected-area"
                      type="text"
                      inputMode={calculatorMode === "plants" ? "numeric" : "decimal"}
                      autoComplete="off"
                      value={calculatorQuantity}
                      onChange={(event) => {
                        setCalculatorQuantity(event.target.value);
                        setCalculatorTouched(true);
                      }}
                      onBlur={() => setCalculatorTouched(true)}
                      placeholder={t.quantityPlaceholder}
                      aria-invalid={calculatorTouched && !quantityValidation.valid}
                      aria-describedby="affected-area-help affected-area-error"
                      className="w-full rounded-2xl border border-slate-300 bg-white px-5 py-4 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-100"
                    />

                    <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm font-bold text-slate-700">
                      {calculatorModeLabel}
                    </div>
                  </div>

                  <p id="affected-area-help" className="mt-2 text-xs text-slate-500">{t.quantityHelp}</p>
                  {areaSquareFeet !== null && (
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {t.convertedArea}: {formatCalculatedQuantity(areaSquareFeet)} sq ft
                    </p>
                  )}
                  {calculatorTouched && !quantityValidation.valid && (
                    <p id="affected-area-error" role="alert" className="mt-2 text-sm font-semibold text-red-700">
                      {quantityValidation.error === "empty"
                        ? t.quantityEmpty
                        : quantityValidation.error === "non_positive"
                          ? t.quantityPositive
                          : calculatorMode === "plants"
                            ? t.wholePlantCount
                            : t.areaInvalid}
                    </p>
                  )}
                </div>
              </div>

              <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-green-100 bg-white/80 p-5 text-sm text-slate-700">
                <p className="font-bold">{t.selectedContext}</p>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <label className="block font-semibold">
                    {t.selectCrop}
                    <select
                      value={calculatorUsesPrediction ? calculatorPredictionCrop : activeCalculatorCrop}
                      disabled={calculatorUsesPrediction}
                      onChange={(event) => {
                        const nextCrop = event.target.value;
                        const nextDisease = calculatorDiseases.find((disease) => disease.crop_name === nextCrop);
                        setCalculatorCrop(nextCrop);
                        setCalculatorDiseaseId(nextDisease?.id ?? (nextCrop === calculatorPredictionCrop ? result.disease.id : null));
                        setCalculatorDiseaseDetails(null);
                        setCalculatorDiseaseLoadError(false);
                        setSelectedRateId(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal outline-none focus:border-green-500 focus:ring-4 focus:ring-green-100"
                    >
                      {calculatorCropOptions.map((crop) => (
                        <option key={crop} value={crop}>{crop}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block font-semibold">
                    {t.selectDisease}
                    <select
                      value={calculatorUsesPrediction ? result.disease.id ?? "" : calculatorDiseaseId ?? ""}
                      disabled={calculatorUsesPrediction}
                      onChange={(event) => {
                        const nextDiseaseId = Number(event.target.value);
                        setCalculatorDiseaseId(Number.isInteger(nextDiseaseId) && nextDiseaseId > 0 ? nextDiseaseId : null);
                        setCalculatorDiseaseDetails(null);
                        setCalculatorDiseaseLoadError(false);
                        setSelectedRateId(null);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-normal outline-none focus:border-green-500 focus:ring-4 focus:ring-green-100"
                    >
                      <option value="">{calculatorDiseaseOptions.length === 0 ? t.noDiseasesForCrop : t.chooseDisease}</option>
                      {calculatorDiseaseOptions.map((disease) => (
                        <option key={disease.id} value={disease.id}>
                          {getLocalizedDisplayName(disease.name, language)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div><dt className="inline font-semibold">{t.cropLabel}: </dt><dd className="inline">{calculatorContext ? getLocalizedDisplayName(calculatorContext.crop_name, language) : activeCalculatorCrop || "—"}</dd></div>
                  <div><dt className="inline font-semibold">{t.diseaseLabel}: </dt><dd className="inline">{calculatorContext ? getLocalizedDisplayName(calculatorContext.name, language) : "—"}</dd></div>
                  {selectedRate?.treatmentName && (
                    <div className="sm:col-span-2"><dt className="inline font-semibold">{t.treatment}: </dt><dd className="inline">{getLocalizedDisplayName(selectedRate.treatmentName, language)}</dd></div>
                  )}
                </dl>
                {!calculatorContext && calculatorDiseaseId && (
                  <p role="status" className="mt-2 text-xs text-slate-500">{t.loadingDisease}</p>
                )}
                <p className="mt-3 text-xs leading-5 text-amber-800">
                  {calculatorUsesPrediction ? t.candidateCalculation : t.manualCalculation}
                </p>
              </div>

              {calculatorDiseaseLoadError ? (
                <div role="alert" className="mx-auto mt-6 max-w-4xl rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                  {t.diseaseLoadFailed}
                </div>
              ) : calculatorContextLoading ? (
                <div role="status" className="mx-auto mt-6 max-w-4xl rounded-2xl border border-slate-200 bg-white/80 p-5 text-sm text-slate-600">
                  {t.loadingDisease}
                </div>
              ) : displayedRates.length === 0 ? (
                <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-amber-200 bg-white/80 p-5 text-sm text-amber-950">
                  <p className="font-bold">{language === "ta" ? "கணக்கீடு கிடைக்கவில்லை" : "Calculation unavailable"}</p>
                  <p className="mt-1">{t.rateUnavailable}</p>
                </div>
              ) : modeRates.length === 0 ? (
                <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-amber-200 bg-white/80 p-5 text-sm text-amber-950">
                  <p className="font-bold">{language === "ta" ? "இந்த அளவு முறைக்கு வீதம் இல்லை" : "No compatible rate for this mode"}</p>
                  <p className="mt-1">{t.modeRateUnavailable}</p>
                </div>
              ) : (
                <>

                  <div className="mx-auto mt-8 max-w-4xl">
                    <p className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-600">
                      {t.treatment} / {t.rate}
                    </p>

                    <div className="grid gap-3 md:grid-cols-2">
                      {modeRates.map((option) => (
                        <button
                          key={option.rateId}
                          type="button"
                          onClick={() => setSelectedRateId(option.rateId)}
                          className={`rounded-2xl border p-4 text-left transition ${
                            selectedRate?.rateId === option.rateId
                              ? "border-green-500 bg-green-50 shadow-md"
                              : "border-slate-200 bg-white hover:border-green-300 hover:bg-green-50/50"
                          }`}
                        >
                          <div className="text-base font-black text-slate-900">
                            {option.productName}
                          </div>

                          <div className="mt-2 text-sm font-semibold text-green-700">
                            {option.rate} {option.measurementUnit}
                          </div>

                          {option.treatmentName && option.productName !== option.treatmentName && (
                            <div className="mt-1 text-xs text-slate-500">
                              {option.treatmentName}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedRate && (
                    <div className="mx-auto mt-8 max-w-4xl rounded-2xl bg-white p-6 shadow-md">
                      <div className="grid gap-4 text-sm text-slate-600 md:grid-cols-2 xl:grid-cols-3">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="font-bold text-slate-700">{t.selectedProduct}</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {selectedRate.productName}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="font-bold text-slate-700">{t.applicationMethod}</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {selectedRate.applicationMethod}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="font-bold text-slate-700">{t.rate}</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {selectedRate.rate} {selectedRate.measurementUnit}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="font-bold text-slate-700">
                            {language === "ta" ? "அடிப்படை" : "Basis"}
                          </p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {language === "ta"
                              ? (selectedRate.displayBasis || selectedRate.basis)?.toLowerCase().includes("acre")
                                ? "ஒரு ஏக்கருக்கு"
                                : (selectedRate.displayBasis || selectedRate.basis)?.toLowerCase().includes("hectare")
                                  ? "ஒரு ஹெக்டேருக்கு"
                                : selectedRate.displayBasis || selectedRate.basis || "ஒரு அலகுக்கு"
                              : selectedRate.displayBasis || selectedRate.basis || "per unit"}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="font-bold text-slate-700">{t.enteredQuantity}</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {calculatorQuantity || "0"} {calculatorModeLabel}
                          </p>
                        </div>

                        {hasValidCalculation && (
                          <>
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                              <p className="font-bold text-slate-700">{t.convertedQuantity}</p>
                              <p className="mt-1 text-base font-black text-slate-900">
                                {formatCalculatedQuantity(treatmentCalculation.basisQuantity)} {treatmentCalculation.basisUnit}
                              </p>
                            </div>
                            {treatmentCalculation.squareFeet !== null && (
                              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <p className="font-bold text-slate-700">{t.squareFeet}</p>
                                <p className="mt-1 text-base font-black text-slate-900">
                                  {formatCalculatedQuantity(treatmentCalculation.squareFeet)} sq ft
                                </p>
                              </div>
                            )}
                          </>
                        )}

                        {selectedRate.treatmentName && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <p className="font-bold text-slate-700">
                              {language === "ta" ? "சிகிச்சை குழு" : "Treatment group"}
                            </p>
                            <p className="mt-1 text-base font-black text-slate-900">
                              {language === "ta" && selectedRate.treatmentName === "Late Blight Management"
                                ? "லேட் ப்ளைட் மேலாண்மை"
                                : selectedRate.treatmentName}
                            </p>
                          </div>
                        )}
                      </div>

                      <p className="mt-4 text-sm text-slate-600">
                        <strong>{t.sourceReference}:</strong>{" "}
                        <a
                          href={selectedRate.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all font-semibold text-blue-700 underline"
                        >
                          {selectedRate.sourceUrl}
                        </a>
                      </p>

                      {selectedTreatment?.instructions && (
                        <p className="mt-3 text-sm leading-6 text-slate-700">
                          <strong>{language === "ta" ? "வழிமுறைகள்:" : "Instructions:"}</strong>{" "}
                          {selectedTreatment.instructions}
                        </p>
                      )}
                      {selectedTreatment?.precautions && (
                        <p className="mt-2 text-sm leading-6 text-amber-800">
                          <strong>{language === "ta" ? "ஜாக்கிரதைகள்:" : "Precautions:"}</strong>{" "}
                          {selectedTreatment.precautions}
                        </p>
                      )}

                      {hasValidCalculation ? (
                        <>
                          <div className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-5 text-center">
                            <p className="text-sm font-semibold text-slate-500">
                              {t.requiredQuantity}
                            </p>

                            <p className="mt-2 text-4xl font-black text-green-700">
                              {formatCalculatedQuantity(treatmentCalculation.total)}
                            </p>

                            <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                              {treatmentCalculation.unit}
                            </p>
                          </div>

                          <div className="mt-4 text-sm leading-6 text-slate-600">
                            <strong>{language === "ta" ? "கணக்கீடு:" : "Calculation:"}</strong>{" "}
                            {formatCalculatedQuantity(treatmentCalculation.basisQuantity)} {treatmentCalculation.basisUnit} × {selectedRate.rate} {selectedRate.measurementUnit} = {formatCalculatedQuantity(treatmentCalculation.total)} {treatmentCalculation.unit}
                          </div>
                        </>
                      ) : null}
                    </div>
                  )}
                </>
              )}

              <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-5 text-slate-500">
                {language === "ta"
                  ? "இந்த கால்குலேட்டர் தோராய மதிப்பீட்டிற்காக மட்டுமே. உண்மையான அளவுக்கு தயாரிப்பு லேபிள் மற்றும் உள்ளூர் விவசாய வழிமுறைகளைப் பின்பற்றவும்."
                  : "This calculator is for estimation only. Always follow the product label and local agricultural recommendations for actual dosage."}
              </p>

            </div>
            </>}

            {/* DISCLAIMER */}
            <div className="mt-8 rounded-2xl border border-yellow-200 bg-yellow-50 p-6">

              <div className="flex gap-3">
                <CircleAlert size={21} className="shrink-0 text-yellow-800" aria-hidden="true" />
                <div>
                  <h3 className="font-black text-yellow-900">
                    {t.importantDisclaimer}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-yellow-800">
                    {language === "ta"
                      ? "Plant Guard AI ஆனது AI அடிப்படையிலான கணிப்பை வழங்குகிறது; இது உறுதிப்படுத்தப்பட்ட விவசாய நோய் கண்டறிதல் அல்ல. தீவிரமான பயிர் பிரச்சனைகளுக்கு தகுதி வாய்ந்த விவசாய நிபுணரை அணுகவும்."
                      : "Plant Guard AI provides an AI-based prediction and should not be considered a confirmed agricultural diagnosis. For serious crop problems, consult a qualified agricultural expert."}
                  </p>
                </div>
              </div>

            </div>

            <div className="mt-8 text-center">
              <button
                onClick={resetAnalysis}
                className="rounded-2xl border border-green-600 bg-white px-7 py-4 font-bold text-green-700 transition hover:bg-green-50"
              >
                <RotateCcw size={18} aria-hidden="true" /> {t.analyzeAnotherPlant}
              </button>
            </div>

          </div>
        </section>
      )}

      {/* DATABASE-BACKED DIRECTORY */}
      <section id="library" className="pg-library pg-reveal scroll-mt-24 bg-white px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-widest text-green-700">{t.navLibrary}</p>
            <h2 className="mt-2 text-3xl font-black text-slate-900">{t.directoryTitle}</h2>
            <p className="mt-3 text-slate-600">{t.directorySubtitle}</p>
          </div>
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t.directoryVerifiedNote}</p>
          <div className="mt-5 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="sr-only" htmlFor="directory-search">{t.directorySearch}</label>
            <input id="directory-search" value={directorySearch} onChange={(event) => setDirectorySearch(event.target.value)} placeholder={t.directorySearch} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700" />
            <label className="sr-only" htmlFor="directory-crop">{t.directoryAllCrops}</label>
            <select id="directory-crop" value={directoryCrop} onChange={(event) => setDirectoryCrop(event.target.value)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm">
              <option value="">{t.directoryAllCrops}</option>
              {calculatorCrops.map((crop) => <option key={crop.id} value={crop.name}>{crop.name}</option>)}
            </select>
          </div>
          {catalogLoading ? <p role="status" className="mt-5 rounded-2xl bg-slate-50 p-6 text-slate-600">{t.directoryLoading}</p>
            : catalogError ? <p role="alert" className="mt-5 rounded-2xl bg-amber-50 p-6 text-amber-900">{t.directoryUnavailable}</p>
              : directoryRows.length === 0 ? <p className="mt-5 rounded-2xl bg-slate-50 p-6 text-slate-600">{t.directoryEmpty}</p>
                : <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {directoryRows.map(({ crop, diseases }) => <li key={crop.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="font-bold text-slate-900">{getLocalizedDisplayName(crop.name, language)}</h3>
                    {crop.scientific_name && <p className="mt-1 text-xs italic text-slate-500">{crop.scientific_name}</p>}
                    {diseases.length > 0 ? <ul className="mt-3 flex flex-wrap gap-2">{diseases.map((disease) => <li key={disease.id}><button type="button" onClick={() => { setDirectoryDetails(null); setDirectoryDetailsLoading(true); setDirectoryDetailsError(false); setDirectoryDisease(disease); }} className="rounded-full bg-green-50 px-3 py-2 text-left text-xs font-medium text-green-900 transition hover:bg-green-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700">{getLocalizedDisplayName(disease.name, language)}<span className="sr-only"> — {t.directoryViewDetails}</span></button></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">{t.noDiseasesForCrop}</p>}
                  </li>)}
                </ul>}
        </div>
      </section>

      {directoryDisease && (
        <div className="pg-modal-backdrop z-[90]" onMouseDown={(event) => { if (event.target === event.currentTarget) setDirectoryDisease(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="directory-disease-title" className="pg-modal">
            <div className="pg-modal-header">
              <div>
                <p className="pg-eyebrow">{getLocalizedDisplayName(directoryDisease.crop_name, language)}</p>
                <h2 id="directory-disease-title" className="mt-1">{getLocalizedDisplayName(directoryDisease.name, language)}</h2>
              </div>
              <button type="button" onClick={() => setDirectoryDisease(null)} className="pg-button pg-button--quiet" aria-label={t.notificationsClose}><X size={18} aria-hidden="true" /></button>
            </div>
            {directoryDetailsLoading && <p role="status" className="mt-4 text-sm text-slate-600">{t.directoryDetailsLoading}</p>}
            {directoryDetailsError && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t.directoryDetailsUnavailable}</p>}
            {directoryDetails && directoryGuidance && (
              <div className="mt-5 space-y-5 text-sm leading-6 text-slate-700">
                <section><h3 className="font-bold text-slate-900">{t.aboutCondition}</h3><p className="mt-1">{directoryGuidance.about || t.directoryDetailsUnavailable}</p>{directoryGuidance.about && <SourceCitation source={directoryDetails.source} language={language} />}</section>
                <section><h3 className="font-bold text-slate-900">{t.commonSymptoms}</h3>{directoryGuidance.symptoms.length ? <ul className="mt-1 list-disc space-y-1 pl-5">{directoryGuidance.symptoms.map((item) => <li key={item.id}>{item.name}{item.description ? ` — ${item.description}` : ""}<SourceCitation source={item.source} language={language} /></li>)}</ul> : <p className="mt-1">{t.directoryDetailsUnavailable}</p>}</section>
                <section><h3 className="font-bold text-slate-900">{t.possibleCauses}</h3>{directoryGuidance.causes.length ? <ul className="mt-1 list-disc space-y-1 pl-5">{directoryGuidance.causes.map((item) => <li key={item.id}>{item.name}{item.description ? ` — ${item.description}` : ""}<SourceCitation source={item.source} language={language} /></li>)}</ul> : <p className="mt-1">{t.directoryDetailsUnavailable}</p>}</section>
                <section><h3 className="font-bold text-slate-900">{t.treatment}</h3>{directoryGuidance.treatments.length ? directoryGuidance.treatments.map((item) => <div key={item.id} className="mt-1"><p className="font-semibold">{item.name}</p>{item.description && <p>{item.description}</p>}{item.instructions && <p>{item.instructions}</p>}<SourceCitation source={item.source} language={language} /></div>) : <p className="mt-1">{t.directoryDetailsUnavailable}</p>}</section>
                <section><h3 className="font-bold text-slate-900">{t.preventionTips}</h3>{directoryGuidance.prevention.length ? <ul className="mt-1 list-disc space-y-1 pl-5">{directoryGuidance.prevention.map((item) => <li key={item.id}>{item.title}{item.description ? ` — ${item.description}` : ""}<SourceCitation source={item.source} language={language} /></li>)}</ul> : <p className="mt-1">{t.directoryDetailsUnavailable}</p>}</section>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SAVED PREDICTIONS */}
      <section id="history" className="pg-history pg-reveal scroll-mt-24 bg-slate-50 px-5 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-green-700">
                {t.navHistory}
              </p>
              <h2 className="mt-2 text-3xl font-black text-slate-900">
                {t.historyTitle}
              </h2>
              <p className="mt-2 text-slate-600">{t.historySubtitle}</p>
              <p className="mt-2 max-w-3xl text-xs leading-5 text-slate-500">{t.anonymousHistoryNote}</p>
            </div>
            <button
              onClick={() => {
                setHistoryLoading(true);
                void refreshHistory();
              }}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
            >
              {t.retry}
            </button>
          </div>

          {historyLoading ? (
            <p className="mt-6 rounded-2xl bg-white p-6 text-slate-500">{t.historyLoading}</p>
          ) : historyError ? (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
              {!anonymousUserId ? t.sessionUnavailable : t.historyError}
            </div>
          ) : history.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
              {t.historyEmpty}
            </p>
          ) : (
            <>
              <div className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="sr-only" htmlFor="history-search">{t.historySearch}</label>
                <input id="history-search" value={historyQuery} onChange={(event) => setHistoryQuery(event.target.value)} placeholder={t.historySearch} className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700" />
                <label className="sr-only" htmlFor="history-crop">{t.historyCropFilter}</label>
                <select id="history-crop" value={historyCropFilter} onChange={(event) => setHistoryCropFilter(event.target.value)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800">
                  <option value="">{t.historyCropFilter}</option>
                  {Array.from(new Set(history.map((item) => item.crop_name))).sort().map((crop) => <option key={crop} value={crop}>{crop}</option>)}
                </select>
                <label className="sr-only" htmlFor="history-date">{t.historyDateFilter}</label>
                <select id="history-date" value={historyDateFilter} onChange={(event) => { const next = event.target.value as "all" | "7" | "30"; setHistoryDateFilter(next); setHistoryFilterTimestamp(Date.now()); }} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800">
                  <option value="all">{t.historyDateFilter}</option>
                  <option value="7">{t.historyLast7Days}</option>
                  <option value="30">{t.historyLast30Days}</option>
                </select>
                <label className="sr-only" htmlFor="history-sort">{t.historySort}</label>
                <select id="history-sort" value={historySort} onChange={(event) => setHistorySort(event.target.value as "newest" | "oldest")} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800">
                  <option value="newest">{t.historyNewest}</option>
                  <option value="oldest">{t.historyOldest}</option>
                </select>
              </div>
              {visibleHistory.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">{t.historyNoMatches}</p>
              ) : <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {visibleHistory.map((item) => (
                <li key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start gap-4">
                    {item.image_url && (
                      <PrivateHistoryImage
                        imagePath={item.image_url}
                        anonymousUserId={anonymousUserId}
                        alt={item.diagnosis_accepted === true && item.is_healthy !== true
                          ? `Saved plant image for ${item.crop_name} disease prediction`
                          : "Saved plant image from an unconfirmed prediction"}
                        width={80}
                        height={80}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900">{item.is_healthy !== true && item.crop_name && item.disease_name
                            ? `${getLocalizedDisplayName(item.crop_name, language)} – ${getCropDiseaseLabel(getLocalizedDisplayName(item.crop_name, language), getLocalizedDisplayName(item.disease_name, language))}`
                            : item.is_healthy === true ? t.healthyResult : t.uncertainResult}</h3>
                          {item.diagnosis_accepted !== true && item.is_healthy !== true && item.disease_name && <p className="mt-1 text-xs font-semibold text-amber-800">{t.predictionCandidate}</p>}
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">
                          {t.modelConfidence}: {item.confidence === null ? "—" : `${item.confidence.toFixed(2)}%`}{getModelScoreBand(item.confidence) === "HIGHER_MODEL_SCORE" ? ` · ${t.higherModelScore}` : getModelScoreBand(item.confidence) === "MODERATE_MODEL_SCORE" ? ` · ${t.moderateModelScore}` : getModelScoreBand(item.confidence) === "LOW_MODEL_SCORE" ? ` · ${t.lowModelScore}` : getModelScoreBand(item.confidence) === "VERY_LOW_MODEL_SCORE" ? ` · ${t.veryLowModelScore}` : ""}
                        </span>
                      </div>
                      <p className="mt-4 text-xs text-slate-500">
                        {item.created_at
                          ? new Date(item.created_at).toLocaleString(language === "ta" ? "ta-IN" : "en-US")
                          : "—"}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button variant="secondary" type="button" onClick={() => setViewedHistory(item)} aria-label={`${t.historyView}: ${item.diagnosis_accepted === true && item.is_healthy !== true ? `${item.crop_name} ${item.disease_name}` : t.uncertainResult}`}><Eye size={16} aria-hidden="true" />{t.historyView}</Button>
                        <Button variant="danger" type="button" onClick={() => setHistoryDeleteCandidate(item)} aria-label={`${t.historyDelete}: ${item.diagnosis_accepted === true && item.is_healthy !== true ? `${item.crop_name} ${item.disease_name}` : t.uncertainResult}`}><Trash2 size={16} aria-hidden="true" />{t.historyDelete}</Button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
              </ul>}
            </>
          )}
          {historyActionError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{historyActionError}</p>}
          {viewedHistory && (
            <Modal title={t.historyRecordDetails} onClose={() => setViewedHistory(null)}>
              {viewedHistory.image_url && <PrivateHistoryImage imagePath={viewedHistory.image_url} anonymousUserId={anonymousUserId} alt={viewedHistory.diagnosis_accepted === true && viewedHistory.is_healthy !== true ? `${viewedHistory.crop_name} disease prediction image` : "Unconfirmed prediction image"} width={640} height={440} className="mb-4 max-h-72 w-full rounded-xl bg-slate-50 object-contain" />}
              <dl className="grid gap-3 sm:grid-cols-2">
              {viewedHistory.is_healthy !== true && viewedHistory.crop_name && viewedHistory.disease_name && <>
                  <div><dt className="text-xs text-slate-500">{t.cropLabel}</dt><dd className="font-semibold">{viewedHistory.crop_name}</dd></div>
                  <div><dt className="text-xs text-slate-500">{t.diseaseLabel}</dt><dd className="font-semibold">{viewedHistory.disease_name}</dd></div>
                </>}
                <div><dt className="text-xs text-slate-500">{t.modelConfidence}</dt><dd className="font-semibold">{viewedHistory.confidence === null ? "—" : `${viewedHistory.confidence.toFixed(2)}%`}{getModelScoreBand(viewedHistory.confidence) === "HIGHER_MODEL_SCORE" ? ` · ${t.higherModelScore}` : getModelScoreBand(viewedHistory.confidence) === "MODERATE_MODEL_SCORE" ? ` · ${t.moderateModelScore}` : getModelScoreBand(viewedHistory.confidence) === "LOW_MODEL_SCORE" ? ` · ${t.lowModelScore}` : getModelScoreBand(viewedHistory.confidence) === "VERY_LOW_MODEL_SCORE" ? ` · ${t.veryLowModelScore}` : ""}</dd></div>
                <div><dt className="text-xs text-slate-500">{t.historyTitle}</dt><dd>{viewedHistory.created_at ? new Date(viewedHistory.created_at).toLocaleString(language === "ta" ? "ta-IN" : "en-US") : "—"}</dd></div>
              </dl>
              {viewedHistory.diagnosis_accepted !== true && <p role="note" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">{viewedHistory.is_healthy === true ? t.healthyResultNote : viewedHistory.disease_name ? t.lowPredictionWarning : t.uncertainResult}</p>}
              {viewedHistory.is_healthy !== true && viewedHistory.disease_id && viewedHistoryDetails?.id !== viewedHistory.disease_id && viewedHistoryDetailsErrorId !== viewedHistory.disease_id && <p role="status" className="mt-4 text-sm text-slate-600">{t.directoryDetailsLoading}</p>}
              {viewedHistory.is_healthy !== true && viewedHistory.disease_id && viewedHistoryDetailsErrorId === viewedHistory.disease_id && <p role="alert" className="mt-4 text-sm text-amber-800">{t.directoryDetailsUnavailable}</p>}
              {viewedHistoryDetails && viewedHistoryGuidance && <div className="mt-5 space-y-5 border-t border-slate-200 pt-5">
                <section><h3 className="font-bold">{t.aboutCondition}</h3><p className="mt-1 text-sm text-slate-700">{viewedHistoryGuidance.about || t.directoryDetailsUnavailable}</p>{viewedHistoryGuidance.about && <SourceCitation source={viewedHistoryDetails.source} language={language} />}</section>
                <section><h3 className="font-bold">{t.commonSymptoms}</h3>{viewedHistoryGuidance.symptoms.length ? <ul className="mt-1 list-disc pl-5 text-sm">{viewedHistoryGuidance.symptoms.map((item) => <li key={item.id}>{item.name}{item.description ? ` — ${item.description}` : ""}<SourceCitation source={item.source} language={language} /></li>)}</ul> : <p className="mt-1 text-sm text-slate-500">{t.directoryDetailsUnavailable}</p>}</section>
                <section><h3 className="font-bold">{t.possibleCauses}</h3>{viewedHistoryGuidance.causes.length ? <ul className="mt-1 list-disc pl-5 text-sm">{viewedHistoryGuidance.causes.map((item) => <li key={item.id}>{item.name}{item.description ? ` — ${item.description}` : ""}<SourceCitation source={item.source} language={language} /></li>)}</ul> : <p className="mt-1 text-sm text-slate-500">{t.directoryDetailsUnavailable}</p>}</section>
                <section><h3 className="font-bold">{t.treatment}</h3>{viewedHistoryGuidance.treatments.length ? viewedHistoryGuidance.treatments.map((item) => <div key={item.id} className="mt-2 text-sm"><p className="font-semibold">{item.name}{item.type ? ` (${item.type})` : ""}</p>{item.description && <p>{item.description}</p>}{item.instructions && <p className="mt-1"><strong>{language === "ta" ? "வழிமுறைகள்:" : "Instructions:"}</strong> {item.instructions}</p>}{item.precautions && <p className="mt-1"><strong>{language === "ta" ? "ஜாக்கிரதைகள்:" : "Precautions:"}</strong> {item.precautions}</p>}<SourceCitation source={item.source} language={language} />{item.application_rates.length > 0 && <ul className="mt-2 list-disc rounded-lg bg-orange-50 p-3 pl-7">{item.application_rates.map((rate: PredictionResult["treatments"][number]["application_rates"][number]) => <li key={rate.id}><strong>{language === "ta" ? "பொருள் / கலவை:" : "Product / formulation:"}</strong> {rate.product_formulation}; <strong>{language === "ta" ? "பயன்பாட்டு அளவு:" : "Application rate:"}</strong> {rate.rate ?? "Not specified"} {rate.measurement_unit}{rate.basis ? ` (${rate.basis})` : ""}{rate.application_method ? `; ${rate.application_method}` : ""}<SourceCitation source={rate.source} language={language} /></li>)}</ul>}</div>) : <p className="mt-1 text-sm text-slate-500">{t.directoryDetailsUnavailable}</p>}</section>
                <section><h3 className="font-bold">{t.preventionTips}</h3>{viewedHistoryGuidance.prevention.length ? <ul className="mt-1 list-disc pl-5 text-sm">{viewedHistoryGuidance.prevention.map((item) => <li key={item.id}>{item.title}{item.description ? ` — ${item.description}` : ""}<SourceCitation source={item.source} language={language} /></li>)}</ul> : <p className="mt-1 text-sm text-slate-500">{t.directoryDetailsUnavailable}</p>}</section>
              </div>}
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t.guidanceAvailabilityNote}</p>
            </Modal>
          )}
          {historyDeleteCandidate && <ConfirmationDialog title={t.historyDeleteTitle} description={t.historyDeleteDescription} confirmLabel={t.historyDeleteConfirm} cancelLabel={t.historyDeleteCancel} busy={historyDeleteBusy} onCancel={() => setHistoryDeleteCandidate(null)} onConfirm={() => void deleteHistoryRecord()} />}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section
        id="how-it-works"
        className="pg-how pg-reveal scroll-mt-24 bg-white px-5 py-24"
      >
        <div className="mx-auto max-w-6xl">

          <div className="mx-auto max-w-3xl text-center">
            <span className="text-sm font-bold uppercase tracking-widest text-green-700">
              {t.simpleProcess}
            </span>

            <h2 className="mt-3 text-4xl font-black text-slate-900">
              {t.howWorks}
            </h2>

            <p className="mt-4 text-lg text-slate-600">
              {t.howItWorksIntro}
            </p>
          </div>

          <div className="mt-14 grid gap-7 md:grid-cols-3">

            <div className="group rounded-3xl border border-slate-200 bg-slate-50 p-8 transition hover:-translate-y-1 hover:shadow-xl">

              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-green-100 text-[var(--pg-brand-700)] transition group-hover:scale-105">
                <Camera size={28} aria-hidden="true" />
              </div>

              <p className="mt-7 text-sm font-bold text-green-700">
                {t.step01}
              </p>

              <h3 className="mt-2 text-2xl font-black">
                {t.upload}
              </h3>

              <p className="mt-4 leading-7 text-slate-600">
                {t.howUploadDescription}
              </p>

            </div>

            <div className="group rounded-3xl border border-slate-200 bg-slate-50 p-8 transition hover:-translate-y-1 hover:shadow-xl">

              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 transition group-hover:scale-105">
                <Activity size={28} aria-hidden="true" />
              </div>

              <p className="mt-7 text-sm font-bold text-blue-700">
                {t.step02}
              </p>

              <h3 className="mt-2 text-2xl font-black">
                {t.aiAnalysis}
              </h3>

              <p className="mt-4 leading-7 text-slate-600">
                {t.howProcessingDescription}
              </p>

            </div>

            <div className="group rounded-3xl border border-slate-200 bg-slate-50 p-8 transition hover:-translate-y-1 hover:shadow-xl">

              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 transition group-hover:scale-105">
                <Leaf size={28} aria-hidden="true" />
              </div>

              <p className="mt-7 text-sm font-bold text-orange-700">
                {t.step03}
              </p>

              <h3 className="mt-2 text-2xl font-black">
                {t.getGuidance}
              </h3>

              <p className="mt-4 leading-7 text-slate-600">
                {t.howGuidanceDescription}
              </p>

            </div>

          </div>

        </div>
      </section>

      {/* FEATURES */}
      <section className="pg-features pg-reveal bg-slate-50 px-5 py-24">
        <div className="mx-auto max-w-6xl">

          <div className="text-center">
            <span className="text-sm font-bold uppercase tracking-widest text-green-700">
              {t.keyFeatures}
            </span>

            <h2 className="mt-3 text-4xl font-black">
              {t.keyFeatures}
            </h2>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">

            <div className="rounded-3xl bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <Activity size={27} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
              <h3 className="mt-5 font-black">
                {t.aiDetection}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t.featureRecognition}
              </p>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <ChartNoAxesColumnIncreasing size={27} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
              <h3 className="mt-5 font-black">
                {t.confidenceScore}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t.featureConfidence}
              </p>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <ShieldCheck size={27} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
              <h3 className="mt-5 font-black">
                {t.plantGuidance}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t.featureGuidance}
              </p>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <Bot size={27} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
              <h3 className="mt-5 font-black">
                {t.aiAssistant}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t.featureAssistant}
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* FAQ */}
      <section className="pg-faq pg-reveal bg-slate-50 px-5 py-20">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-center text-3xl font-black text-slate-900 sm:text-4xl">{t.faqTitle}</h2>
          <div className="mt-8 space-y-3">
            {[
              [t.faqHistoryQuestion, t.faqHistoryAnswer],
              [t.faqScoreQuestion, t.faqScoreAnswer],
              [t.faqGuidanceQuestion, t.faqGuidanceAnswer],
              [t.faqPhotoQuestion, t.faqPhotoAnswer],
            ].map(([question, answer]) => (
              <details key={question} className="group rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm transition-shadow hover:shadow-md">
                <summary className="cursor-pointer list-none pr-8 text-base font-bold text-slate-800 marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700 sm:text-lg">
                  {question}
                  <span aria-hidden="true" className="float-right text-xl text-green-700 transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-3xl leading-7 text-slate-600">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT */}
<section
  id="about"
  className="pg-about pg-reveal scroll-mt-24 bg-white px-5 py-24"
>
  <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:items-center">

    <div>
      <span className="text-sm font-bold uppercase tracking-widest text-green-700">
        {t.aboutProject}
      </span>

      <h2 className="mt-3 text-4xl font-black text-slate-900">
        {t.healthierPlants}
      </h2>

      <p className="mt-6 text-lg leading-8 text-slate-600">
        {t.projectIntro}
      </p>

      <p className="mt-5 leading-7 text-slate-600">
        {t.projectSystem}
      </p>

      <button
        onClick={() => scrollToSection("analyzer")}
        className="mt-7 rounded-2xl bg-green-700 px-6 py-3 font-bold text-white transition hover:bg-green-800"
      >
        {t.tryDiseaseDetection} →
      </button>
    </div>

    <div className="rounded-[2rem] bg-gradient-to-br from-green-700 to-emerald-600 p-8 text-white shadow-xl">

      <div className="text-[var(--pg-brand-100)]">
        <Leaf size={42} aria-hidden="true" />
      </div>

      <h3 className="mt-6 text-3xl font-black">
        Plant Guard AI
      </h3>

      <p className="mt-4 leading-7 text-green-50">
        {t.platformDescription}
      </p>

      <p className="mt-3 text-sm font-semibold text-green-100">
        {t.modelClassesSummary}
      </p>

      <div className="mt-8 space-y-5">

        <div>
          <p className="font-bold">
            <Check size={16} className="mr-1 inline" aria-hidden="true" /> {t.featureDiseaseDetection}
          </p>
          <p className="mt-1 text-sm text-green-100">
            {t.featureDiseaseDetectionText}
          </p>
        </div>

        <div>
          <p className="font-bold">
            <Check size={16} className="mr-1 inline" aria-hidden="true" /> {t.featureConfidenceResults}
          </p>
          <p className="mt-1 text-sm text-green-100">
            {t.featureConfidenceResultsText}
          </p>
        </div>

        <div>
          <p className="font-bold">
            <Check size={16} className="mr-1 inline" aria-hidden="true" /> {t.featureInfoSymptoms}
          </p>
          <p className="mt-1 text-sm text-green-100">
            {t.featureInfoSymptomsText}
          </p>
        </div>

        <div>
          <p className="font-bold">
            <Check size={16} className="mr-1 inline" aria-hidden="true" /> {t.featureTreatmentPrevention}
          </p>
          <p className="mt-1 text-sm text-green-100">
            {t.featureTreatmentPreventionText}
          </p>
        </div>

        <div>
          <p className="font-bold">
            <Check size={16} className="mr-1 inline" aria-hidden="true" /> {t.featureTreatmentCalculator}
          </p>
          <p className="mt-1 text-sm text-green-100">
            {t.featureTreatmentCalculatorText}
          </p>
        </div>

      </div>
    </div>

  </div>
</section>

      {/* CTA */}
      <section className="pg-cta pg-reveal px-5 py-20">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-r from-green-700 to-emerald-600 p-8 text-center text-white shadow-xl md:p-14">

          <div className="text-white">
            <Leaf size={42} aria-hidden="true" />
          </div>

          <h2 className="mt-5 text-3xl font-black md:text-4xl">
            {t.readyCheckPlant}
          </h2>

          <p className="mx-auto mt-4 max-w-2xl text-green-50">
            {t.ctaDescription}
          </p>

          <button
            onClick={() => scrollToSection("analyzer")}
            className="mt-7 rounded-2xl bg-white px-7 py-4 font-black text-green-800 shadow-lg transition hover:-translate-y-0.5"
          >
            {t.startAnalysis}
          </button>

        </div>
      </section>

      {/* FOOTER */}
      <footer className="pg-footer border-t border-slate-800 bg-slate-950 px-5 py-10 text-white md:py-12">

        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-3">

          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-700">
                <Leaf size={24} aria-hidden="true" />
              </div>

              <div>
                <h3 className="font-black">
                  Plant Guard AI
                </h3>

                <p className="text-xs text-slate-400">
                  {t.techFooterText}
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-sm text-sm leading-6 text-slate-400">
              {t.footerSummary}
            </p>
          </div>

          <div>
            <h3 className="font-bold">
              {t.quickNav}
            </h3>

            <nav aria-label={t.quickNav} className="mt-4 flex flex-col items-start gap-3 text-sm">
              <a
                href="#home"
                onClick={(event) => { event.preventDefault(); scrollToSection("home"); }}
                className="text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                {t.homeLink}
              </a>

              <a
                href="#analyzer"
                onClick={(event) => { event.preventDefault(); scrollToSection("analyzer"); }}
                className="text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                {t.diseaseDetectionLink}
              </a>

              <a
                href="#history"
                onClick={(event) => { event.preventDefault(); scrollToSection("history"); }}
                className="text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                {t.navHistory}
              </a>

              <a
                href="#how-it-works"
                onClick={(event) => { event.preventDefault(); scrollToSection("how-it-works"); }}
                className="text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                {t.howItWorksLink}
              </a>

              <a
                href="#about"
                onClick={(event) => { event.preventDefault(); scrollToSection("about"); }}
                className="text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                {t.aboutLink}
              </a>
            </nav>
          </div>

          <div>
            <h3 className="font-bold">{t.footerProduct}</h3>
            <nav aria-label={t.footerProduct} className="mt-4 flex flex-col items-start gap-3 text-sm">
              <a href="#library" onClick={(event) => { event.preventDefault(); scrollToSection("library"); }} className="text-slate-400 transition hover:text-white">{t.navLibrary}</a>
              <a href="#history" onClick={(event) => { event.preventDefault(); scrollToSection("history"); }} className="text-slate-400 transition hover:text-white">{t.navHistory}</a>
              <a href="#chatbot" onClick={(event) => { event.preventDefault(); setChatOpen(true); }} className="text-slate-400 transition hover:text-white">{t.chatbotTitle}</a>
            </nav>
          </div>

        </div>

        <div className="mx-auto mt-8 grid max-w-6xl gap-4 border-t border-slate-800 pt-6 text-sm text-slate-400 md:grid-cols-2">
          <p>{t.footerAdvisory}</p>
          <p>{t.footerTreatmentSafety}</p>
        </div>

        <div className="mx-auto mt-6 max-w-6xl border-t border-slate-800 pt-5 text-center text-xs text-slate-500">
          {t.footerCopyright}
        </div>

      </footer>

      {cameraOpen && (
        <div className="pg-modal-backdrop z-[100]" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCamera(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="camera-title" className="pg-modal w-full max-w-2xl">
            <div className="pg-modal-header">
              <h2 id="camera-title">{t.cameraTitle}</h2>
              <button type="button" onClick={closeCamera} className="pg-button pg-button--quiet" aria-label={t.cameraClose}><X size={18} aria-hidden="true" /></button>
            </div>
            <div className="mt-4 overflow-hidden rounded-2xl bg-slate-950">
              {cameraCapturedImage
                ? <Image src={cameraCapturedImage} alt={language === "ta" ? "பிடிக்கப்பட்ட இலைப் புகைப்படம்" : "Captured leaf photo"} width={1280} height={960} unoptimized className="max-h-[60vh] w-full object-contain" />
                : <video ref={cameraVideoRef} autoPlay playsInline muted className="max-h-[60vh] min-h-56 w-full object-contain" />}
            </div>
            {cameraLoading && <p role="status" className="mt-3 text-sm text-slate-500">{t.cameraLoading}</p>}
            {cameraError && <p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{cameraError}</p>}
            <div className="pg-modal-actions flex-wrap">
              <button type="button" onClick={closeCamera} className="pg-button pg-button--secondary">{t.cameraClose}</button>
              {cameraCapturedImage
                ? <>
                    <button type="button" onClick={() => { setCameraCapturedImage(null); setCameraError(""); }} className="pg-button pg-button--secondary">{t.cameraRetake}</button>
                    <button type="button" onClick={() => void confirmCameraPhoto()} className="pg-button pg-button--primary">{t.cameraConfirm}</button>
                  </>
                : <button type="button" onClick={captureCameraPhoto} disabled={cameraLoading || Boolean(cameraError)} className="pg-button pg-button--primary"><Camera size={17} aria-hidden="true" />{t.cameraCapture}</button>}
            </div>
          </section>
        </div>
      )}

      {/* CHATBOT */}
      {chatOpen && (
        <div className="pg-chat-panel fixed inset-x-3 bottom-3 top-auto z-[60] flex h-[min(86dvh,720px)] flex-col overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:inset-x-auto sm:top-auto sm:bottom-24 sm:right-7 sm:h-[min(680px,calc(100dvh-8rem))] sm:w-[390px] sm:rounded-3xl sm:pb-0">

          {/* CHAT HEADER */}
          <div className="bg-gradient-to-r from-green-700 to-emerald-600 p-5 text-white">

            <div className="flex items-center justify-between">

              <div className="flex items-center gap-3">

                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
                  <Bot size={23} aria-hidden="true" />
                </div>

                <div>
                  <h3 className="font-black">
                    {t.chatbotTitle}
                  </h3>

                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-green-100">
                    <span className="h-2 w-2 rounded-full bg-green-300" />
                    {voiceState === "listening" ? t.voiceListening : voiceState === "speaking" ? t.voiceSpeaking : t.chatInline}
                  </div>
                </div>

              </div>

              <button type="button" onClick={clearChatConversation} className="rounded-xl p-2 text-white transition hover:bg-white/10" aria-label={t.chatClear} title={t.chatClear}>
                <Trash2 size={18} aria-hidden="true" />
              </button>
              <button
                onClick={() => setChatOpen(false)}
                className="rounded-xl p-2 text-white transition hover:bg-white/10"
                aria-label={language === "ta" ? "மூடு" : "Close"}
              >
                <X size={20} aria-hidden="true" />
              </button>

            </div>

          </div>

          {/* MESSAGES */}
          <div
            ref={chatMessagesRef}
            className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4"
          >

            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex ${
                  message.sender === "user"
                    ? "justify-end"
                    : "justify-start"
                }`}
              >

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                    message.sender === "user"
                      ? "pg-chat-user-message rounded-br-md bg-green-700 text-white"
                      : "rounded-bl-md bg-white text-slate-700 shadow-sm"
                  }`}
                >
                  {message.sender === "bot" && message.text === t.chatThinking ? <span className="inline-flex items-center gap-2"><LoaderCircle size={15} className="animate-spin" aria-hidden="true" />{message.text}</span> : message.text}
                  {message.sender === "bot" && message.sources?.map((source, sourceIndex) => <SourceCitation key={`${source.url}-${sourceIndex}`} source={source} language={language} />)}
                  {message.createdAt && <time className={`mt-1 block text-[10px] ${message.sender === "user" ? "pg-chat-user-time text-green-100" : "text-slate-400"}`} dateTime={new Date(message.createdAt).toISOString()}>{new Date(message.createdAt).toLocaleTimeString(language === "ta" ? "ta-IN" : "en-IN", { hour: "numeric", minute: "2-digit" })}</time>}
                </div>

              </div>
            ))}

            {messages.length <= 1 && <div className="flex flex-wrap gap-2">{[t.chatSuggestionSymptoms, t.chatSuggestionPrevention, t.chatSuggestionUse].map((question) => <button key={question} type="button" onClick={() => void sendChatMessage(question)} disabled={chatLoading} className="rounded-full border border-green-200 bg-white px-3 py-2 text-left text-xs font-medium text-green-900 hover:bg-green-50 disabled:opacity-50">{question}</button>)}</div>}
            {chatRetryMessage && <button type="button" onClick={() => void sendChatMessage(chatRetryMessage)} disabled={chatLoading} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 disabled:opacity-50">{t.chatRetry}</button>}

          </div>

          {/* CHAT INPUT */}
          <div className="border-t bg-white p-3">

            {voiceError && <p role="status" className="mb-2 text-xs text-amber-800">{voiceError}</p>}
            <p className="mb-2 text-[10px] leading-4 text-slate-500">{t.voicePrivacyDisclosure}</p>
            {!speechSynthesisSupported && <p className="mb-2 text-xs text-slate-500">{t.voiceNoSpeech}</p>}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="sr-only" htmlFor="chat-language">{t.chatLanguage}</label>
              <select id="chat-language" value={language} onChange={(event) => handleLanguageChange(event.target.value as Language)} aria-label={t.chatLanguage} className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700">
                <option value="en">English (India)</option>
                <option value="ta">தமிழ் (India)</option>
              </select>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => { if (voiceState === "speaking") toggleSpeechPause(); else speakChatResponse(lastSpokenText, lastSpokenLanguage); }} disabled={!speechSynthesisSupported || voiceMuted || (!lastSpokenText && voiceState !== "speaking")} aria-label={voicePaused ? "Resume spoken reply" : voiceState === "speaking" ? "Pause spoken reply" : "Play last reply"} title={voicePaused ? "Resume" : voiceState === "speaking" ? "Pause" : "Play last reply"} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40">{voiceState === "speaking" && !voicePaused ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</button>
                <button type="button" onClick={stopVoice} disabled={voiceState === "idle" && !voicePaused} aria-label={t.voiceStop} title={t.voiceStop} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40"><Square size={15} aria-hidden="true" /></button>
                <button type="button" onClick={toggleVoiceMute} disabled={!speechSynthesisSupported} aria-label={voiceMuted ? t.voiceUnmute : t.voiceMute} title={voiceMuted ? t.voiceUnmute : t.voiceMute} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40">{voiceMuted ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}</button>
              </div>
            </div>
            <div className="flex items-center gap-2">

              <input
                type="text"
                value={chatMessage}
                disabled={chatLoading}
                onChange={(event) =>
                  setChatMessage(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    sendChatMessage();
                  }
                }}
                placeholder={chatLoading ? t.chatThinking : t.chatPlaceholder}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100 disabled:cursor-not-allowed disabled:opacity-60"
              />

              <button type="button" onClick={startVoiceInput} disabled={chatLoading || voiceState === "speaking"} aria-label={voiceState === "listening" ? t.voiceStop : t.voiceListen} title={voiceState === "listening" ? t.voiceStop : t.voiceListen} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${voiceState === "listening" ? "animate-pulse border-red-300 bg-red-50 text-red-700" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"} disabled:opacity-50`}>
                {voiceState === "listening" ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
              </button>

              <button
                onClick={() => void sendChatMessage()}
                disabled={chatLoading}
                className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-green-700 px-3 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                aria-label={language === "ta" ? "அனுப்பு" : "Send"}
              >
                {chatLoading ? <LoaderCircle className="animate-spin" size={18} aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
              </button>

            </div>

          </div>

        </div>
      )}

      {/* FLOATING CHAT BUTTON */}
      <button
        onClick={() => setChatOpen(!chatOpen)}
        className="pg-chat-launcher fixed bottom-6 right-5 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-green-700 text-white shadow-2xl shadow-green-900/30 transition hover:scale-105 hover:bg-green-800 sm:right-7"
        aria-label={chatOpen ? (language === "ta" ? "அரட்டையை மூடு" : "Close assistant") : (language === "ta" ? "உதவியாளரைத் திற" : "Open Plant Guard AI assistant")}
      >
        {chatOpen ? <X size={22} aria-hidden="true" /> : <MessageCircle size={23} aria-hidden="true" />}

        {!chatOpen && (
          <span className="absolute right-0 top-0 h-4 w-4 rounded-full bg-green-300 ring-2 ring-white" />
        )}
      </button>

    </main>
  );
}
