import { uniqueById } from "./unique";

it("keeps each item once, in the order the pages brought them", () => {
  const first = [{ id: "a", page: 1 }, { id: "b", page: 1 }];
  const second = [{ id: "b", page: 2 }, { id: "c", page: 2 }];
  expect(uniqueById([...first, ...second])).toEqual([{ id: "a", page: 1 }, { id: "b", page: 1 }, { id: "c", page: 2 }]);
  expect(uniqueById([])).toEqual([]);
});
