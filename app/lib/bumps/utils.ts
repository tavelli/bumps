import type {EventLegend} from "./model";

export function formatClimbCategory(category: string) {
  return category === "HC" ? category : `Cat. ${category}`;
}

export const getRiderCategory = (
  birthYear: number,
  gender: string,
  targetYear = 2026,
) => {
  const age = targetYear - birthYear;
  const genderSuffix = gender === "M" ? "Men" : "Women";
  let ageGroup = "";

  if (age < 20) {
    ageGroup = "Under 20";
  } else if (age >= 20 && age <= 29) {
    ageGroup = "20-29";
  } else if (age >= 30 && age <= 39) {
    ageGroup = "30-39";
  } else if (age >= 40 && age <= 49) {
    ageGroup = "40-49";
  } else if (age >= 50 && age <= 50) {
    ageGroup = "50-59";
  } else if (age >= 60 && age <= 69) {
    ageGroup = "60-69";
  } else if (age >= 70 && age <= 79) {
    ageGroup = "70-79";
  } else {
    ageGroup = "80+";
  }

  return `${ageGroup} ${genderSuffix}`;
};

const RACES_BY_YEAR: Record<number, number> = {
  2026: 4,
  2025: 4,
  2024: 4,
  2023: 3,
};

export const getRacesCountForYear = (year: number): number => {
  return RACES_BY_YEAR[year] ?? 5;
};

export function formatRaceTime(time: string) {
  if (!time) return "--:--";
  return time.replace(/^00:/, "").replace(/^0(?=\d:)/, "");
}

export const getOnlyTopLegends = (
  data: EventLegend[],
  field: keyof Pick<
    EventLegend,
    | "appearance_count"
    | "total_event_points"
    | "overall_wins"
    | "max_age_attained"
    | "min_age_attained"
  >,
): EventLegend[] => {
  return data.reduce(
    (acc, current) => {
      // 1. If this is the first item or higher than our current max
      if (current[field] > acc.max) {
        return {
          max: current[field],
          items: [current], // Start a new list
        };
      }

      // 2. If this matches our current max, add to the "Tie" list
      if (current[field] === acc.max && acc.max !== 0) {
        return {
          ...acc,
          items: [...acc.items, current],
        };
      }

      // 3. Otherwise, just keep what we have
      return acc;
    },
    {max: 0, items: [] as EventLegend[]},
  ).items;
};

export const formatOrdinal = (n: number, locale = "en-US"): string => {
  const rules = new Intl.PluralRules(locale, {type: "ordinal"});
  const suffix: Record<string, string> = {
    one: "st",
    two: "nd",
    few: "rd",
    other: "th",
  };
  // A mapping is needed because the 'select' result is a category ('one', 'two', etc.), not the suffix itself.
  const category = rules.select(n);
  return n + (suffix[category] || "th");
};

export const ALL_EVENTS_QUERY = `query Events {
    allEvents {
      activeEvent
      date
      location
      title
      registration
      results
      note
      category
      gradient
      distance
      elevationGain
      gradientProfile {
        url
      }
      aiCoverPhotoAlt {
        url
      }
      slug
    }
}`;

export const ACTIVE_EVENTS_QUERY = `query Events {
    allEvents(filter: {activeEvent: {eq: "true"}}) {
      date
      location
      title
      registration
      results
      note
      category
      gradient
      distance
      elevationGain
      gradientProfile {
        url
      }
      aiCoverPhotoAlt {
        url
      }
      slug
    }
}`;
