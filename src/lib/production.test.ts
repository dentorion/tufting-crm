import { expect, test } from "vitest";
import { dueDate, dueText } from "./production";

test("срок точной даты словами", () => {
  const text = (today: string) => dueText("2027-05-15", today);
  expect(text("2027-01-02")).toBe("15.05.2027");
  expect(text("2027-05-03")).toBe("через 12 дней");
  expect(text("2027-04-24")).toBe("через 21 день");
  expect(text("2027-05-15")).toBe("сегодня");
  expect(text("2027-05-18")).toBe("3 дня назад");
});

test("срок месяцем: название, этот месяц, дни после конца", () => {
  expect(dueDate("2027-05")).toBe("май 2027");
  expect(dueText("2027-05", "2027-04-20")).toBe("май 2027");
  expect(dueText("2027-05", "2027-05-01")).toBe("в этом месяце");
  expect(dueText("2027-05", "2027-05-31")).toBe("в этом месяце");
  expect(dueText("2027-05", "2027-06-05")).toBe("5 дней назад");
});
