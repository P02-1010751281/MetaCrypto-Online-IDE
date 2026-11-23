/* C3.61-b 取址：`&x` 只对列表型操作数承接，标量取址 `&x` 仍是一条 pointer 诊断。 */
void addr_note(unsigned char *p);

void addr_pass(unsigned char value) {
  unsigned char x = value;
  addr_note(&x);
}
