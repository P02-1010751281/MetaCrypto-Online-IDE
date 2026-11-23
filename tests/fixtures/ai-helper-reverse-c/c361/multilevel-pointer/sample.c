/* C3.61-c 多级指针：`unsigned char **` 形参与 `**pp` 都不在子集。 */
void write_through(unsigned char **pp, unsigned char value) {
  **pp = value;
}
