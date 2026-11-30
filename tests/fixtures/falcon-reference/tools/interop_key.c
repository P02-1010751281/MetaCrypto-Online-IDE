#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "falcon.h"
#include "inner.h"

static const char *MSG = "falcon interop message";

static void hex(const char *tag, const void *buf, size_t len)
{
	const uint8_t *p = buf;
	size_t i;
	printf("\"%s\":\"", tag);
	for (i = 0; i < len; i ++) printf("%02x", p[i]);
	printf("\"");
}

static void ints(const char *tag, const int *v, size_t n, int last)
{
	size_t i;
	printf("\"%s\":[", tag);
	for (i = 0; i < n; i ++) printf("%s%d", i ? "," : "", v[i]);
	printf("]%s", last ? "" : ",");
}

int main(int argc, char **argv)
{
	unsigned logn = (argc > 1) ? (unsigned)atoi(argv[1]) : 9;
	unsigned seed = (argc > 2) ? (unsigned)atoi(argv[2]) : 1;
	size_t n = (size_t)1 << logn;
	size_t sk_len = FALCON_PRIVKEY_SIZE(logn);
	size_t pk_len = FALCON_PUBKEY_SIZE(logn);
	size_t sig_max = FALCON_SIG_COMPRESSED_MAXSIZE(logn);
	uint8_t *sk = malloc(sk_len), *pk = malloc(pk_len), *sig = malloc(sig_max);
	uint8_t *ktmp = malloc(FALCON_TMPSIZE_KEYGEN(logn));
	uint8_t *stmp = malloc(FALCON_TMPSIZE_SIGNDYN(logn));
	uint8_t *vtmp = malloc(FALCON_TMPSIZE_VERIFY(logn));
	shake256_context rng;
	uint8_t sd[48];
	size_t sig_len = sig_max;
	int rc, *fi, *gi, *Fi, *Gi, *hi;
	size_t u, flen = (n * Zf(max_fg_bits)[logn]) >> 3;
	size_t Flen = (n * Zf(max_FG_bits)[logn]) >> 3;
	int8_t *f = malloc(n), *g = malloc(n), *F = malloc(n), *G = malloc(n);
	uint16_t *h = malloc(2 * n);
	uint8_t *etmp = malloc(1 << 22);

	memset(sd, 0, sizeof sd);
	sd[0] = (uint8_t)seed;
	shake256_init(&rng);
	shake256_inject(&rng, sd, sizeof sd);
	shake256_flip(&rng);

	if (falcon_keygen_make(&rng, logn, sk, sk_len, pk, pk_len, ktmp, FALCON_TMPSIZE_KEYGEN(logn)) != 0) {
		fprintf(stderr, "keygen failed\n");
		return 1;
	}
	if (falcon_sign_dyn(&rng, sig, &sig_len, FALCON_SIG_COMPRESSED, sk, sk_len,
		MSG, strlen(MSG), stmp, FALCON_TMPSIZE_SIGNDYN(logn)) != 0)
	{
		fprintf(stderr, "sign failed\n");
		return 1;
	}
	rc = falcon_verify(sig, sig_len, FALCON_SIG_COMPRESSED, pk, pk_len,
		MSG, strlen(MSG), vtmp, FALCON_TMPSIZE_VERIFY(logn));
	fprintf(stderr, "SELF_VERIFY rc=%d sig_len=%zu pk_len=%zu sk_len=%zu\n", rc, sig_len, pk_len, sk_len);
	if (rc != 0) return 1;

	if (Zf(trim_i8_decode)(f, logn, Zf(max_fg_bits)[logn], sk + 1, flen) == 0
		|| Zf(trim_i8_decode)(g, logn, Zf(max_fg_bits)[logn], sk + 1 + flen, flen) == 0
		|| Zf(trim_i8_decode)(F, logn, Zf(max_FG_bits)[logn], sk + 1 + 2 * flen, Flen) == 0)
	{
		fprintf(stderr, "privkey decode failed (flen=%zu Flen=%zu)\n", flen, Flen);
		return 1;
	}
	if (!Zf(complete_private)(G, f, g, F, logn, etmp)) {
		fprintf(stderr, "complete_private failed\n");
		return 1;
	}
	if (!Zf(compute_public)(h, f, g, logn, etmp)) {
		fprintf(stderr, "compute_public failed\n");
		return 1;
	}

	fi = malloc(sizeof(int) * n); gi = malloc(sizeof(int) * n);
	Fi = malloc(sizeof(int) * n); Gi = malloc(sizeof(int) * n);
	hi = malloc(sizeof(int) * n);
	for (u = 0; u < n; u ++) {
		fi[u] = f[u]; gi[u] = g[u]; Fi[u] = F[u]; Gi[u] = G[u]; hi[u] = h[u];
	}
	printf("{\"logn\":%u,\"n\":%zu,\"msg\":\"%s\",", logn, n, MSG);
	ints("f", fi, n, 0);
	ints("g", gi, n, 0);
	ints("F", Fi, n, 0);
	ints("G", Gi, n, 0);
	ints("h", hi, n, 0);
	hex("pk", pk, pk_len);
	printf(",");
	hex("sig", sig, sig_len);
	printf("}\n");
	return 0;
}
