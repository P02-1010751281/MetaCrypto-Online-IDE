#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "falcon.h"

static int unhex(const char *s, uint8_t *out, size_t max)
{
	size_t len = strlen(s) / 2, i;
	if (len > max) return -1;
	for (i = 0; i < len; i ++) {
		unsigned b;
		if (sscanf(s + 2 * i, "%2x", &b) != 1) return -1;
		out[i] = (uint8_t)b;
	}
	return (int)len;
}

int main(int argc, char **argv)
{
	unsigned logn;
	uint8_t *pk, *sig;
	size_t pk_max, sig_max;
	int pk_len, sig_len, rc;
	uint8_t *tmp;
	const char *msg;

	if (argc < 5) {
		fprintf(stderr, "usage: interop_verify logn pk_hex sig_hex msg\n");
		return 2;
	}
	logn = (unsigned)atoi(argv[1]);
	msg = argv[4];
	pk_max = FALCON_PUBKEY_SIZE(logn);
	sig_max = FALCON_SIG_COMPRESSED_MAXSIZE(logn);
	pk = malloc(pk_max);
	sig = malloc(sig_max);
	pk_len = unhex(argv[2], pk, pk_max);
	sig_len = unhex(argv[3], sig, sig_max);
	if (pk_len <= 0 || sig_len <= 0) {
		fprintf(stderr, "bad hex\n");
		return 2;
	}
	tmp = malloc(FALCON_TMPSIZE_VERIFY(logn));
	rc = falcon_verify(sig, (size_t)sig_len, 0, pk, (size_t)pk_len,
		msg, strlen(msg), tmp, FALCON_TMPSIZE_VERIFY(logn));
	printf("VERIFY rc=%d (pk_len=%d sig_len=%d)\n", rc, pk_len, sig_len);
	return rc == 0 ? 0 : 1;
}
