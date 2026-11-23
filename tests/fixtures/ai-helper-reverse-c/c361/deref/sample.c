/* C3.61-a 解引用：`*p` 没有块模型表示，子集口径与工作区入口都记一条 pointer 诊断。 */
unsigned int deref_once(unsigned char *p) {
  return *p;
}
