// Source-backed visual checks for the six pairs in Document 2. These cues are
// educational only: overlapping symptoms require field or lab confirmation.
const comparisons = [
  {
    classes: ["class_29", "class_32"], crop: "Tomato",
    title: { en: "Early blight or Septoria leaf spot?", ta: "ஆரம்ப கருகல் அல்லது செப்டோரியா இலைப்புள்ளியா?" },
    cues: {
      en: ["Early blight often makes larger spots with concentric target-like rings, commonly on older lower leaves.", "Septoria often makes many smaller spots with pale gray/tan centers and tiny dark fruiting dots."],
      ta: ["ஆரம்ப கருகலில், குறிப்பாக கீழ் முதிர்ந்த இலைகளில், வளைய வடிவ பெரிய புள்ளிகள் காணப்படலாம்.", "செப்டோரியாவில் சிறிய புள்ளிகளின் நடுவில் வெளிர் சாம்பல்/பழுப்பு பகுதியும் சிறிய கரும்புள்ளிகளும் இருக்கலாம்."],
    }, sources: ["https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato", "https://apps.extension.umn.edu/garden/diagnose/plant/vegetable/tomato/leavesspots.html"],
  },
  {
    classes: ["class_29", "class_34"], crop: "Tomato",
    title: { en: "Early blight or target spot?", ta: "ஆரம்ப கருகல் அல்லது இலக்கு புள்ளி நோயா?" },
    cues: {
      en: ["Both can form target-like rings; symptoms overlap and a photo alone may not distinguish them.", "Compare lesion position and the full plant pattern; use a local plant clinic when uncertain."],
      ta: ["இரண்டிலும் இலக்கு போன்ற வளையங்கள் தோன்றலாம்; அறிகுறிகள் ஒத்ததால் புகைப்படம் மட்டும் போதாமல் இருக்கலாம்.", "புள்ளிகள் அமைந்த இடத்தையும் முழுத் தாவர அறிகுறிகளையும் ஒப்பிடுங்கள்; சந்தேகம் இருந்தால் உள்ளூர் தாவர நோய் ஆய்வகத்தை அணுகுங்கள்."],
    }, sources: ["https://extension.msstate.edu/sites/default/files/publications/P3175_web.pdf", "https://ask.ifas.ufl.edu/publication/pp351"],
  },
  {
    classes: ["class_29", "class_30"], crop: "Tomato",
    title: { en: "Early blight or late blight?", ta: "ஆரம்ப கருகல் அல்லது தாமத கருகலா?" },
    cues: {
      en: ["Early blight commonly starts as smaller round spots with concentric rings on older foliage.", "Late blight can cause larger irregular dark blotches; humid conditions may show pale growth at lesion edges/undersides."],
      ta: ["ஆரம்ப கருகல் பெரும்பாலும் கீழ் முதிர்ந்த இலைகளில் சிறிய வட்ட வளையப் புள்ளிகளாகத் தொடங்கும்.", "தாமத கருகலில் பெரிய ஒழுங்கற்ற கரும்புள்ளிகள் இருக்கலாம்; ஈரநிலையில் புள்ளி ஓரங்கள்/இலை அடிப்பகுதியில் வெளிர் வளர்ச்சி தோன்றலாம்."],
    }, sources: ["https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato", "https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/late-blight"],
  },
  {
    classes: ["class_20", "class_21"], crop: "Potato",
    title: { en: "Potato early blight or late blight?", ta: "உருளைக்கிழங்கு ஆரம்ப கருகல் அல்லது தாமத கருகலா?" },
    cues: {
      en: ["Early blight often shows concentric ring spots, first on older lower leaves.", "Late blight often has larger irregular lesions that are not limited by veins and can spread rapidly in cool, wet weather."],
      ta: ["ஆரம்ப கருகலில் முதலில் கீழ் முதிர்ந்த இலைகளில் வளையப் புள்ளிகள் காணப்படலாம்.", "தாமத கருகலில் நரம்புகளால் கட்டுப்படாத பெரிய ஒழுங்கற்ற புள்ளிகள் தோன்றி குளிர் ஈரநிலையில் வேகமாகப் பரவலாம்."],
    }, sources: ["https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato", "https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/late-blight"],
  },
  {
    classes: ["class_07", "class_09"], crop: "Corn",
    title: { en: "Gray leaf spot or northern corn leaf blight?", ta: "சாம்பல் இலைப்புள்ளி அல்லது வடக்கு மக்காச்சோள இலை கருகலா?" },
    cues: {
      en: ["Gray leaf spot lesions are typically rectangular and bounded by leaf veins.", "Northern leaf blight lesions are longer, canoe-shaped, and may extend several inches."],
      ta: ["சாம்பல் இலைப்புள்ளி பொதுவாக செவ்வகமாகவும் இலை நரம்புகளுக்குள் கட்டுப்பட்டும் இருக்கும்.", "வடக்கு இலை கருகல் நீளமான படகு வடிவப் புள்ளிகளாகவும் பல அங்குலம் நீளமாகவும் இருக்கலாம்."],
    }, sources: ["https://extension.umn.edu/agriculture/crop-production/corn/gray-leaf-spot-on-corn", "https://extension.umn.edu/agriculture/crop-production/corn/northern-corn-leaf-blight"],
  },
  {
    classes: ["class_07", "class_08"], crop: "Corn",
    title: { en: "Gray leaf spot or common rust?", ta: "சாம்பல் இலைப்புள்ளி அல்லது பொதுவான துருப்பிடிப்பு நோயா?" },
    cues: {
      en: ["Gray leaf spot forms flat gray/tan rectangular lesions aligned between veins.", "Common rust forms raised cinnamon-to-brown powdery pustules on both leaf surfaces."],
      ta: ["சாம்பல் இலைப்புள்ளி நரம்புகளுக்கிடையில் தட்டையான சாம்பல்/பழுப்பு செவ்வகப் புள்ளிகளாக இருக்கும்.", "பொதுவான துருப்பிடிப்பில் இரு இலைப் பக்கங்களிலும் உயர்ந்த பழுப்பு-செந்நிற தூள் கொப்புளங்கள் தோன்றும்."],
    }, sources: ["https://extension.umn.edu/agriculture/crop-production/corn/gray-leaf-spot-on-corn", "https://extension.umn.edu/agriculture/crop-production/corn/common-rust-on-corn"],
  },
];

export function getDifferentialGuidance(topPredictions) {
  const ids = (Array.isArray(topPredictions) ? topPredictions : [])
    .slice(0, 3).map((item) => item?.class_id).filter(Boolean);
  return comparisons.filter((item) => item.classes.every((id) => ids.includes(id)));
}

export function getDifferentialComparisons() {
  return comparisons;
}
