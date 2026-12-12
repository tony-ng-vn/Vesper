"""Exact minimax certificate for False Witness. Python 3.9+, standard library."""
from decimal import Decimal, localcontext
from fractions import Fraction as F
from functools import cache


@cache
def solve(round_no, lead):
    if round_no == 7:
        return F((lead > 0) + (lead >= 0), 2)

    def next_value(gain):
        return 1 - solve(round_no + 1, -lead - gain)

    # T[j] for trusting, H and C for challenging truth and lies.
    c = next_value(-6)
    t = [c] + [next_value(j) for j in range(1, 10)]
    h = t[8]
    assert t == sorted(t)
    if c == h:
        # Truth and challenging all reports give matching bounds.
        return h

    # Upper bound from the rival's explicit response. For each possible
    # bluff target, optimize every private number against that response.
    def ceiling(target):
        trust = [F(1) if v <= target else (target - c) / (v - c) for v in t]
        trust[8] = trust[9] = F(0)
        best = 0
        for n in range(1, 10):
            best += max(
                trust[j] * t[j] + (1 - trust[j]) * (h if n == j else c)
                for j in range(n, 10)
            )
        return best / 9

    upper = min(map(ceiling, set(t[:8])))

    # Independently construct a feasible sender using public report masses.
    # Reports above k are supported by one honest type and d[j] lower types.
    # Below k all types bluff. At k one may need a fractional truthful type.
    for k in range(1, 8):
        if t[k + 1] <= c:
            continue
        d = [F(0)] * 10
        for j in range(k + 1, 8):
            d[j] = (h - t[j]) / (t[j] - c)
        demand = sum(d)
        if demand > k:
            continue
        d[k] = max(F(0), k - 1 - demand)
        honest = [F(0)] * k + [min(F(1), k - demand)] + [F(1)] * (9 - k)
        # All supply comes from numbers strictly below their report.
        # If k supplies part of it, no bluff targets k.
        assert d[k] <= k - 1 and (not d[k] or honest[k] == 1)
        assert sum(honest) + sum(d) == 9
        lower = sum(
            min((honest[j] + d[j]) * t[j], honest[j] * h + d[j] * c)
            for j in range(1, 10)
        ) / 9
        assert lower == upper, (round_no, lead)
        return lower
    raise AssertionError((round_no, lead))


if __name__ == '__main__':
    value = solve(1, 0)
    assert value.denominator.bit_length() == 17459
    with localcontext() as ctx:
        ctx.prec = 25
        print('First witness match points', Decimal(value.numerator) / value.denominator)
    print('Reduced denominator bits', value.denominator.bit_length())
    print('Public positions including terminal margins', solve.cache_info().currsize)
