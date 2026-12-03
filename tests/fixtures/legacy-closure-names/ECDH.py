def ecdh_point_add(P1, P2, p, a):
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

def ecdh_point_mul(k, G, p, a):
    R = None
    Q = G
    while k > 0:
        if k & 1:
            R = ecdh_point_add(R, Q, p, a)
        Q = ecdh_point_add(Q, Q, p, a)
        k >>= 1
    return R

def ecdh_shared_secret(d_hex, qx_hex, qy_hex):
    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc
    B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
    d = int(d_hex, 16) % N
    if d == 0:
        raise ValueError('ECDH: private key out of [1, n-1]')
    qx = int(qx_hex, 16)
    qy = int(qy_hex, 16)
    if not (0 <= qx < P and 0 <= qy < P):
        raise ValueError('ECDH: public key out of range')
    if (qy * qy - (qx * qx * qx + A * qx + B)) % P != 0:
        raise ValueError('ECDH: public key not on curve')
    S = ecdh_point_mul(d, (qx, qy), P, A)
    if S is None:
        raise ValueError('ECDH: shared point is identity')
    return f'{S[0]:064x}'



def ECDH_Shared():
    """
    Crypto function: ECDH_Shared
    """

    return ecdh_shared_secret("c88f01f510d9ac3f70a292daa2316de544e9aab8afe84049c62a9c57862d1433", "d12dfb5289c8d4f81208b70270398c342296970a0bccb74c736fc7554494bf63", "56fbf3ca366cc23e8157854c13c58d6aac23f046ada30f8353e74f33039872ab")
