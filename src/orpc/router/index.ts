import { addExample, listExamples } from "./example.ts";
import { generateMediaPresignedUrl, mediaRouter } from "./media.ts";
import {
  archiveProduct,
  createProduct,
  deleteProduct,
  generateVariantCombinations,
  getProduct,
  listProducts,
  productsRouter,
  updateProduct,
} from "./products.ts";
import { staffRouter } from "./staff.ts";
import { addTodo, listTodos } from "./todos.ts";

export default {
  listTodos,
  addTodo,
  staff: staffRouter,
  products: productsRouter,
  media: mediaRouter,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  archiveProduct,
  deleteProduct,
  generateVariantCombinations,
  generateMediaPresignedUrl,
  // example
  addExample,
  listExamples,
};
