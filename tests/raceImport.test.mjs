import test from "node:test";
import assert from "node:assert/strict";
import {parseTimingCsv, matchRiders, hasGenderConflict, suggestedNewRider} from "../app/lib/bumps/race-import.ts";

const parse = (gender) => parseTimingCsv(
  `First Name,Last Name,Gender,Division,Age,Result\nTest,Rider,${gender},Men,30,1:08:26`, 2026,
).entries[0];

test("gender hints and Result times parse independently of division and age", () => {
  for (const [value, expected] of [["Male","M"],["F","W"],["Women","W"],["Non-binary","NB"],["NB","NB"],["",""],["other",""]]) {
    const entry = parse(value);
    assert.equal(entry.gender_hint ?? "", expected);
    assert.equal(entry.time_ms, 4106000);
    assert.equal(entry.birth_year, null);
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

test("bulk suggestions skip possible matches, unsupported divisions and unknown hints", () => {
  const row={automaticId:null,suggestedIds:[],hint:"NB"};
  assert.equal(suggestedNewRider(row,true),"new:NB");
  assert.equal(suggestedNewRider(row,false),"");
  assert.equal(suggestedNewRider({...row,hint:undefined},true),"");
  assert.equal(suggestedNewRider({...row,suggestedIds:[1]},true),"");
  assert.equal(suggestedNewRider({...row,automaticId:1},true),"");
});
