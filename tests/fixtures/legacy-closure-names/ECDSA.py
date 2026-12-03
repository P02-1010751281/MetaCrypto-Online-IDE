def hmac_sha256(key, msg):
    import hmac, hashlib
    return hmac.new(key, msg, 'sha256').digest()

def ecdsa_point_add(P1, P2, p, a):
    if P1 is None:
        return P2
    if P2 is None:
        return P1
    x1, y1 = P1
    x2, y2 = P2
    if x1 == x2 and (y1 + y2) % p == 0:
        return None
    if x1 == x2 and y1 == y2:
        lam = (3 * x1 * x1 + a) * pow(2 * y1, -1, p) % p
    else:
        lam = (y2 - y1) * pow(x2 - x1, -1, p) % p
    x3 = (lam * lam - x1 - x2) % p
    y3 = (lam * (x1 - x3) - y1) % p
    return (x3, y3)

def ecdsa_point_mul(k, G, p, a):
    R = None
    Q = G
    while k > 0:
        if k & 1:
            R = ecdsa_point_add(R, Q, p, a)
        Q = ecdsa_point_add(Q, Q, p, a)
        k >>= 1
    return R

def ecdsa_sign(priv, msg):
    import hashlib
    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc
    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
    GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296
    GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5
    if len(priv) != 32:
        raise ValueError('ECDSA private key must be 32 bytes')
    if isinstance(msg, str):
        msg = msg.encode('utf-8')
    h1 = hashlib.sha256(bytes(msg)).digest()
    z = int.from_bytes(h1, 'big')        # bits2int(h1)：blen == qlen == 256 全量
    x = int.from_bytes(bytes(priv), 'big')
    if not 1 <= x < N: raise ValueError('ECDSA private key scalar must be in [1, n-1]')
    b2i = (z % N).to_bytes(32, 'big')    # bits2octets(h1) = bits2int(h1) mod n
    xb = bytes(priv)
    # RFC 6979 §3.2 确定性 k
    V = bytes([1]) * 32
    K = bytes([0]) * 32
    K = hmac_sha256(K, V + b'\x00' + xb + b2i)
    V = hmac_sha256(K, V)
    K = hmac_sha256(K, V + b'\x01' + xb + b2i)
    V = hmac_sha256(K, V)
    while True:
        T = b''
        while len(T) < 32:
            V = hmac_sha256(K, V)
            T += V
        k = int.from_bytes(T[:32], 'big')
        if 1 <= k < N:
            break
        K = hmac_sha256(K, V + b'\x00')
        V = hmac_sha256(K, V)
    R = ecdsa_point_mul(k, (GX, GY), P, A)
    r = R[0] % N
    s = pow(k, -1, N) * (z + r * x) % N
    if r == 0 or s == 0: raise ValueError('ECDSA deterministic signature generation failed')
    return list(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))

def ecdsa_verify(msg, pub, sig):
    import hashlib
    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc
    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
    GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296
    GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5
    if len(pub) != 64 or len(sig) != 64:
        return False
    Q = (int.from_bytes(bytes(pub[:32]), 'big'), int.from_bytes(bytes(pub[32:]), 'big'))
    B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
    if Q[0] < 0 or Q[1] < 0 or Q[0] >= P or Q[1] >= P or Q[1] * Q[1] % P != (Q[0] * Q[0] % P * Q[0] + A * Q[0] + B) % P:
        return False
    r = int.from_bytes(bytes(sig[:32]), 'big')
    s = int.from_bytes(bytes(sig[32:]), 'big')
    if not (1 <= r < N and 1 <= s < N):
        return False
    if isinstance(msg, str):
        msg = msg.encode('utf-8')
    h1 = hashlib.sha256(bytes(msg)).digest()
    z = int.from_bytes(h1, 'big')
    w = pow(s, -1, N)
    u1 = z * w % N
    u2 = r * w % N
    P1 = ecdsa_point_mul(u1, (GX, GY), P, A)
    P2 = ecdsa_point_mul(u2, Q, P, A)
    Pt = ecdsa_point_add(P1, P2, P, A)
    if Pt is None:
        return False
    return Pt[0] % N == r



def ECDSA_Sign() -> bytes:
    """
    Crypto function: ECDSA_Sign
    """

    return bytes(ecdsa_sign([0xc9,0xaf,0xa9,0xd8,0x45,0xba,0x75,0x16,0x6b,0x5c,0x21,0x57,0x67,0xb1,0xd6,0x93,0x4e,0x50,0xc3,0xdb,0x36,0xe8,0x9b,0x12,0x7b,0x8a,0x62,0x2b,0x12,0x0f,0x67,0x21], 'sample'))


def ECDSA_Verify():
    """
    Crypto function: ECDSA_Verify
    """

    return ecdsa_verify('sample', [0x60,0xfe,0xd4,0xba,0x25,0x5a,0x9d,0x31,0xc9,0x61,0xeb,0x74,0xc6,0x35,0x6d,0x68,0xc0,0x49,0xb8,0x92,0x3b,0x61,0xfa,0x6c,0xe6,0x69,0x62,0x2e,0x60,0xf2,0x9f,0xb6,0x79,0x03,0xfe,0x10,0x08,0xb8,0xbc,0x99,0xa4,0x1a,0xe9,0xe9,0x56,0x28,0xbc,0x64,0xf2,0xf1,0xb2,0x0c,0x2d,0x7e,0x9f,0x51,0x77,0xa3,0xc2,0x94,0xd4,0x46,0x22,0x99], [0xef,0xd4,0x8b,0x2a,0xac,0xb6,0xa8,0xfd,0x11,0x40,0xdd,0x9c,0xd4,0x5e,0x81,0xd6,0x9d,0x2c,0x87,0x7b,0x56,0xaa,0xf9,0x91,0xc3,0x4d,0x0e,0xa8,0x4e,0xaf,0x37,0x16,0xf7,0xcb,0x1c,0x94,0x2d,0x65,0x7c,0x41,0xd4,0x36,0xc7,0xa1,0xb6,0xe2,0x9f,0x65,0xf3,0xe9,0x00,0xdb,0xb9,0xaf,0xf4,0x06,0x4d,0xc4,0xab,0x2f,0x84,0x3a,0xcd,0xa8])
