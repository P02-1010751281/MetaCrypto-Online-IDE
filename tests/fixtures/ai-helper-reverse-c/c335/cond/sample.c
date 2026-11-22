/* C3.35 条件位置的真值转换样本：C 里非零为真，块模型的条件口是 Boolean。 */
int c1_while_one(void) {
  int x = 0;
  while (1) {
    x = x + 1;
    if (x > 4) {
      break;
    }
  }
  return x;
}

int c2_if_bit(void) {
  int x = 3;
  if (x & 1) {
    x = 5;
  }
  return x;
}

int c3_if_zero(void) {
  int x = 7;
  if (0) {
    x = 9;
  }
  return x;
}

int c4_while_zero(void) {
  int x = 2;
  while (0) {
    x = x + 1;
  }
  return x;
}

int c5_for_ever(void) {
  int i = 0;
  for (;;) {
    i = i + 1;
    if (i == 6) {
      break;
    }
  }
  return i;
}

int c6_not_bit(void) {
  int x = 4;
  if (!(x & 1)) {
    x = 7;
  }
  return x;
}

int c7_and_bit(void) {
  int x = 3;
  if ((x & 1) && x > 1) {
    x = 5;
  }
  return x;
}

int c8_while_bit(void) {
  int x = 7;
  while (x & 1) {
    x = x - 1;
  }
  return x;
}

int c9_if_five(void) {
  int x = 1;
  if (5) {
    x = 2;
  }
  return x;
}

int c10_for_empty_init(void) {
  int i = 0;
  int s = 0;
  for (; i < 3; i++) {
    s = s + i;
  }
  return s;
}
