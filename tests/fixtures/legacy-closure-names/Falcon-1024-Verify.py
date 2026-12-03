sig = None

def shake_input_bytes(value):
    if isinstance(value, str): return value.encode("utf-8")
    if isinstance(value, (bytes, bytearray)): return bytes(value)
    if not isinstance(value, (list, tuple)) or any(isinstance(byte, bool) or not isinstance(byte, (int, float)) or not 0 <= byte <= 255 or int(byte) != byte for byte in value): raise ValueError("SHAKE input must be UTF-8 text or a byte array of integers from 0 to 255")
    return bytes(int(byte) for byte in value)

def xof_shake256(seed, out_len=168):
    if isinstance(out_len, bool) or not isinstance(out_len, (int, float)) or not 0 <= out_len <= 9007199254740991 or int(out_len) != out_len: raise ValueError("SHAKE output length must be a non-negative safe integer number of bytes")
    out_len = int(out_len)
    import hashlib
    seed = shake_input_bytes(seed)
    return hashlib.shake_256(seed).digest(out_len)

def falcon_hash_to_point(s, q, n):
    if isinstance(q, bool) or not isinstance(q, int) or q < 1 or q > 65536: raise ValueError("HashToPoint: q must be an integer in [1, 65536]")
    if isinstance(n, bool) or not isinstance(n, int) or n < 1: raise ValueError("HashToPoint: n must be a positive integer")
    limit = (65536 // q) * q
    need = 2 * n
    for _ in range(64):
        buf = xof_shake256(s, out_len=need)
        out = []
        for i in range(0, need - 1, 2):
            t = (buf[i] << 8) | buf[i + 1]
            if t < limit:
                out.append(t % q)
                if len(out) == n: return out
        need *= 2
    raise RuntimeError("HashToPoint: failed to collect n coefficients from SHAKE-256")

def falcon_decompress(str_in, slen, n):
    if not isinstance(str_in, (bytes, bytearray)): raise TypeError("Falcon Decompress: str must be bytes")
    if not isinstance(slen, int) or isinstance(slen, bool) or slen < 0: raise ValueError("Falcon Decompress: slen must be a non-negative integer")
    if len(str_in) != (slen + 7) // 8: return None
    def at(pos):
        return (str_in[pos >> 3] >> (7 - (pos & 7))) & 1
    pos = 0
    out = []
    for _ in range(n):
        if pos + 8 > slen: return None
        sign = at(pos)
        low = 0
        for j in range(7):
            low = (low << 1) | at(pos + 1 + j)
        pos += 8
        k = 0
        while pos < slen and at(pos) == 0:
            k += 1
            pos += 1
        if pos >= slen: return None
        pos += 1
        value = low + 128 * k
        if value == 0 and sign == 1: return None
        out.append(-value if sign == 1 else value)
    while pos < slen:
        if at(pos) != 0: return None
        pos += 1
    return out

def falcon_negacyclic_mul(a, b, q, n):
    if not isinstance(a, (list, tuple)) or not isinstance(b, (list, tuple)): raise TypeError("NegacyclicMul: operands must be integer lists")
    if len(a) != n or len(b) != n: raise ValueError("NegacyclicMul: both operands must have n coefficients")
    out = [0] * n
    for i in range(n):
        if a[i] == 0: continue
        for j in range(n):
            k = i + j
            term = a[i] * b[j]
            if k < n: out[k] += term
            else: out[k - n] -= term
    return [v % q for v in out]

def falcon_normalize(a, q):
    half = q // 2
    return [(v % q) - q if (v % q) > half else (v % q) for v in a]

def falcon_verify(msg, sig, pk, bound, q, n):
    if not isinstance(sig, (bytes, bytearray)): raise TypeError("Falcon Verify: sig must be bytes")
    if not isinstance(pk, (list, tuple)): raise TypeError("Falcon Verify: pk must be an integer list")
    if len(pk) != n: raise ValueError("Falcon Verify: pk must have n coefficients")
    if isinstance(bound, bool) or not isinstance(bound, int) or bound < 0: raise ValueError("Falcon Verify: bound must be a non-negative integer")
    nonce_len = 40
    if len(sig) < 1 + nonce_len: return False
    s_bytelen = len(sig) - 1 - nonce_len
    slen = 8 * s_bytelen
    nonce = bytes(sig[1:1 + nonce_len])
    msg_bytes = msg.encode("utf-8") if isinstance(msg, str) else (bytes(msg) if not isinstance(msg, (bytes, bytearray)) else bytes(msg))
    c = falcon_hash_to_point(nonce + msg_bytes, q, n)
    s2 = falcon_decompress(bytes(sig[1 + nonce_len:]), slen, n)
    if s2 is None: return False
    prod = falcon_negacyclic_mul(s2, pk, q, n)
    s1 = falcon_normalize([(v - prod[i]) % q for i, v in enumerate(c)], q)
    total = sum(v * v for v in s1) + sum(v * v for v in s2)
    return total <= bound



def Falcon1024Verify(sig: bytes):
    """
    Crypto function: Falcon1024Verify
    """

    return falcon_verify("falcon interop message", sig, [2051,491,5094,5178,10290,928,2662,8182,6533,2519,6811,1948,10507,137,3770,6597,2047,420,8279,4161,5430,9165,8131,12132,6767,5748,11271,10150,3931,1251,1827,8049,10352,1221,4863,378,2896,2404,10231,338,8419,6411,9970,5313,11729,11223,3141,12174,5696,10848,6980,6843,3390,4988,8709,4140,6968,10694,8772,7320,10999,1816,497,4351,12168,2535,6650,561,11495,2604,11273,5693,6420,7291,6205,7070,9386,3512,11227,5722,11995,8512,2676,2444,7852,6063,1608,2047,9691,11629,9450,4050,9944,7555,6621,12149,640,4422,2327,6269,9545,3099,5353,5350,2547,2647,8425,9599,5242,7266,7988,8560,12192,3661,1006,2658,7333,6660,4278,10453,4360,7806,7255,4028,7037,11253,295,804,9584,10627,3795,7046,7138,6071,3998,730,12102,744,8577,3231,886,3758,7659,756,2553,9899,3240,4290,10404,3053,7952,6848,1575,349,10331,11114,1330,10287,4817,3869,2100,1715,8891,7245,10765,3360,12048,5253,2687,11871,10219,9077,10777,7859,5203,3188,964,10776,11446,11106,2418,5245,11399,9226,2646,10311,1057,615,10245,4776,1268,11321,5096,2110,10902,8815,10092,4760,9602,4828,5361,1270,10270,257,7601,7964,2775,8958,25,1126,1716,7552,6686,595,2619,8078,5455,6452,11288,4457,3289,10071,4083,890,17,8285,7255,1665,8686,3472,1415,8131,8641,10408,9219,11732,945,6038,32,486,3170,7161,9664,8180,6166,5891,1928,2132,924,6315,4534,3979,4672,985,11584,4379,6460,6483,12087,5806,12147,2619,6236,6930,10848,3821,10630,11559,11613,9956,7997,8961,4137,676,5574,3706,10943,8189,10691,1260,6432,9631,1777,7783,1918,5576,9062,10595,1694,7000,4757,4023,11053,9152,5319,10736,7542,4907,1486,1327,5971,6704,9941,10498,4248,8305,4801,700,1551,11920,6532,1914,1496,7735,2694,1633,2267,11519,1844,3185,3227,1869,2802,139,9954,7641,3203,7931,1565,6802,5499,4707,11400,1933,9864,943,10015,7211,5564,1299,6668,3875,3834,8522,7394,8440,8004,5062,6664,3162,3363,3071,7402,5335,11323,5687,8981,10847,397,1668,3372,6909,11565,7124,10750,5043,11394,12220,5148,8767,9767,9668,9232,9191,8601,2367,5496,5667,2136,8872,11636,3032,445,1264,11563,11053,6711,9673,3077,12076,11820,10309,4130,4420,2738,1944,8440,10439,6230,7598,10237,694,3037,5761,3462,87,6996,9173,2489,2394,233,4823,7626,5512,9419,7784,6386,5528,193,10800,623,7994,4714,17,12005,4679,3277,10984,11985,4237,894,3942,1069,9994,7159,6043,6284,627,996,6151,6128,4270,7175,8967,7567,252,11173,6495,8970,8360,1853,5597,4195,10184,8142,2267,8768,6456,9027,609,3506,11316,9813,2985,1788,4752,3918,6054,5548,10217,1588,11664,4788,1152,12058,931,7236,10796,216,5256,4665,6469,4316,6108,10704,9209,1760,1521,1956,2837,4277,3642,5540,2173,11542,4450,2893,8309,11202,4607,3355,5471,6648,2793,4138,6567,5393,5407,5152,766,3893,4876,4540,4719,10125,1941,5552,3607,8721,5734,10695,8911,4748,8656,664,1958,1965,1428,1427,11556,9656,12198,3037,1999,8097,7949,1658,12248,11223,1193,2610,1790,10927,1052,4804,5930,11278,665,911,10989,8702,9566,3261,8721,11639,6908,10963,2780,9814,6070,9804,8789,3254,8987,9869,2832,12136,11400,2604,9674,11851,8830,297,4074,11145,10798,8467,10085,5620,4409,3117,5151,233,1240,10428,8457,4287,11616,10540,11830,3060,5119,4196,5511,8145,9824,8209,128,5496,4302,2997,5831,11550,11019,11540,10212,10074,4745,2114,2878,11758,9200,6604,5602,4751,9230,4511,9320,111,2377,10567,9805,2172,11268,1685,1116,6851,4475,983,5503,2607,688,4764,3328,7478,12054,11155,1935,7303,9153,3125,10168,591,1741,3072,7316,3590,5439,11001,3444,2379,2649,12105,7855,8636,8874,2665,6351,9309,4929,11504,5082,7263,11966,8309,1705,2316,759,8145,4499,9577,7851,8580,1034,8839,7741,7467,7913,6666,5014,1239,1256,9669,3404,9380,2053,6062,11814,741,103,197,11857,6966,2576,2383,12035,1278,4103,8083,8033,1237,8286,10459,11592,6939,11121,9251,3724,10815,12137,7233,1232,11871,931,10293,6462,10491,7521,10002,2652,1148,6522,11703,6532,10966,7673,9475,2019,7657,2188,11020,11940,8308,398,7333,11015,7628,8162,6714,6195,1844,4257,9036,11806,12013,9820,7452,11995,6777,7447,5981,936,7844,7291,7228,2234,1059,609,11518,5787,4241,10027,1671,974,5174,7664,3655,1546,4490,4624,7641,10526,5808,10136,8475,4452,2214,5297,8790,6341,10915,532,6141,11841,10601,7418,3928,8028,12241,11194,10000,3130,12191,10587,5280,9468,1534,6021,4321,1196,4487,4083,2147,8618,1381,437,11607,2495,2597,11907,11962,426,8314,2779,5928,6550,10089,9112,4344,4066,4408,2735,4589,9872,447,2544,168,9266,1151,589,6316,7161,1025,7743,3328,2893,9686,7469,8975,3050,5358,6477,10219,9477,6908,7536,10325,9480,6045,11627,1148,11414,11303,1052,7424,11423,272,311,1445,9786,9823,5130,11214,9066,6768,10853,7688,11717,6773,221,8507,10773,12274,4990,9014,2937,8473,10186,9783,2419,7718,880,3572,12231,5452,8016,8164,5624,7949,4178,10588,142,1511,2237,11432,2452,7384,10281,3765,9450,7137,11838,679,963,747,9545,11709,377,12275,11366,11918,6475,1462,10273,4807,5466,5194,517,9129,9355,5659,4293,551,5366,3823,4515,5678,39,5147,1706,6953,284,9373,2748,8694,11691,6916,7393,7159,6833,11241,5477,7767,3709,3571,5777,3192,7520,4649,10030,5969,5776,8974,7316,9172,5685,1815,8543,1689,1970,3987,6315,11764,7354,11117,12,1709,1401,4599,10819,12265,6846,5726,6120,2839,9294,2927,10015,9817,2794,8850,6750,733,10851,876,9902,12159,10245,571,7954,9844,7098,2879,486,3426,1232,9118,8651,1340,2994,6670,7487,8206,3724,11446,8662,201,12148,6273,9160,2114,670,6706,10859,9967,3693,2113,8650,1745,2197,5542,10325,7152,4760], 70265242, 12289, 1024)
