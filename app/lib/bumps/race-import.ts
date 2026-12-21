export type Division = "M" | "W" | "NB";

export interface TimingEntry {
  row_number: number;
  name: string;
  birth_year: number | null;
  birth_date: string | null;
  time_ms: number;
  gender_hint?: Division;
}

export interface MatchRider {
  id: number;
  name: string;
  gender: Division | null;
  birth_year: number | null;
  birth_date: string | null;
  aliases: string[];
}

export function normalizeName(value: string) {
  return value.normalize("NFKD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase()
    .replace(new RegExp("[^\\p{L}\\p{N}]+", "gu"), " ").trim();
}

function csvRows(text: string) {
  const records: string[][] = [];
  let cells: string[] = [];
  let field = "";
  let quoted = false;
  let closedQuote = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += character;
      }
      continue;
    }

    if (character === "," || character === "\r" || character === "\n") {
      cells.push(field.trim());
      field = "";
      closedQuote = false;
      if (character !== ",") {
        records.push(cells);
        cells = [];
        if (character === "\r" && text[index + 1] === "\n") index++;
      }
    } else if (closedQuote && character.trim()) {
      throw new Error("The CSV contains text after a closing quote.");
    } else if (character === '"') {
      if (field.trim()) throw new Error("The CSV contains an unexpected quote.");
      field = "";
      quoted = true;
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("The CSV contains an unclosed quote.");
  if (field || cells.length > 0 || closedQuote) records.push([...cells, field.trim()]);
  return records;
}

export function isoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

function parseBirthDate(value: string) {
  const usDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  return isoDate(usDate ? `${usDate[3]}-${usDate[1].padStart(2, "0")}-${usDate[2].padStart(2, "0")}` : value);
}

export function parseTime(value: string) {
  if (!/^(?:\d{1,2}:)?\d{1,3}:\d{2}(?:\.\d{1,3})?$/.test(value)) return 0;
  const parts = value.split(":");
  const seconds = Number(parts.pop());
  const minutes = Number(parts.pop());
  const hours = Number(parts[0] ?? 0);
  if (seconds >= 60 || (parts.length && minutes >= 60)) return 0;
  return (hours * 60 + minutes) * 60_000 + Math.round(seconds * 1000);
}

function genderHint(value: string): Division | undefined {
  switch (value.trim().toLowerCase()) {
    case "male": case "men": case "man": case "m": return "M";
    case "female": case "women": case "woman": case "f": case "w": return "W";
    case "nonbinary": case "non-binary": case "non binary": case "nb": case "x": return "NB";
    default: return undefined;
  }
}

export function initialRiderSelection(row: {hint?: Division; suggestedIds: number[]; automaticId: number | null}, allowNB: boolean) {
  if (row.automaticId !== null) return String(row.automaticId);
  if (!row.hint || row.suggestedIds.length || (row.hint === "NB" && !allowNB)) return "";
  return `new:${row.hint}`;
}

export function hasGenderConflict(hint: Division | undefined, selection: string, division?: Division) {
  return Boolean(hint && division && selection && !selection.startsWith("new:") && hint !== division);
}

export function parseTimingCsv(text: string, year: number, timeColumn = "") {
  const rows = csvRows(text.replace(/^\uFEFF/, ""));
  const headerKey = (value: string) => normalizeName(value).replace(/ /g, "");
  const header = (rows.shift() ?? []).map(headerKey);
  const column = (...aliases: string[]) => header.findIndex(value => aliases.includes(value));
  const name = column("ridername", "fullname", "name", "rider");
  const first = column("firstname", "givenname", "first");
  const last = column("lastname", "surname", "last", "familyname");
  const timeHeaders = ["time", "result", "finishtime", "overalltime", "elapsedtime", "chiptime", "guntime"];
  const selectedTimeHeader = headerKey(timeColumn);
  if (["division", "gender", "sex", "category"].includes(selectedTimeHeader)) {
    throw new Error("Choose a finish-time column.");
  }
  if (!timeColumn && header.filter(value => timeHeaders.includes(value)).length > 1) {
    throw new Error("The file has multiple timing columns. Enter the header of the time column to use.");
  }
  const time = timeColumn ? column(selectedTimeHeader) : column(...timeHeaders);
  const gender = column("gender");
  const sex = column("sex");
  const age = column("age", "racingage", "ageasofdec31", "ageasofdecember31", "ageasof1231");
  const dob = column("dob", "birthdate", "dateofbirth");
  const status = column("status", "finishstatus");
  if (time < 0 || (name < 0 && (first < 0 || last < 0))) {
    throw new Error("Include a rider name (or first and last name columns) and a finish time.");
  }

  const entries: TimingEntry[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const [index, row] of Array.from(rows.entries())) {
    if (row.every(value => !value)) continue;
    const rowNumber = index + 2;
    const value = (position: number) => row[position] ?? "";
    if ([value(time), value(status)].some(field => /^(dns|dnf)$/i.test(field))) {
      skipped++;
      continue;
    }
    if (row.length !== header.length) throw new Error(`Check the number of columns in row ${rowNumber}.`);
    const riderName = name < 0 ? `${value(first)} ${value(last)}`.trim() : value(name);
    const timeMs = parseTime(value(time));
    const birthDate = value(dob) ? parseBirthDate(value(dob)) : null;
    // A season age is the age on December 31. Never invent a month or day.
    const seasonAge = value(dob) ? "" : value(age);
    if (seasonAge && (!/^\d{1,3}$/.test(seasonAge) || Number(seasonAge) > 125)) {
      throw new Error(`Check the age on row ${rowNumber}. Use age on December 31 of ${year}.`);
    }
    const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : seasonAge ? year - Number(seasonAge) : null;
    if (!riderName || riderName.length > 200 || !normalizeName(riderName)) throw new Error(`Check the rider name on row ${rowNumber}.`);
    if (!timeMs) throw new Error(`Check the finish time on row ${rowNumber}.`);
    if ((value(dob) && !birthDate)
      || (birthYear !== null && (birthYear > year || birthYear < year - 125))) {
      throw new Error(`Check the date of birth on row ${rowNumber}.`);
    }

    const key = timingEntryKey({name: riderName, birth_date: birthDate, time_ms: timeMs});
    if (seen.has(key)) throw new Error(`Row ${rowNumber} appears to duplicate another result in the file.`);
    seen.add(key);
    const hint = genderHint(value(gender) || value(sex));
    entries.push({row_number: rowNumber, name: riderName, birth_year: birthYear, birth_date: birthDate,
      time_ms: timeMs, ...(hint ? {gender_hint: hint} : {})});
  }
  if (!entries.length || entries.length > 1000) throw new Error("Upload between 1 and 1,000 timed finishers per race.");
  return {entries, skipped};
}

export function timingEntryKey(entry: Pick<TimingEntry, "name" | "birth_date" | "time_ms">) {
  return JSON.stringify([normalizeName(entry.name), entry.birth_date, entry.time_ms]);
}

function namePairs(value: string) {
  const letters = Array.from(value);
  return new Set(letters.slice(1).map((letter, index) => letters[index] + letter));
}

function indexedName(value: string) {
  const name = normalizeName(value);
  const parts = name.split(" ");
  return {name, first: parts[0], last: parts.length > 1 ? parts.at(-1) : undefined, pairs: namePairs(name)};
}

function similarPart(a?: string, b?: string) {
  if (!a || !b) return false;
  if (a === b) return true;
  const left = namePairs(a);
  const right = namePairs(b);
  let shared = 0;
  for (const pair of Array.from(left)) if (right.has(pair)) shared++;
  return shared > 0 && 2 * shared >= 0.4 * (left.size + right.size);
}

export function matchRiders(entries: TimingEntry[], riders: MatchRider[]) {
  const indexed = riders.map(rider => ({
    rider,
    names: [rider.name, ...rider.aliases].map(indexedName),
  }));
  return entries.map(entry => {
    const source = indexedName(entry.name);
    const pairs = Array.from(source.pairs);
    const ranked = indexed.flatMap(({rider, names}) => {
      if (!rider.gender) return [];
      const birthDateMatches = Boolean(entry.birth_date && rider.birth_date === entry.birth_date);
      const birthYearMatches = Boolean(entry.birth_year && rider.birth_year === entry.birth_year);
      const exactName = names.some(candidate => candidate.name === source.name);
      const nameScore = exactName ? 1 : Math.max(...names.map(candidate => {
        const count = pairs.length + candidate.pairs.size;
        const shared = pairs.reduce((sum, pair) => sum + Number(candidate.pairs.has(pair)), 0);
        const similarity = count ? 2 * shared / count : 0;
        // Age supports spelling variations, but a shared first or last name alone is weak evidence.
        if (birthDateMatches) return similarity;
        if (similarity < (birthYearMatches ? 0.6 : 0.8)) return 0;
        return similarPart(source.first, candidate.first) && similarPart(source.last, candidate.last) ? similarity : 0;
      }));
      if (!nameScore && !birthDateMatches) return [];
      return [{
        id: rider.id,
        score: nameScore + (birthDateMatches ? 1 : birthYearMatches ? 0.35 : 0),
        exact: exactName && birthDateMatches,
        // Race-day ages can differ by one year from December 31 ages.
        ageMatch: exactName && entry.gender_hint === rider.gender &&
          (!entry.birth_date || !rider.birth_date) &&
          entry.birth_year != null && rider.birth_year != null &&
          Math.abs(entry.birth_year - rider.birth_year) <= 1,
      }];
    }).sort((a, b) => b.score - a.score || a.id - b.id);
    const exact = ranked.filter(candidate => candidate.exact);
    const automatic = exact.length === 1 ? exact[0]
      : ranked.length === 1 && ranked[0].ageMatch ? ranked[0] : null;
    return {suggestedIds: ranked.slice(0, 5).map(candidate => candidate.id), automaticId: automatic?.id ?? null};
  });
}

export function formatTime(milliseconds: number) {
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor(milliseconds / 60_000) % 60;
  const seconds = String(Math.floor(milliseconds / 1000) % 60).padStart(2, "0");
  const fraction = String(milliseconds % 1000).padStart(3, "0").replace(/0+$/, "");
  return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${seconds}${fraction ? `.${fraction}` : ""}`;
}
