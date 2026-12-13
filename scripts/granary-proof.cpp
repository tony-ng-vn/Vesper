// g++ -std=c++17 -O3 scripts/granary-proof.cpp -o /tmp/granary
// /tmp/granary --census trailing   # all 4^12 deals, reduced by rotation
// /tmp/granary --census ABABABABABAB   # the previous rule
// /tmp/granary --orders 512 811203
// echo 112233441234 | /tmp/granary --boards   # exact first margin
#include <algorithm>
#include <array>
#include <random>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <string>

namespace {
using Board = std::array<unsigned char, 12>;
std::uint64_t nodes = 0;
std::string order = "trailing";
bool trailing = true;
bool valid(std::string s) {
  if (s == "trailing") return true;
  return s.size() == 12 && s[0] == 'A' && std::count(s.begin(), s.end(), 'A') == 6 &&
         std::count(s.begin(), s.end(), 'B') == 6;
}

// Can the mover force at least 'need' more seeds than the other seat
// over the remaining moves? Empty pits contribute nothing in either hand.
// Integer complements give a two-outcome search for each proposed bound.
bool can(const Board& b, int left, int total, int need, int lead = 0) {
  ++nodes;
  if (need > total) return false;
  if (need <= -total) return true;
  int moves[12], count = 0;
  for (int k = 0; k != 12; ++k) {
    const int n = b[k];
    if (!n) continue;
    const int last = (k + n) % 12;
    const int gain = (last == k ? 0 : b[last]) + (n + 11) / 12;
    if (left == 1) {
      if (gain >= need) return true;
      continue;
    }
    // Try larger harvests first. Every legal pit remains in the search.
    const int code = gain * 16 + k;
    int j = count++;
    while (j && moves[j-1] < code) {
      moves[j] = moves[j-1];
      --j;
    }
    moves[j] = code;
  }
  if (left == 1) return false;
  for (int j = 0; j != count; ++j) {
    const int k = moves[j] % 16;
    const int gain = moves[j] / 16;
    Board child = b;
    const int n = child[k];
    child[k] = 0;
    int last = k;
    for (int q = 0; q != n; ++q) {
      if (++last == 12) last = 0;
      ++child[last];
    }
    assert(child[last] == gain);
    child[last] = 0;
    // A repeat turn keeps the same point of view. Passing it reverses
    // the threshold and complements the opponent's answer.
    // On the second pick of a pair (odd number of picks left), the
    // responder opens next if still behind or newly level.
    const bool repeat = trailing ? (left % 2 && lead + gain <= 0)
                                 : order[12-left] == order[13-left];
    if (repeat) {
      if (can(child, left-1, total-gain, need-gain, lead+gain)) return true;
    } else if (!can(child, left-1, total-gain, gain-need+1, -lead-gain)) return true;
  }
  return false;
}

int sum(const Board& b) {
  int total = 0;
  for (int n : b) total += n;
  return total;
}

int margin(Board b) {
  const int total = sum(b);
  int lo = -total, hi = total+1;
  while (hi-lo > 1) {
    const int mid = lo + (hi-lo)/2;
    if (can(b, 12, total, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Clockwise sowing distinguishes a reflection from a rotation. Keep one
// lexicographically least orientation and weight by its distinct rotations.
constexpr unsigned deals = 1u << 24;
int orbit(unsigned x) {
  unsigned y = x;
  for (int r = 1; r <= 12; ++r) {
    y = ((y << 2) & (deals-1)) | (y >> 22);
    if (y < x) return 0;
    if (y == x) return r;
  }
  return 0;
}
std::string digits(const Board& b) {
  std::string str;
  for (int n : b) str.push_back(char('0'+n));
  return str;
}
}  // namespace

int main(int argc, char** argv) {
  const std::string option = argc > 1 ? argv[1] : "";
  if (option == "--orders") {
    const int trials = argc > 2 ? std::stoi(argv[2]) : 512;
    const unsigned seed = argc > 3 ? std::stoul(argv[3]) : 811203u;
    if (trials < 1) return 2;
    std::mt19937 rng(seed);
    const std::string schedules[] = {
      "ABABABABABAB", "ABBABABABABA", "ABABBABABABA", "ABABABBABABA",
      "ABABABABBABA", "ABABABABABBA", "ABBAABBAABBA", "ABABBABAABAB", "trailing"
    };
    for (const auto& plan : schedules) {
      assert(valid(plan));
      order = plan;
      trailing = order == "trailing";
      rng.seed(seed);
      std::array<int, 97> counts{};
      int wins = 0, ties = 0;
      for (int trial = 0; trial < trials; ++trial) {
        const unsigned x = rng();
        Board b;
        for (int i=0; i<12; ++i) b[i]=1+((x>>(22-2*i))&3u);
        const int lead = margin(b);
        ++counts[48+lead];
        wins += lead > 0;
        ties += lead == 0;
      }
      std::cout << plan << " seed " << seed << " wins " << wins << " ties " << ties
                << " losses " << trials-wins-ties << " margins";
      for (int n=-48; n<=48; ++n) if (counts[48+n])
        std::cout << ' ' << n << "=" << counts[48+n];
      std::cout << std::endl;
    }
    return 0;
  }
  if (argc > 2) {
    order = argv[2];
    trailing = order == "trailing";
    if (!valid(order)) return 2;
  }
  if (option == "--boards") {
    std::string line;
    while (std::cin >> line) {
      if (line.size()!=12) return 2;
      Board b;
      for (int i=0; i<12; ++i) {
        if (line[i]<'1' || line[i]>'4') return 2;
        b[i] = line[i]-'0';
      }
      std::cout << line << ' ' << margin(b) << '\n';
    }
    return 0;
  }
  const unsigned stride = option == "--sample" ? 101u : 1u;
  if (stride==1 && !option.empty() && option!="--census") return 2;
  unsigned classes=0, counts[3]={}, weights[3]={};
  std::string examples[3];
  for (unsigned x=0; x<deals; x+=stride) {
    const int times = orbit(x);
    if (!times) continue;
    ++classes;
    Board b;
    for (int i=0; i<12; ++i) b[i]=1+((x>>(22-2*i))&3u);
    const int total=sum(b);
    const int outcome=can(b,12,total,1)?0:can(b,12,total,0)?1:2;
    ++counts[outcome];
    weights[outcome]+=times;
    if (examples[outcome].empty()) examples[outcome]=digits(b);
    if (classes%100000==0)
      std::cerr << "rotations " << classes << " nodes " << nodes << '\n';
  }
  if (stride==1) assert(weights[0]+weights[1]+weights[2]==deals);
  std::cout << order << " stride " << stride << " classes " << classes << " nodes " << nodes << '\n';
  for (int i=0; i<3; ++i)
    std::cout << (i==0?"first":i==1?"draw":"second") << ' ' << counts[i] << ' '
              << weights[i] << ' ' << examples[i] << '\n';
}
