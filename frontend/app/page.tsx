"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Badge, Button, Card, Navbar } from "../components/ui";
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
  Leaf,
  LoaderCircle,
  MessageCircle,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Stethoscope,
  Upload,
  X,
} from "lucide-react";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

interface PredictionResult {
  message?: string;
  filename?: string;
  prediction: string;
  confidence: number;
  top_predictions?: {
    class: string;
    crop?: string;
    condition?: string;
    display_name?: string;
    confidence: number;
    score?: number;
  }[];
  status?: string;
  uncertainty_warning?: string | null;
  is_healthy?: boolean;
  is_uncertain?: boolean;
  uncertain?: boolean;
  history_saved?: boolean;
  history_warning?: string | null;
  disease: {
    id: number | null;
    name: string;
    crop_name: string;
    description: string | null;
    verified?: boolean;
    source_url?: string | null;
    disease_id?: number;
  };
  symptoms: {
    id: number;
    name: string;
    description: string;
    verified?: boolean;
    source_url?: string | null;
    disease_id?: number;
  }[];
  causes: {
    id: number;
    name: string;
    description: string;
    verified?: boolean;
    source_url?: string | null;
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
}

interface DiseaseOption {
  id: number;
  name: string;
  crop_name: string;
}

interface CalculatorDiseaseDetails extends DiseaseOption {
  treatments: PredictionResult["treatments"];
}

interface NotificationItem {
  id: number;
  user_id: number | null;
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
    historyLoading: "Loading prediction history...",
    historyEmpty: "No saved predictions yet.",
    historyError: "Unable to load prediction history.",
    retry: "Retry",
    notifications: "Notifications",
    notificationsSubtitle: "Plant health updates",
    notificationsLoading: "Loading notifications...",
    notificationsClose: "Close",
    notificationsEmpty: "No notifications right now. Check back later for plant-care reminders.",
    noNotifications: "No notifications right now.",
    assistantOnline: "Assistant online",
    analyzeAnotherPlant: "Analyze Another Plant",
    welcomeBot: "Hello. Ask me about plant diseases, symptoms, prevention, or how to use the disease detector.",
    heroBadge: "AI-powered plant health detection",
    heroCTA: "Scan a Leaf",
    heroSecondary: "How It Works →",
    heroMain: "Protect your plants with intelligent AI.",
    heroSubtitle: "Upload a clear leaf photo to review the model’s candidate classes. Verified agricultural information appears only when a trusted source is available.",
    uploadLabel: "Upload leaf image",
    chooseImage: "Choose Image",
    analyzePlant: "Analyze Plant",
    chooseAnother: "Choose Another",
    readyToAnalyze: "Ready to analyze",
    plantHealthScanner: "Plant Health Scanner",
    aiAnalysis: "AI Analysis",
    aiModel: "AI Model",
    confidence: "Model Score",
    guidance: "Guidance",
    detectedCondition: "Detected Condition",
    candidateCondition: "Model's Candidate Classification",
    candidateCrop: "Candidate crop class:",
    healthyResult: "No disease detected — the leaf may be healthy.",
    possibleHealthyCrop: "Possible healthy leaf from:",
    healthyResultNote: "This model cannot confirm that a leaf is healthy. If you can still see symptoms, try another clear photo or ask a qualified agricultural expert.",
    uncertainResult: "Unable to identify reliably",
    modelCandidateLabel: "Model class candidate:",
    uncertainResultNote: "The model does not include both healthy and diseased classes for this crop, so it cannot distinguish them reliably. Try a clear single-leaf photo or consult a qualified agricultural expert.",
    modelConfidence: "Raw Model Score (Not Calibrated)",
    topModelPredictions: "Top 3 model scores",
    topModelPredictionsNote: "These are uncalibrated model scores, not probabilities.",
    fieldAccuracyNotice: "An earlier external field-photo check scored 19.5% top-1 on 123 images. This limited result is not a performance guarantee.",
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
    numberOfPlants: "Number of Plants",
    quantityHelp: "1 acre = 100 cents = 43,560 sq ft; 1 cent = 435.6 sq ft. Plant counts use only per-plant rates.",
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
    candidateCalculation: "This estimate uses the model's candidate disease prediction. Confirm the disease and follow the current product label before applying any treatment.",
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
    historyLoading: "கணிப்பு வரலாறு ஏற்றப்படுகிறது...",
    historyEmpty: "சேமிக்கப்பட்ட கணிப்புகள் எதுவும் இல்லை.",
    historyError: "கணிப்பு வரலாற்றை ஏற்ற முடியவில்லை.",
    retry: "மீண்டும் முயற்சி",
    notifications: "அறிவிப்புகள்",
    notificationsSubtitle: "தாவர ஆரோக்கிய புதுப்பிப்புகள்",
    notificationsLoading: "அறிவிப்புகள் ஏற்றப்படுகின்றன...",
    notificationsClose: "மூடு",
    notificationsEmpty: "தற்சமயம் அறிவிப்புகள் இல்லை. சிறிது நேரம் கழித்து மீண்டும் பார்க்கவும்.",
    noNotifications: "தற்சமயம் அறிவிப்புகள் இல்லை.",
    assistantOnline: "செயல்பாட்டில் உள்ளது",
    analyzeAnotherPlant: "மற்றொரு தாவரத்தை பகுப்பாய்வு செய்யுங்கள்",
    welcomeBot: "வணக்கம். தாவர நோய்கள், அறிகுறிகள், தடுப்பு அல்லது நோய் கண்டறிதல் பற்றி கேளுங்கள்.",
    heroBadge: "AI-ஆல் இயக்கப்படும் தாவர ஆரோக்கிய கண்டறிதல்",
    heroCTA: "இலையைப் படமெடு",
    heroSecondary: "இது எப்படி வேலை செய்கிறது →",
    heroMain: "நுண்ணறிவுள்ள AI-வுடன் உங்கள் தாவரங்களை பாதுகாக்கவும்.",
    heroSubtitle: "தெளிவான இலைப் புகைப்படத்தைப் பதிவேற்றி, மாதிரி கணித்த சாத்தியமான வகைகளைப் பாருங்கள். நம்பகமான ஆதாரம் உள்ளபோது மட்டுமே சரிபார்க்கப்பட்ட வேளாண் தகவல்கள் காட்டப்படும்.",
    uploadLabel: "இலைப் படத்தை பதிவேற்றுக",
    chooseImage: "படத்தை தேர்ந்தெடு",
    analyzePlant: "தாவரத்தை பகுப்பாய்வு செய்",
    chooseAnother: "மற்றொரு படத்தை தேர்ந்தெடு",
    readyToAnalyze: "பகுப்பாய்வு தயாராக உள்ளது",
    plantHealthScanner: "தாவர ஆரோக்கிய ஸ்கேனர்",
    aiAnalysis: "AI பகுப்பாய்வு",
    aiModel: "AI மாதிரி",
    confidence: "மாதிரி மதிப்பெண்",
    guidance: "வழிகாட்டல்",
    detectedCondition: "கண்டறியப்பட்ட நிலை",
    candidateCondition: "மாதிரியின் சாத்தியமான வகைப்பாடு",
    candidateCrop: "சாத்தியமான பயிர் வகுப்பு:",
    healthyResult: "நோய் கண்டறியப்படவில்லை — இலை ஆரோக்கியமாக இருக்கலாம்.",
    possibleHealthyCrop: "ஆரோக்கியமாக இருக்கக்கூடிய இலை:",
    healthyResultNote: "இந்த மாதிரி இலை ஆரோக்கியமானது என்பதை உறுதிப்படுத்த முடியாது. அறிகுறிகள் தொடர்ந்து தெரிந்தால், தெளிவான மற்றொரு படத்தை முயற்சிக்கவும் அல்லது தகுதியான வேளாண் நிபுணரிடம் ஆலோசனை பெறவும்.",
    uncertainResult: "நம்பகமாக அடையாளம் காண முடியவில்லை",
    modelCandidateLabel: "மாதிரியின் சாத்தியமான வகுப்பு:",
    uncertainResultNote: "இந்தப் பயிருக்கான ஆரோக்கியமான மற்றும் நோயுற்ற வகுப்புகள் இரண்டும் மாதிரியில் இல்லை; எனவே அவற்றை நம்பகமாக வேறுபடுத்த முடியாது. ஒரு இலையின் தெளிவான படத்தை முயற்சிக்கவும் அல்லது தகுதியான வேளாண் நிபுணரிடம் ஆலோசனை பெறவும்.",
    modelConfidence: "மாதிரியின் மூல மதிப்பெண் (அளவுத்திருத்தம் செய்யப்படவில்லை)",
    topModelPredictions: "முதல் 3 மாதிரி மதிப்பெண்கள்",
    topModelPredictionsNote: "இவை அளவுத்திருத்தம் செய்யப்படாத மாதிரி மதிப்பெண்கள்; நிகழ்தகவுகள் அல்ல.",
    fieldAccuracyNotice: "123 படங்களைக் கொண்ட முந்தைய வெளிப்புற களப் புகைப்படச் சோதனையில் top-1 மதிப்பெண் 19.5% ஆக இருந்தது. இது குறைந்த அளவிலான முடிவு; செயல்திறன் உறுதி அல்ல.",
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
    numberOfPlants: "தாவரங்களின் எண்ணிக்கை",
    quantityHelp: "1 ஏக்கர் = 100 சென்ட் = 43,560 சதுர அடி; 1 சென்ட் = 435.6 சதுர அடி. தாவர எண்ணிக்கைக்கு ஒரு தாவரத்திற்கான வீதம் மட்டுமே பயன்படுத்தப்படும்.",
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
    candidateCalculation: "இந்த மதிப்பீடு மாதிரியின் சாத்தியமான நோய் கணிப்பைப் பயன்படுத்துகிறது. சிகிச்சை செய்வதற்கு முன் நோயை உறுதிப்படுத்தி, தற்போதைய தயாரிப்பு லேபிளைப் பின்பற்றவும்.",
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

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [calculatorQuantity, setCalculatorQuantity] = useState("");
  const [calculatorMode, setCalculatorMode] = useState<"acres" | "cents" | "plants">("acres");
  const [calculatorTouched, setCalculatorTouched] = useState(false);
  const [selectedRateId, setSelectedRateId] = useState<number | null>(null);
  const [calculatorCrops, setCalculatorCrops] = useState<CropOption[]>([]);
  const [calculatorDiseases, setCalculatorDiseases] = useState<DiseaseOption[]>([]);
  const [calculatorCrop, setCalculatorCrop] = useState("");
  const [calculatorDiseaseId, setCalculatorDiseaseId] = useState<number | null>(null);
  const [calculatorDiseaseDetails, setCalculatorDiseaseDetails] = useState<CalculatorDiseaseDetails | null>(null);
  const [calculatorDiseaseLoadError, setCalculatorDiseaseLoadError] = useState(false);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyCropFilter, setHistoryCropFilter] = useState("");
  const [historyDateFilter, setHistoryDateFilter] = useState<"all" | "7" | "30">("all");
  const [historyFilterTimestamp, setHistoryFilterTimestamp] = useState(0);
  const [historySort, setHistorySort] = useState<"newest" | "oldest">("newest");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window === "undefined") {
      return "en";
    }

    const savedLanguage = sessionStorage.getItem("plant-guard-language");
    return savedLanguage === "ta" ? "ta" : "en";
  });
  const [messages, setMessages] = useState<
    { sender: "bot" | "user"; text: string }[]
  >([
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

  const t = translations[language];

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
    try {
      const response = await fetch(`${API_BASE_URL}/api/history`);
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
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/history`)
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
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_BASE_URL}/api/crops`).then((response) => response.json()),
      fetch(`${API_BASE_URL}/api/diseases`).then((response) => response.json()),
    ]).then(([cropData, diseaseData]) => {
      if (!active) return;
      setCalculatorCrops(Array.isArray(cropData.crops) ? cropData.crops : []);
      setCalculatorDiseases(Array.isArray(diseaseData.diseases) ? diseaseData.diseases : []);
    }).catch(() => {
      // The prediction context remains available if database lists cannot load.
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!result || calculatorDiseaseId === null || calculatorDiseaseId === result.disease.id) {
      return;
    }

    let active = true;
    fetch(`${API_BASE_URL}/api/diseases/${calculatorDiseaseId}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.treatments) || data.crop_name !== calculatorCrop) {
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
    sessionStorage.setItem("plant-guard-language", language);
    document.documentElement.lang = language === "ta" ? "ta" : "en";
  }, [language]);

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

  const notificationCount = notifications.length;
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
    setNotificationsLoading(true);
    setNotificationsError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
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

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/upload`,
        {
          method: "POST",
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

  const calculatorUsesPrediction = result?.disease.id !== null
    && result?.disease.id === calculatorDiseaseId;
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
    result
    && calculatorDiseaseId !== null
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

  const sendChatMessage = async () => {
    const message = chatMessage.trim();

    if (!message || chatLoading) {
      return;
    }

    setMessages((current) => [
      ...current,
      {
        sender: "user",
        text: message,
      },
      {
        sender: "bot",
        text: t.chatThinking,
      },
    ]);

    setChatMessage("");
    setChatLoading(true);

    const startedAt = Date.now();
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
          language,
        }),
      });

      const data = await response.json();

      if (language === "ta") {
        console.log("[chat:ta] response", {
          status: response.status,
          elapsedMs: Date.now() - startedAt,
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
          };
        }

        return updated;
      });
    } catch (err) {
      console.error(err);

      if (language === "ta") {
        console.log("[chat:ta] error", {
          elapsedMs: Date.now() - startedAt,
        });
      }

      setMessages((current) => {
        const updated = [...current];
        const botIndex = findPendingBotMessageIndex(updated, t.chatThinking);

        if (botIndex >= 0) {
          updated[botIndex] = {
            sender: "bot",
            text: "I could not reach the Plant Guard AI assistant right now. Please try again in a moment.",
          };
        }

        return updated;
      });
    } finally {
      setChatLoading(false);
    }
  };

  const diseaseData = result
    ? {
        plant: getLocalizedDisplayName(result.disease.crop_name, language),
        disease: getLocalizedDisplayName(result.disease.name, language),
      }
    : null;

  const displayableDiseaseGuidance = result ? getDisplayableDiseaseGuidance(result) : null;
  const diseaseInfo: DatabaseDiseaseInfo | null = displayableDiseaseGuidance
    ? {
        about: displayableDiseaseGuidance.about,
        symptoms: displayableDiseaseGuidance.symptoms,
        causes: displayableDiseaseGuidance.causes,
        treatment: displayableDiseaseGuidance.treatments,
        prevention: displayableDiseaseGuidance.prevention,
      }
    : null;

  const noVerifiedGuidance = getGuidanceUnavailableMessage(language);
  const diagnosisDisclaimer = language === "ta"
    ? "இது ஒரு AI மாதிரி கணிப்பு மட்டுமே; உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல."
    : "This is an AI model prediction, not a confirmed diagnosis.";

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

            <div className="relative">
              <button
                onClick={async () => {
                  const nextState = !notificationsOpen;
                  setNotificationsOpen(nextState);

                  if (nextState && notifications.length === 0 && !notificationsLoading) {
                    await fetchNotifications();
                  }
                }}
                className="relative inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-green-50"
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
                <div className="absolute right-0 top-14 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">

                  <div className="flex items-center justify-between border-b p-4">
                    <div>
                      <h3 className="font-bold text-slate-800">
                        {t.notifications}
                      </h3>

                      <p className="text-xs text-slate-500">
                        {t.notificationsSubtitle}
                      </p>
                    </div>

                    <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-700">
                      {notificationCount}
                    </span>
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
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t bg-slate-50 p-3 text-center">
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
            <Badge className="mb-5">{t.heroBadge}</Badge>
            <h1>{t.heroMain}</h1>
            <p className="pg-hero-subtitle">{t.heroSubtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={() => scrollToSection("analyzer")}>{t.heroCTA}</Button>
              <Button variant="secondary" onClick={() => scrollToSection("how-it-works")}>{t.heroSecondary}</Button>
            </div>
            <div className="pg-hero-points" aria-label={t.guidanceAvailabilityNote}>
              <span><i aria-hidden="true" />{t.modelClassesSummary}</span>
              <span><i aria-hidden="true" />{t.verifiedOnly}</span>
              <span><i aria-hidden="true" />{t.fieldLimitSummary}</span>
            </div>
          </div>
          <Card className="pg-hero-card">
            <div className="pg-hero-art">
              <div className="pg-hero-art-label">{t.plantHealthScanner}</div>
              <svg viewBox="0 0 420 360" role="img" aria-label={t.heroIllustration}>
                <path d="M206 315 C206 243 200 174 173 94" fill="none" stroke="#d6e8d8" strokeWidth="8" strokeLinecap="round" />
                <path d="M206 256 C151 245 105 213 93 164 C150 158 194 186 206 256Z" fill="#82b98b" />
                <path d="M196 210 C239 191 277 152 281 106 C229 114 198 148 196 210Z" fill="#a5cb9d" />
                <path d="M210 291 C257 277 299 243 310 202 C263 201 224 230 210 291Z" fill="#5a9e6d" />
                <path d="M206 256 L119 172 M198 207 L265 121 M212 282 L294 216" stroke="#e3f0e2" strokeWidth="4" strokeLinecap="round" />
                <ellipse cx="316" cy="85" rx="50" ry="18" fill="#ffffff" opacity=".2" transform="rotate(-34 316 85)" />
                <circle cx="104" cy="87" r="34" fill="#ffffff" opacity=".12" />
                <circle cx="346" cy="276" r="20" fill="#ffffff" opacity=".1" />
              </svg>
              <div className="pg-hero-visual-caption">{t.guidanceAvailabilityNote}</div>
            </div>
          </Card>
        </div>
      </section>

      <section className="pg-facts-strip" aria-label="Platform notes">
        <div><strong>38</strong><span>{t.modelClassesSummary}</span></div>
        <div><strong>Source</strong><span>{t.verifiedOnly}</span></div>
        <div><strong>Review</strong><span>{t.fieldLimitSummary}</span></div>
      </section>

      {/* ANALYZER */}
      <section
        id="analyzer"
        className="scroll-mt-24 px-5 py-20 lg:py-24"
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

          <div className="mt-12 rounded-[2rem] border border-slate-200 bg-white p-5 shadow-xl md:p-8">

            {/* UPLOAD CARD */}
            <div
              className={`rounded-[1.5rem] border-2 border-dashed p-8 text-center transition-colors md:p-12 ${isDraggingFile ? "border-green-600 bg-green-100" : "border-green-200 bg-gradient-to-br from-green-50 to-emerald-50"}`}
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

              <label className="mt-7 inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-green-700 px-7 py-4 font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-green-800">
                <Upload size={18} strokeWidth={1.8} aria-hidden="true" />
                {t.chooseImage}

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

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
                  <img
                    src={preview}
                    alt={language === "ta" ? "தேர்ந்தெடுக்கப்பட்ட தாவர இலை" : "Selected plant leaf"}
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
      {result && diseaseData && diseaseInfo && (
        <section
          id="result"
          ref={resultSectionRef}
          className="scroll-mt-24 bg-slate-100 px-5 py-20"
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
            <div className="mt-12 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-xl">

              <div className="bg-gradient-to-br from-green-700 to-emerald-600 p-8 text-center text-white md:p-12">

                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-white">
                  <Leaf size={30} strokeWidth={1.7} aria-hidden="true" />
                </div>

                <p className="mt-5 text-sm font-bold uppercase tracking-widest text-green-100">
                  {t.candidateCondition}
                </p>

                <h2 className="mt-2 text-4xl font-black md:text-5xl">
                  {(result.uncertain ?? result.is_uncertain)
                    ? t.uncertainResult
                    : result.is_healthy ? t.healthyResult : diseaseData.disease}
                </h2>

                <p className="mt-4 text-lg text-green-50">
                  {result.is_healthy && !result.is_uncertain ? t.possibleHealthyCrop : t.candidateCrop}{" "}
                  <span className="font-bold">
                    {diseaseData.plant}
                  </span>
                </p>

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

                  <p className="mt-3 text-sm text-slate-600">
                    {result.is_uncertain ? t.uncertainResultNote : result.uncertainty_warning || (language === "ta"
                      ? "இந்த மதிப்பெண் அளவுத்திருத்தம் செய்யப்பட்ட நிகழ்தகவு அல்ல. முடிவை அறிகுறிகளுடன் ஒப்பிட்டு சரிபார்க்கவும்."
                      : "This score is not a calibrated probability. Check the result against visible symptoms.")}
                  </p>
                  {result.is_uncertain && (
                    <p className="mt-2 text-sm font-medium text-slate-700">
                      {t.modelCandidateLabel} {diseaseData.disease}
                    </p>
                  )}
                  {result.is_healthy && !result.is_uncertain && (
                    <p className="mt-2 text-sm font-medium text-amber-800">
                      {t.healthyResultNote}
                    </p>
                  )}
                  {result.history_warning && (
                    <p className="mt-2 text-sm text-amber-700">{result.history_warning}</p>
                  )}

                </div>

                {result.top_predictions && result.top_predictions.length > 0 && (
                  <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
                    <h3 className="text-lg font-bold text-slate-900">
                      {t.topModelPredictions}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {t.topModelPredictionsNote}
                    </p>
                    <ol className="mt-4 space-y-3">
                      {result.top_predictions.slice(0, 3).map((item, index) => {
                        const label = getLocalizedDisplayName(item.condition || item.display_name || item.class, language);
                        return (
                          <li key={`${item.class}-${index}`} className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3">
                            <span className="font-medium text-slate-800">
                              {index + 1}. {label}
                            </span>
                            <span className="shrink-0 text-sm font-semibold text-slate-700">
                              {(item.score ?? item.confidence).toFixed(2)}%
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}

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

            {/* INFO CARDS */}
            <div className="mt-8 grid gap-6 md:grid-cols-2">

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-md">
                <div className="flex items-center gap-3">
                  <BookOpen size={22} className="text-[var(--pg-brand-700)]" aria-hidden="true" />
                  <h3 className="text-xl font-black">
                    {t.aboutCondition}
                  </h3>
                </div>

                <p className="mt-5 leading-7 text-slate-600">
                  {diseaseInfo.about || noVerifiedGuidance}
                </p>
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

                        <span>
                          <strong>{symptom.name}</strong>
                          {symptom.description
                            ? ` — ${symptom.description}`
                            : ""}
                        </span>
                      </li>
                    )
                  ) : <li className="text-slate-500">{noVerifiedGuidance}</li>}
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
                      <span>
                        <strong>{cause.name}</strong>
                        {cause.description
                          ? ` — ${cause.description}`
                          : ""}
                      </span>
                    </li>
                  )) : <li className="text-slate-500">{noVerifiedGuidance}</li>}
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

                      {treatment.application_rates.length > 0 && (
                        <div className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">
                          <p className="font-bold text-orange-900">
                            {t.applicationRates}
                          </p>
                          <ul className="mt-2 space-y-2">
                            {treatment.application_rates.map((rate) => (
                              <li key={rate.id}>
                                <strong>{rate.application_method}:</strong>{" "}
                                {rate.rate ?? "Not specified"}{" "}
                                {rate.measurement_unit}
                                {rate.basis ? ` (${rate.basis})` : ""}
                                {rate.notes ? ` — ${rate.notes}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))}

                  {diseaseInfo.treatment.length === 0 && (
                    <p className="text-slate-500">
                      {language === "ta"
                        ? "சரிபார்க்கப்பட்ட சிகிச்சை தகவல் கிடைக்கவில்லை."
                        : "No verified treatment information is available."}
                    </p>
                  )}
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

                        <span>
                          <strong>{item.title}</strong>
                          {item.description
                            ? ` — ${item.description}`
                            : ""}
                        </span>
                      </li>
                    )
                  ) : <li className="text-slate-500">{noVerifiedGuidance}</li>}
                </ul>
              </div>

            </div>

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
                      setCalculatorMode(event.target.value as "acres" | "cents" | "plants");
                      setSelectedRateId(null);
                    }}
                    className="mb-5 w-full rounded-2xl border border-slate-300 bg-white px-5 py-4 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-100"
                  >
                    <option value="acres">{t.acres}</option>
                    <option value="cents">{t.cents}</option>
                    <option value="plants">{t.numberOfPlants}</option>
                  </select>

                  <label htmlFor="affected-area" className="mb-3 block text-sm font-bold text-slate-700">
                    {t.affectedArea} ({calculatorMode === "acres" ? t.acres : calculatorMode === "cents" ? t.cents : t.numberOfPlants})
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
                      {calculatorMode === "acres" ? t.acres : calculatorMode === "cents" ? t.cents : t.numberOfPlants}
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
                      value={activeCalculatorCrop}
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
                      value={calculatorDiseaseId ?? ""}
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
                                : selectedRate.displayBasis || selectedRate.basis || "ஒரு அலகுக்கு"
                              : selectedRate.displayBasis || selectedRate.basis || "per unit"}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="font-bold text-slate-700">{t.enteredQuantity}</p>
                          <p className="mt-1 text-base font-black text-slate-900">
                            {calculatorQuantity || "0"} {calculatorMode === "acres" ? t.acres : calculatorMode === "cents" ? t.cents : t.numberOfPlants}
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

      {/* SAVED PREDICTIONS */}
      <section id="history" className="scroll-mt-24 bg-slate-50 px-5 py-20">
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
              {t.historyError}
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
                      <img
                        src={`${API_BASE_URL}/${item.image_url.replace(/^\/+/, "")}`}
                        alt={`Saved plant image for ${item.disease_name} prediction`}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900">{item.disease_name}</h3>
                          <p className="mt-1 text-sm text-slate-600">{item.crop_name}</p>
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">
                          {t.modelConfidence}: {item.confidence === null ? "—" : `${item.confidence.toFixed(2)}%`}
                        </span>
                      </div>
                      <p className="mt-4 text-xs text-slate-500">
                        {item.created_at
                          ? new Date(item.created_at).toLocaleString(language === "ta" ? "ta-IN" : "en-US")
                          : "—"}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
              </ul>}
            </>
          )}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section
        id="how-it-works"
        className="scroll-mt-24 bg-white px-5 py-24"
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
      <section className="bg-slate-50 px-5 py-24">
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

      {/* ABOUT */}
<section
  id="about"
  className="scroll-mt-24 bg-white px-5 py-24"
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
      <section className="px-5 py-20">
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
      <footer className="border-t border-slate-800 bg-slate-950 px-5 py-10 text-white md:py-12">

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
            <h3 className="font-bold">
              {t.projectLink}
            </h3>

            <p className="mt-4 text-sm leading-6 text-slate-400">
              B.Tech Artificial Intelligence & Data Science
            </p>

            <p className="mt-3 text-sm text-slate-500">
              {t.miniProject}
            </p>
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

      {/* CHATBOT */}
      {chatOpen && (
        <div className="fixed bottom-24 right-5 z-[60] flex h-[520px] w-[350px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:right-7">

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
                    {t.chatInline}
                  </div>
                </div>

              </div>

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
                      ? "rounded-br-md bg-green-700 text-white"
                      : "rounded-bl-md bg-white text-slate-700 shadow-sm"
                  }`}
                >
                  {message.text}
                </div>

              </div>
            ))}

          </div>

          {/* CHAT INPUT */}
          <div className="border-t bg-white p-3">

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

              <button
                onClick={sendChatMessage}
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
        className="fixed bottom-6 right-5 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-green-700 text-white shadow-2xl shadow-green-900/30 transition hover:scale-105 hover:bg-green-800 sm:right-7"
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
