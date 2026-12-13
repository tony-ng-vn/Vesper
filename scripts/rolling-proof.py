"""Independent rational check of each selected eight-step Rolling Die deal."""
import json
import re
from fractions import Fraction
from functools import lru_cache
from pathlib import Path
from sys import argv

root = Path(__file__).resolve().parents[1]
source = (root / 'server' / 'cube-deals.js').read_text().split('= ',1)[1]
deals = json.loads(re.sub(r',\s*\]', ']', source))
half = Fraction(1,2)
floor = Fraction(3,20)
ceiling = 1 - floor

# Use all six faces, in top/bottom/north/south/east/west order.
def turns(die):
    u, b, n, s, e, w = die
    return [(w, e, n, s, u, b), (n, s, b, u, e, w)]

def code(die):
    return 100 * die[0] + 10 * die[2] + die[4]

orientations = {}
def visit(die):
    if code(die) in orientations:
        return
    orientations[code(die)] = die
    for child in turns(die):
        visit(child)
visit((1, 6, 2, 5, 3, 4))
assert len(orientations) == 24

@lru_cache(None)
def next_roll(k, code0):
    faces = turns(orientations[code0])
    out = []
    if k % 5 < 4:
        out.append((k + 1, code(faces[0])))
    if k < 20:
        out.append((k + 5, code(faces[1])))
    return out

def payoff(u, v, bonus):
    i, a = u
    j, b = v
    x = a // 100 * (2 if i in bonus else 1)
    y = b // 100 * (2 if j in bonus else 1)
    if i != j or x == y:
        return x - y
    return x + y if x < y else -(x + y)

def equilibrium(a, b, c, d):
    lo = max(min(a,b),min(c,d))
    hi = min(max(a,c),max(b,d))
    if lo == hi:
        # The live policy uses the equally weighted mixture if both
        # pure moves secure the value, otherwise a pure optimal move.
        p = half if min(a,b) == min(c,d) else int(min(a,b) == lo)
        q = half if max(a,c) == max(b,d) else int(max(a,c) == hi)
        return lo, p, q, False
    assert lo < hi
    den = a - b - c + d
    p = Fraction(d - c, den)
    q = Fraction(d - b, den)
    value = Fraction(a*d - b*c, den)
    assert 0 < p < 1 and 0 < q < 1
    assert p*a + (1-p)*c == p*b + (1-p)*d == value
    assert q*a + (1-q)*b == q*c + (1-q)*d == value
    return value, p, q, True

def tree(x,y,bonus,statistics=True,draw_value=0):
    matrix = []
    @lru_cache(None)
    def solve(i,j,lead):
        if i[0] == 24:
            assert j[0] == 24
            return ((lead > 0) - (lead < 0) if lead else draw_value, int(lead == 0), 0, 0, 0, False)
        a, b = next_roll(*i), next_roll(*j)
        entries = [solve(u,v,lead+payoff(u,v,bonus)) for u in a for v in b]
        if len(a) == 1:
            entries *= 2
        if len(b) == 1:
            entries = [t for e in entries for t in (e,e)]
        scores = [e[0] for e in entries]
        if not i[0]:
            matrix.extend(scores)
        value,p,q,mixed = equilibrium(*scores)
        draw = count = 0
        if statistics:
            weights = (p*q,p*(1-q),(1-p)*q,(1-p)*(1-q))
            count = int(mixed and floor <= p <= ceiling and floor <= q <= ceiling)
            for entry,weight in zip(entries,weights):
                if weight:
                    draw += weight*entry[1]
                    count += weight*entry[2]
        return value,draw,count,p,q,mixed
    result = solve((0,x),(0,y),0)
    solve.cache_clear()
    return result, matrix

def check():
    assert deals and len(deals) == len(set(tuple(r) for r in deals))
    draw = count = 0
    for left,right,x,y in deals:
        assert 1 <= left < right <= 23
        assert x < y and x in orientations and y in orientations
        (value,tie,steps,p,q,mixed),matrix = tree(x,y,(left,right))
        assert value == 0 and mixed
        assert floor <= p <= ceiling and floor <= q <= ceiling
        assert tie < Fraction(1,4) and steps > Fraction(3,2)
        for j in (left,right):
            (v,_,_,u,w,_),_ = tree(x,y,(j,),False)
            assert (v,u,w) != (value,p,q)
        if '--all' in argv or (left,right,x,y) == (9,22,123,214):
            print(left,right,x,y,'payoffs',*(str(a) for a in matrix),'right',p,q,'draw',tie,'mixed',steps,flush=True)
        draw += tie
        count += steps
    assert [14,15,415,653] in deals
    # A separate objective for a cut where the better qualifier advances
    # on equal totals. Try each protected role on the same course.
    (win_left,*_),_ = tree(415,653,(14,15),False,1)
    (win_right,*_),_ = tree(415,653,(14,15),False,-1)
    assert (1+win_left)*half == Fraction(2,3)
    assert (1-win_right)*half == Fraction(10,19)
    print('Protected with 415 or 653',(1+win_left)*half,(1-win_right)*half)
    print('Deals',len(deals),'roles',2*len(deals))
    print('Draw chance',float(draw/len(deals)))
    print('Expected substantial mixed decisions',float(count/len(deals)))

if __name__ == '__main__':
    check()
