/* C3.61-e struct 成员访问：子集口径在声明处记 aggregate-type，工作区入口按字段顺序摊平。 */
typedef struct {
  unsigned char a;
  unsigned char b;
} pair;

unsigned int member_sum(void) {
  pair p;
  p.a = 1;
  p.b = 2;
  return p.a + p.b;
}
