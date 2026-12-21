import test from "node:test";
import assert from "node:assert/strict";
import {parseTimingCsv, matchRiders, hasGenderConflict, initialRiderSelection} from "../app/lib/bumps/race-import.ts";

const parse = (gender) => parseTimingCsv(
  `First Name,Last Name,Gender,Division,Age,Result\nTest,Rider,${gender},Men,30,1:08:26`, 2026,
).entries[0];

test("gender hints and Result times parse independently of division and age", () => {
  for (const [value, expected] of [["Male","M"],["F","W"],["Women","W"],["Non-binary","NB"],["NB","NB"],["",""],["other",""]]) {
    const entry = parse(value);
    assert.equal(entry.gender_hint ?? "", expected);
    assert.equal(entry.time_ms, 4106000);
    assert.equal(entry.birth_year, 1996);
    assert.equal(entry.birth_date, null);
    assert.equal(entry.division, undefined);
  }
  const [entry] = parseTimingCsv("Name,Division,Time\nTest Rider,Male,20:00",2026).entries;
  assert.equal(entry.gender_hint, undefined);
});

test("file gender cannot change an exact rider match and flags conflicting existing records", () => {
  const rider = {id:1,name:"Test Rider",birth_date:"1995-01-01",birth_year:1995,gender:"NB",aliases:[]};
  const [match] = matchRiders([{...parse("Male"),birth_date:rider.birth_date}], [rider]);
  assert.equal(match.automaticId,1);
  assert.equal(hasGenderConflict("M","1","NB"),true);
  assert.equal(hasGenderConflict("NB","1","NB"),false);
  assert.equal(hasGenderConflict(undefined,"1","NB"),false);
  assert.equal(hasGenderConflict("M","new:NB","NB"),false);
});

test("review preselects exact matches and eligible new riders only", () => {
  const row={automaticId:null,suggestedIds:[],hint:"NB"};
  assert.equal(initialRiderSelection(row,true),"new:NB");
  assert.equal(initialRiderSelection(row,false),"");
  assert.equal(initialRiderSelection({...row,hint:undefined},true),"");
  assert.equal(initialRiderSelection({...row,suggestedIds:[1]},true),"");
  assert.equal(initialRiderSelection({...row,automaticId:1,suggestedIds:[1]},true),"1");
  assert.equal(initialRiderSelection({...row,hint:"W"},false),"new:W");
});

test("age uses the selected season and only fills missing DOB", () => {
  const csv = "Name,Age,DOB,Time\nOne Rider,30,,20:00\nTwo Rider,30,1994-07-12,21:00\nThree Rider,,,22:00";
  const {entries} = parseTimingCsv(csv, 2025);
  assert.deepEqual(entries.map(row => [row.birth_year, row.birth_date]), [[1995,null],[1994,"1994-07-12"],[null,null]]);
  for (const age of ["-1", "126", "30-39"]) {
    assert.throws(() => parseTimingCsv(csv.replace("30,,", age + ",,"), 2025), /age on row 2/);
  }
});

test("age strengthens fuzzy matches and ranks namesakes without auto-selecting", () => {
  const entry = {...parse("Male"), name:"Alex Mercer"};
  const rider = {id:1, name:"Alex Mercer", birth_year:1989, birth_date:null, gender:"M", aliases:[]};
  const sameYear = {...rider, id:2, birth_year:1996};
  const typo = {...sameYear, id:3, name:"Alec Mercer"};
  const [match] = matchRiders([entry], [rider, sameYear, typo, {...typo,id:4,birth_year:1989}]);
  assert.deepEqual(match.suggestedIds, [2,3,1]);
  assert.equal(match.automaticId, null);
});

test("a shared name fragment and age alone do not flag unrelated profiles", () => {
  for (const [name, candidate] of [["Alex Cereste","Alex Fixture"],["Jim Jordan","Jordan Fixture"],["Jordan Mah","Jordan Fixture"]]) {
    const entry = {...parse("Male"), name};
    const rider = {id:1,name:candidate,birth_year:1996,birth_date:null,gender:"M",aliases:[]};
    assert.deepEqual(matchRiders([entry], [rider])[0].suggestedIds, []);
  }
});

test("age-based selection requires one exact name, compatible year and division", () => {
  const entry = parse("Male");
  const rider = {id:1,name:"Tést RIDER",gender:"M",birth_year:1996,birth_date:null,aliases:[]};
  const match = (source, ...options) => matchRiders([source],options)[0].automaticId;
  for (const year of [1995,1996,1997]) {
    assert.equal(match(entry,{...rider,birth_year:year}),1);
  }
  for (const change of [{birth_year:1994},{birth_year:1998},{birth_year:null},{gender:"W"},{name:"Test Ryd er"}]) {
    assert.equal(match(entry,{...rider,...change}),null);
  }
  assert.equal(match(parse(""),rider),null);
  assert.equal(match({...entry,birth_year:null},rider),null);
  assert.equal(match(entry,rider,{...rider,id:2}),null);
  assert.equal(match({...entry,birth_date:"1996-02-02"},{...rider,birth_date:"1996-01-01"}),null);
});

test("X in Gender or Sex suggests Nonbinary only when the season allows it", () => {
  for (const entry of [parse("X"),parseTimingCsv("Name,SEX,Age,Time\nTest Rider,x,30,20:00",2026).entries[0]]) {
    assert.equal(entry.gender_hint,"NB");
    const row={...matchRiders([entry],[])[0],hint:entry.gender_hint};
    assert.equal(initialRiderSelection(row,true),"new:NB");
    assert.equal(initialRiderSelection(row,false),"");
  }
});
