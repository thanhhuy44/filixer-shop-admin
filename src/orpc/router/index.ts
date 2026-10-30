import {
  addCollectionProducts,
  collectionsRouter,
  createCollection,
  deleteCollection,
  getCollection,
  listCollections,
  previewCollectionRule,
  removeCollectionProducts,
  reorderCollectionProducts,
  updateCollection,
} from "./collections.ts";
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
  collections: collectionsRouter,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  archiveProduct,
  deleteProduct,
  generateVariantCombinations,
  generateMediaPresignedUrl,
  listCollections,
  getCollection,
  createCollection,
  updateCollection,
  deleteCollection,
  addCollectionProducts,
  removeCollectionProducts,
  reorderCollectionProducts,
  previewCollectionRule,
};
