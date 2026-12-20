import assert from "node:assert/strict";
import test from "node:test";
import {easternDate, getRaceStatus, seasonDate} from "../app/lib/bumps/raceStatus.ts";

const race = {
  activeEvent: true,
  date: "2027-06-12",
  registration: "https://example.org/register",
  registrationOpen: true,
};
function status(changes = {}, today = "2027-06-01", results = false) {
  return getRaceStatus({...race, ...changes}, "2027", today, results);
}

test("missing, legacy TBD and old dates cannot reopen last season", () => {
  for (const changes of [{date: null}, {note: "Date TBD"}, {date: "2026-06-12"}]) {
    assert.equal(seasonDate({...race, ...changes}, "2027"), null);
    assert.equal(status(changes), "Date TBD");
  }
  assert.equal(status({activeEvent: false}), null);
});

test("registration requires an explicit flag and web URL", () => {
  assert.equal(status({note: "New course"}), "Registration open");
  assert.equal(status({registrationOpen: false}), "Scheduled");
  for (const registration of [null, "", "https://", "javascript:void(0)"]) {
    assert.equal(status({registration}), "Scheduled");
  }
});

test("race day ends at Eastern midnight unless results arrive sooner", () => {
  const before = easternDate(new Date("2027-06-13T03:59:59Z"));
  const after = easternDate(new Date("2027-06-13T04:00:00Z"));
  assert.equal(status({}, before), "Registration open");
  assert.equal(status({}, after), "Completed");
  assert.equal(status({}, before, true), "Results available");
  assert.equal(status({}, after, true), "Results available");
});

test("exceptions block registration and closed entries expire after race day", () => {
  for (const raceStatusOverride of ["Cancelled", "Postponed", "Sold out", "Registration closed"]) {
    assert.equal(status({raceStatusOverride}), raceStatusOverride);
  }
  assert.equal(status({raceStatusOverride: "sold_out"}, "2027-06-13"), "Completed");
  assert.equal(status({raceStatusOverride: "Postponed"}, "2027-06-13"), "Postponed");
  assert.equal(status({raceStatusOverride: "Cancelled", date: null}), "Cancelled");
  assert.equal(status({raceStatusOverride: "Registration closed"}, "2027-06-13", true), "Results available");
});
