/**
 * C 线**映射层**共享类型：只在类型位置被两侧引用，本身不 import 任何映射实现。
 *
 * 为什么单独一份：`Wide` 原先定义在 `wide.ts`（实现判据的地方），`MacroRecord` 定义在
 * `preprocess.ts`（登记宏表的地方），而它们的消费方又反过来被这两个模块 import——
 * `ir-ctx` 用 `Wide` 标注 `MappingCtx.returnWide`，`constant-expr` 用 `MacroRecord` 标注求值器
 * 的宏表参数。两处都是**单向 type-only** 依赖，运行时不存在环，但 `npm run cycles:check`
 * 的 `tsPreCompilationDeps: true` 会把类型边也算进去，于是报 `no-circular`。
 *
 * 处理方式是「把共享词表下沉成叶子」，而不是关掉类型边：类型边本身是有效信息，关掉会同时
 * 放过真的类型环。两个原名保留 re-export，所以调用方的 `from './wide'` / `from './preprocess'`
 * 不需要改。
 */

import type { DefineRecord } from './types';

/** 表达式/声明的 64 位类型。`u64` 无符号，`i64` 有符号二补数。 */
export type Wide = 'u64' | 'i64';

/** 已登记的宏：对象式宏带宏体原文，条件求值时按整数表达式递归求值。 */
export interface MacroRecord extends DefineRecord {
  /** 宏体原文（去掉注释后的 trim 结果）。 */
  value: string;
}
