import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addCalendarDays,
  calendarDates,
  isValidTimeZone,
  localDateInTimeZone,
  weekdayForDate,
} from "../src/common/utils/date.util.js";

describe("date utilities", () => {
  it("uses local calendar dates across daylight-saving transitions", () => {
    const timeZone = "America/New_York";
    assert.equal(
      localDateInTimeZone(new Date("2024-03-10T06:59:00Z"), timeZone),
      "2024-03-10",
    );
    assert.equal(
      localDateInTimeZone(new Date("2024-03-10T07:01:00Z"), timeZone),
      "2024-03-10",
    );
    assert.equal(
      localDateInTimeZone(new Date("2024-11-03T05:30:00Z"), timeZone),
      "2024-11-03",
    );
    assert.equal(
      localDateInTimeZone(new Date("2024-11-03T06:30:00Z"), timeZone),
      "2024-11-03",
    );
  });

  it("adds calendar days without assuming a 24-hour local day", () => {
    assert.equal(addCalendarDays("2024-03-10", -1), "2024-03-09");
    assert.equal(addCalendarDays("2024-03-10", 1), "2024-03-11");
    assert.deepEqual(calendarDates("2024-03-09", "2024-03-11"), [
      "2024-03-09",
      "2024-03-10",
      "2024-03-11",
    ]);
  });

  it("uses Sunday-zero weekdays and validates time zones", () => {
    assert.equal(weekdayForDate("2024-03-10"), 0);
    assert.equal(weekdayForDate("2024-03-11"), 1);
    assert.equal(isValidTimeZone("Pacific/Kiritimati"), true);
    assert.equal(isValidTimeZone("Not/AZone"), false);
  });
});
