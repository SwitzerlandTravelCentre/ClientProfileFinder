export const sliderConfigVersion = 2;
export const templateVersion = 1;
export const sliders = [
  [
    "hotel_style",
    "Hotel Style",
    "Contemporary Design",
    "Timeless Elegance",
    true,
    "Your client appreciates contemporary design, clean lines and modern comfort.",
    "Your client enjoys a combination of contemporary comfort and timeless hospitality.",
    "Your client is drawn to timeless elegance, classic hospitality and distinctive historic surroundings.",
  ],
  [
    "culinary_style",
    "Culinary Style",
    "Refined Gastronomy",
    "Authentic Flavors",
    false,
    "Refined dining and exceptional culinary experiences are an important part of the journey.",
    "Your client appreciates both sophisticated dining and genuine local food traditions.",
    "Authentic regional flavours and local culinary traditions appeal to your client.",
  ],
  [
    "preferred_environment",
    "Preferred Environment",
    "Urban Energy",
    "Natural Serenity",
    true,
    "Your client enjoys the energy of Swiss towns and cities, including culture, architecture and lively surroundings.",
    "Your client appreciates a balance between vibrant Swiss destinations and peaceful natural landscapes.",
    "Your client is drawn to quieter landscapes, mountains, lakes and time away from busy surroundings.",
  ],
  [
    "experience_style",
    "Experience Style",
    "Swiss Icons",
    "Hidden Switzerland",
    true,
    "Switzerland's celebrated landmarks and iconic experiences are important to your client.",
    "Your client enjoys combining famous Swiss highlights with less familiar discoveries.",
    "Your client is curious about hidden places, local stories and experiences beyond the familiar tourist routes.",
  ],
  [
    "travel_pace",
    "Travel Pace",
    "Experience More",
    "Stay Longer",
    true,
    "Your client enjoys discovering many places and making the most of each day.",
    "Your client appreciates a comfortable pace that combines discovery and relaxation.",
    "Your client prefers time to settle into beautiful places rather than changing locations too frequently.",
  ],
  [
    "way_of_travelling",
    "Way of Travelling",
    "Private Touring",
    "Scenic Rail",
    false,
    "Your client appreciates the comfort, privacy and flexibility of private touring.",
    "Your client enjoys a thoughtful combination of private travel and Switzerland's scenic railway journeys.",
    "Scenic railway journeys are likely to be an important highlight of your client's Switzerland experience.",
  ],
  [
    "daily_rhythm",
    "Daily Rhythm",
    "Relax & Recharge",
    "Explore & Engage",
    false,
    "Your client values peaceful moments, beautiful surroundings and time to relax.",
    "Your client's ideal days combine relaxation with rewarding experiences.",
    "Your client enjoys active discovery and meaningful experiences throughout the day.",
  ],
  [
    "social_atmosphere",
    "Social Atmosphere",
    "At the Heart of It",
    "Away from It All",
    false,
    "Your client appreciates lively places, social encounters and welcoming surroundings.",
    "Your client enjoys a combination of lively experiences and private moments.",
    "Privacy, tranquillity and a sense of retreat are important to your client.",
  ],
  [
    "planning_style",
    "Planning Style",
    "Perfectly Curated",
    "Freedom to Discover",
    false,
    "Your client appreciates carefully arranged travel where the details have been taken care of.",
    "Your client values thoughtful preparation with some room for spontaneous discoveries.",
    "Your client enjoys flexibility and the freedom to discover places spontaneously.",
  ],
  [
    "meaning_of_luxury",
    "Meaning of Luxury",
    "Exceptional Comfort",
    "Personal Access",
    true,
    "Exceptional comfort, beautiful accommodation and attentive service shape your client's idea of luxury.",
    "For your client, luxury combines outstanding comfort with memorable personal experiences.",
    "Exclusive access, personal encounters and unusual experiences are particularly important to your client.",
  ],
].map(([id, label, left, right, featured, l, b, r], order) => ({
  id: id as string,
  label: label as string,
  left: left as string,
  right: right as string,
  featured: featured as boolean,
  enabled: true,
  order,
  templates: [l, b, r] as string[],
}));
// Historical snapshots keep `answered`; new writes use explicit unknown values.
export type Answer =
  | { value: number; isUnknown: boolean; answered?: never }
  | { value: number; answered: boolean; isUnknown?: never };
export type Answers = Record<string, Answer>;
export const isKnown = (answer: Answer | undefined) =>
  !!answer &&
  (typeof answer.isUnknown === "boolean"
    ? !answer.isUnknown
    : answer.answered === true);
export const defaultAnswers = (): Answers =>
  Object.fromEntries(
    sliders
      .filter((s) => s.enabled)
      .map((s) => [s.id, { value: 50, isUnknown: false }]),
  );
export const normalizeAnswers = (answers: Answers): Answers =>
  Object.fromEntries(
    sliders.map((s) => [
      s.id,
      { value: answers[s.id]?.value ?? 50, isUnknown: !isKnown(answers[s.id]) },
    ]),
  );
