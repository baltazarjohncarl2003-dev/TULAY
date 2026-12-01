import { createCn } from "cn/engine";
import tables from "./cn-tables";

// Merge tables compiled from our sources and cn.config.mjs (the custom type scale) by `cn build`;
// withCn in next.config.ts rebuilds them on `next dev` and `next build`. Commit lib/cn-tables.ts when it changes.
export const cn = createCn(tables);
