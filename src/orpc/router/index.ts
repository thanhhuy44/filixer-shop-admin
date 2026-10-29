import { staffRouter } from "./staff.ts";
import { addTodo, listTodos } from "./todos.ts";

export default {
  listTodos,
  addTodo,
  staff: staffRouter,
};
