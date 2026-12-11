import { describe, expect, it } from "vitest";
import { fmtTime, stampTime, takeTime, timeOf, whenLabel, writtenLater } from "./when";

const NOW = new Date(2026, 11, 11, 18, 30); // 11 Dec 2026, 6:30 pm
const TODAY = "2026-12-11";
const t = (s: string, date = TODAY) => takeTime(s, date, NOW);

describe("a spoken clock time, in each language", () => {
  it.each([
    ["kal shaam 5 baje Rushikesh ne 70 ka udhaar liya", "17:00", "kal Rushikesh ne 70 ka udhaar liya"],
    ["subah 9 baje Ramesh ne 500 diye", "09:00", "Ramesh ne 500 diye"],
    ["dopahar 2 baje Suresh ko 300 diye", "14:00", "Suresh ko 300 diye"],
    ["raat ko 9 baje 200 ka kharcha", "21:00", "200 ka kharcha"],
    ["raat 2 baje", "02:00", ""],
    ["saade 5 baje Ramesh ne 100 liye", "17:30", "Ramesh ne 100 liye"],
    ["shaam sawa 6 baje", "18:15", ""],
    ["subah paune 10 baje", "09:45", ""],
    ["dedh baje 50 diye", "13:30", "50 diye"],
    ["paanch baje Ramesh ne 500 liye", "17:00", "Ramesh ne 500 liye"],
    ["शाम पाँच बजे रमेश ने 500 लिए", "17:00", "रमेश ने 500 लिए"],
    ["सुबह 10 बजे 200 दिए", "10:00", "200 दिए"],
    ["संध्याकाळी 6 वाजता रमेशने 500 घेतले", "18:00", "रमेशने 500 घेतले"],
    ["सकाळी साडे आठ वाजता 100 दिले", "08:30", "100 दिले"],
    ["ಸಂಜೆ 5 ಗಂಟೆಗೆ ರಮೇಶ್ 500 ತಗೊಂಡ", "17:00", "ರಮೇಶ್ 500 ತಗೊಂಡ"],
    ["மாலை 5 மணிக்கு ரமேஷ் 500 வாங்கினார்", "17:00", "ரமேஷ் 500 வாங்கினார்"],
    ["సాయంత్రం 5 గంటలకు రమేష్ 500 తీసుకున్నాడు", "17:00", "రమేష్ 500 తీసుకున్నాడు"],
    ["Ramesh took 500 at 5 pm", "17:00", "Ramesh took 500"],
    ["Ramesh paid 200 at 10:30 am", "10:30", "Ramesh paid 200"],
    ["Ramesh paid 200 at 4:15", "16:15", "Ramesh paid 200"],
    ["at 9 in the morning Ramesh paid 200", null, null],
  ])("%s", (said, time, rest) => {
    const r = t(said);
    if (time == null) { expect(r?.time ?? null).not.toBe("21:00"); return; }
    expect(r).toEqual({ time, rest });
  });

  it("no part of the day: today, the latest hour that has already passed", () => {
    expect(t("5 baje 100 diye")?.time).toBe("17:00"); // at 6:30 pm, 5 o'clock means 5 pm
    expect(t("8 baje 100 diye")?.time).toBe("08:00"); // 8 pm has not come yet
    expect(takeTime("5 baje 100 diye", TODAY, new Date(2026, 11, 11, 9, 0))?.time).toBe("05:00");
    expect(t("kal 8 baje 100 diye", "2026-12-10")?.time).toBe("08:00"); // another day: working hours
    expect(t("kal 3 baje 100 diye", "2026-12-10")?.time).toBe("15:00");
  });

  it("money, counts and dates are never a time", () => {
    for (const s of ["Ramesh ne 500 liye", "do bun maska aur ek chai li", "15 tarikh ko 300 diye", "likh do 200", "5 kilo chawal 250", "ek ghante baad aaya"]) expect(t(s)).toBeNull();
  });
});

describe("saving and showing the time", () => {
  it("today: now; another day: only what she said", () => {
    expect(stampTime(TODAY, null, NOW)).toBe("18:30");
    expect(stampTime(TODAY, "17:00", NOW)).toBe("17:00");
    expect(stampTime("2026-12-10", null, NOW)).toBeUndefined();
    expect(stampTime("2026-12-10", "17:00", NOW)).toBe("17:00");
  });
  it("old rows without a time fall back to when they were written, on the same day", () => {
    const at = new Date(2026, 11, 11, 16, 5).toISOString();
    expect(timeOf({ date: TODAY, created_at: at })).toBe("16:05");
    expect(timeOf({ date: "2026-12-10", created_at: at })).toBeNull();
    expect(timeOf({ date: TODAY, time: "09:00", created_at: at })).toBe("09:00");
  });
  it("written later than it happened", () => {
    const at = new Date(2026, 11, 11, 18, 30).toISOString();
    expect(writtenLater({ date: "2026-12-10", created_at: at })).toBe(true);
    expect(writtenLater({ date: TODAY, time: "17:00", created_at: at })).toBe(true);
    expect(writtenLater({ date: TODAY, time: "18:00", created_at: at })).toBe(false);
  });
  it("labels", () => {
    expect(fmtTime("17:05")).toBe("5:05 pm");
    expect(fmtTime("00:30")).toBe("12:30 am");
    expect(fmtTime("12:00")).toBe("12:00 pm");
    expect(whenLabel(TODAY, "17:00", "hi", NOW)).toBe("Aaj, 5:00 pm");
    expect(whenLabel("2026-12-10", null, "en", NOW)).toBe("Yesterday");
    expect(whenLabel("2026-12-01", "09:15", "en", NOW)).toBe("1 Dec, 9:15 am");
  });
});
