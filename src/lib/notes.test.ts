import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { wantsAnswer } from "./notes";

describe("no internet: answer now, or keep for the call back", () => {
  it.each([
    "kitna hua", "aaj kitna kharcha hua?", "Ramesh ka kitna baaki hai", "Abhishek ka hisaab batao", "how much did I spend today",
    "रमेश का कितना बाकी है", "records dikhao", "ಎಷ್ಟು ಬಾಕಿ ಇದೆ", "எவ்வளவு பாக்கி", "ఎంత బాకీ ఉంది",
  ])("answers '%s' at once from the records", (s) => expect(wantsAnswer(s)).toBe(true));
  it.each([
    "Ramesh ko 1000 rupaye kiraya diya", "aaj 200 ka ration liya", "Sharma ji ne 5000 diye", "gave 500 to Sunita",
    "रमेश को 1000 किराया दिया", "",
  ])("keeps '%s' for the call back", (s) => expect(wantsAnswer(s)).toBe(false));
});
