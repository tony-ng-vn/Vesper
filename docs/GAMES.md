# The Vesper game register

This file is generated from the server's public rule descriptions and the shared floor plan. Run `npm run registry` after a change. The rule handlers and the tests are the authoritative implementation. See [source coverage](RESEARCH.md) for the separate television research.

The house has **21 spaces and 61 playable entries**, comprising 51 competitive games, 2 cooperative games and 8 solo challenges. Several are variations on related mechanics. All have a seat, a rule description, a result and a legal-play simulation. Simulation exercises termination and legal actions. It does not prove strategic balance or show-rule fidelity. Tests also check selected scoring and privacy properties. Browser checks include one match and private review per game. See [STATUS.md](STATUS.md).

In human duels and cooperative pairs the server limits a decision to 90 seconds. Bot practice has no per-action clock. The Great Square has its own hour limit. A lost connection can resume by guest token. Human clocks continue running. A draw in a survival elimination round is resolved by the tournament rules.

## I · Grand Arena · Vesper · Season 1 · The Invitation

### Crown & Ash

Duel or 3–8 player tournament table · Sealed cards · `crown`

Each player holds cards 1–7. Play each card once. The highest card wins crowns. The lowest wins ash. A tie for the winning rank burns the prize. The order of the remaining prizes is visible. Players lock their choices privately. Highest score after 7 rounds wins. Equal totals draw.

### Nine Men’s Morris

Duel · Classic · `mill`

Place nine stones each on the intersections. Three on a connected line forms a mill. Remove one opposing stone outside a mill, or any if all are protected. Then move along a line. With three stones you may fly anywhere. Reduce the other side to two or block it to win. A draw follows 60 quiet moves or 180 turns.

### Meridian

Duel · Territory · `orbit`

Alternate claiming numbered tiles for their value. Flank a single opposing piece between two of yours horizontally or vertically to steal its value. The highest total wins when play stops or no tiles remain.


## II · The Library · Vesper · Season 1 · The Invitation

### Knight’s Tour

Solo · Solo puzzle · `tour`

Visit all 25 tiles exactly once. Start anywhere. Each step moves two squares in one direction and one at a right angle. If you get stuck, the run ends.

### Cryptogram

Solo · Codebreaking · `cipher`

Find the 4-digit code, using 1–6 without repeats. Submit one digit at a time. After every guess, ● means right digit and position, ○ means correct digit elsewhere. Feedback is unordered. You have eight attempts.

### Anagram Hall

Duel · Wordplay · `word`

Rearrange the letters to make one of the listed words. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.


## III · Living Quarters · Vesper · Season 1 · The Invitation

### Twins

Duel · Memory · `pairs`

Turn over two tiles. Keep each matching pair for a point and another turn. On a miss both tiles are recorded briefly in the ledger and play passes. Most pairs wins.

### Three of a Kind

Duel · Dice · `dice`

Roll four private dice. Discard one to make your best trio. Triples beat a three-number straight, then a pair, then high dice. Within each class the greater total wins a point. Equal totals split no points. Players lock their choices privately. Highest score after 5 rounds wins. Equal totals draw.

### Over / Under

Duel · Prediction · `small`

Both begin with 0–10. Predict whether your opponent will beat a public dealer card, and play a card of your own. Correct predictions score 2. Meeting the dealer exactly blocks that prediction and scores 1 for the player. Used cards leave play. Players lock their choices privately. Highest score after 6 rounds wins. Equal totals draw.


## IV · Bedchambers · Vesper · Season 1 · The Invitation

### Looking Glass

Duel · Spatial · `mirror`

The left and right halves should reflect each other. Identify the row with a mismatch. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### Lost Portraits

Duel · Memory · `recall`

Memorize the sequence before turning it over. Remember which symbol was in the requested position, counting from one. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.


## V · The Refectory · Vesper · Season 1 · The Invitation

### The Granary

Duel · Strategy · `sow`

Empty a pit. Sow clockwise around the edge, one seed per pit, starting in the next pit. Take every seed in the last pit you reach. Each player sows once per round. The lower total opens the next round. On a tie, switch starters. Highest score wins after six rounds or when the pits are empty.

### The Spire

Duel · Arithmetic · `tower`

Evaluate from the bottom upward. Apply the operation on each new floor to the running total. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.


## VI · Private Council · Vesper · Season 2 · The Council

### The Covenant

Duel · Negotiation · `pact`

Share together for 3 each. If one defects, the defector earns 5 and the other earns nothing. Two betrayals earn 1 each. Talk between choices. Your opponent may remember past betrayals. Players lock their choices privately. Highest score after 6 rounds wins. Equal totals draw.

### The Masquerade

Duel · Deduction · `veil`

Each round one player is the Keeper, the other a Spy. The Keeper privately sees the true seal and may tell the truth or lie in chat. The Spy predicts a seal. A hit earns the Spy 3, a miss gives the Keeper 1. The Keeper must also lock their prediction of the Spy’s guess for a bonus point. Players lock their choices privately. Highest score after 6 rounds wins. Equal totals draw.

### False Witness

Duel · Bluff · `claim`

A witness sees a private number from 1–9 and claims a value at least that high. The rival may trust it, giving its value to the witness, or challenge. A lie caught gives the rival 6, an honest challenge gives the witness 8. Alternate for six rounds. Highest total wins.


## VII · Card Salon · Vesper · Season 1 · The Invitation

### Velvet River

Duel · Poker · `river`

See three shared cards and three private cards. Discard one of your three. Best five-card poker hand scores 1. Standard ranks from high card to straight flush. Aces can be low in a straight. T means ten. Players lock their choices privately. Highest score after 5 rounds wins. Equal totals draw.

### The Last Draw

Duel · Push your luck · `draw`

Draw from a deck with numbers 1 to 8 and three voids. Bank at any time. A void loses this turn. Each player gets four turns. Highest total wins.

### Twenty One

Duel · Push your luck · `twenty`

Draw cards numbered 1 to 10. Stop near 21 without exceeding it. Going over scores zero. The second player acts after the first stands.

### Afterimage

Duel · Poker · `memory`

Memorize six cards in order. Turn them over to reveal three shared cards. Pick two positions to make a five-card poker hand. The stronger hand scores 1. If you both pick the same position, the weaker hand scores instead. Equal hands score nothing. Standard ranks from high card to straight flush. Aces can be low in a straight. T means ten. Players lock their choices privately. Highest score after 5 rounds wins. Equal totals draw.

### The Procession

Duel · Sealed cards · `stairs`

Start with ranks 1 to 8. Play one unused card each round. Higher wins 2, but consecutive cards give the lower card 3 instead. Ties score nothing. Players lock their choices privately. Highest score after 8 rounds wins. Equal totals draw.


## VIII · Exchange · Vesper · Season 2 · The Council

### Silent Auction

Duel · Auction · `bid`

Bid from 15 coins for a changing lot. Higher bidder alone pays and claims it. Ties cancel the lot. Players lock their choices privately. Highest score after 6 rounds wins. Equal totals draw.

### The Ticker

Duel · Market · `stock`

Choose a firm at 2, 5 or 9. Different firms pay their prices. Share a firm and each gets half, rounded down. You start with three warrants. Buying the 2 spends one automatically, even on a split. A 2 backed by a warrant takes all 11 against a 9. With no warrants left, the 2 pays normally. Double all payouts on day nine after rounding. Players lock their choices privately. Highest score after 9 rounds wins. Equal totals draw.


## IX · Mosaic Hall · Vesper · Season 2 · The Council

### Cloister Garden

Duel · Territory · `garden`

Alternate claiming numbered tiles for their value. Each friendly orthogonal neighbour adds two bonus points. Stop after eight turns each. The highest total wins when play stops or no tiles remain.

### Ramparts

Duel · Territory · `walls`

Alternate claiming numbered tiles for their value. Under the house rule the second player starts with 1 point. Your rival scores the highest free tile sharing an edge with your choice. That tile becomes a wall. Break ties east, west, south, then north. The highest total wins when play stops or no tiles remain.

### High Ground

Duel · Strategy · `stack`

Connect four visible stones in a row on a 5 × 5 board. Diagonals count. Place a stone on an empty square or cover a rival stone. A new second layer is protected for one reply. A third layer locks that square for good. Numbers show height. Scores show the longest line so far. With no legal move, the game draws.

### Pilgrim’s Path

Duel · Territory · `trail`

Alternate claiming numbered tiles for their value. After your first step, move only to an orthogonal neighbour of your last tile. Blocked players pass. Stop after 24 moves or when both are stuck. The highest total wins when play stops or no tiles remain.


## X · Prison Wing · Vesper · Season 2 · The Council

### Veiled Five

Duel · Memory · `blind`

Take turns on a 9 × 9 board. Sigils hide ownership. Remember who played where. Five or more in a straight line wins, including diagonals. Scores show the longest runs. If neither side can still make five, the game draws regardless of score.

### Three Locks

Solo · Codebreaking · `lock`

Find the 3-digit code, using 1–6 with repeats allowed. Submit one digit at a time. After every guess, ● means right digit and position, ○ means correct digit elsewhere. Feedback is unordered. You have eight attempts.

### Loadstone

Duel · Risk · `weights`

Play weights 1 to 7 once each. The heavier scores its weight unless the combined load exceeds the public limit. Then the lighter scores its weight. Ties score nothing. Players lock their choices privately. Highest score after 7 rounds wins. Equal totals draw.


## XI · Death Room · Vesper · Season 2 · The Council

### Gomoku

Duel · Strategy · `five`

Place one stone per turn on an empty square. Five or more in a straight line wins, including diagonals. Scores show the longest runs. If neither side can still make five, the game draws regardless of score.

### Liar’s Dice

Duel · Bluff · `doubt`

You each roll three hidden dice. Claim how many dice between both hands show one face. Raise the count or, at the same count, raise the face. Challenge a claim to reveal both hands. If at least that many exist the claimant scores, otherwise the challenger does. First to two wins.

### Keystone

Duel · Arithmetic · `pyramid`

Each stone is the sum of the two touching it below. Solve the missing stone. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.


## XII · The Annex · Vesper · Season 3 · The Reliquary

### Crosswind

Duel · Race · `race`

Roll to build a temporary lead. Rolling 1 loses this turn. Bank to move forward. First to bank 30 wins. After 24 turns the leader wins.

### Labyrinth

Solo · Pathfinding · `maze`

Route the pawn from top left to bottom right. Move orthogonally through open spaces. Reach the exit within 16 steps.

### The Well

Duel · Push your luck · `risk`

Draw a stone for 1–5 points. The risk of losing your turn starts at 1 in 8 and grows by one per draw. Bank safely before it collapses. After three turns each the highest total wins.


## XIII · Undercroft · Vesper · Season 3 · The Reliquary

The gate is an environmental puzzle. Look for the three brass clues and speak with nearby residents.

### Thread of Gold

Duel · Pathfinding · `path`

The pawn starts on a random square, with each checkerboard colour equally likely. Take turns extending one shared path into an adjacent unvisited space. No diagonal moves. Trap your opponent with no moves to win.


## XIV · Exile · Vesper · Season 3 · The Reliquary

### Order of Nine

Duel · Deduction · `magic`

Rows, columns and diagonals in this 3 × 3 magic square each sum to 15. Find the value under the question mark. Dots cover other tiles. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### The Census

Duel · Counting · `rect`

Count all axis-aligned rectangles whose values sum to the target. Single squares and overlapping rectangles count. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### The Embassy

Duel · Knowledge · `flags`

Match a country flag to its country. Each group of signals changes every round. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.


## XV · The Reliquary · Vesper · Season 3 · The Reliquary

### Eclipse

Solo · Logic · `eclipse`

Turn off every light in 15 presses. Each press flips that square and each orthogonal neighbour. Pressing twice cancels.


## XVI · Scriptorium · Vesper · Season 3 · The Reliquary

### Silent Order

Solo · Deduction · `order`

A secret sequence contains 1–5 once each. Build a guess by choosing digits. Each guess reveals how many are in the correct position. Deduce the order within eight attempts.

### Golden Mean

Duel · Arithmetic · `formula`

Start with three private digits. Both players see a target and two pairs. Claim one pair in secret. Different choices give each player their pair. If both choose the same pair, neither gets extra digits. Take turns building a total from left to right. Use each tile at most once. Bank after at least three digits or use them all. Closest to the target earns one point. Fewer digits break ties. A full tie scores nothing. Most points after three rounds wins.

### The Oracle

Duel · Deduction · `oracle`

The other player holds one secret number from 1 to 24. Ask a yes or no question each turn, or guess their number. A wrong guess ends your turn and reveals that number is wrong. The first correct guess wins. Questions are private. Each player gets twelve turns.

### The Great Square

Solo · Solo puzzle · `seven`

Arrange the numbers 1–49 in a 7 × 7 square. Each row, column and long diagonal must total 175. Select two tiles to exchange them. Begin with a shuffled puzzle or scramble every tile. Solve within one hour.


## XVII · Observatory · Vesper · Season 3 · The Reliquary

### Gold Standard

Duel · Auction · `bound`

Bid 0–4 from 12 coins. High bid takes the lot and pays the difference. A tie splits the lot and each pays their bid. After six sales, add saved coins to twice your smallest color total. Highest score wins.

### Star Chart

Solo · Navigation · `route`

Reach the lower right in 12 steps. Follow the number on your current square exactly, horizontally or vertically. Land precisely on the star. Choose Undo to retrace a step.

### The Last Fence

Duel · Territory · `fence`

Alternate drawing one edge. Complete a square to claim it and move again. A double closure earns two squares. Most claimed squares wins when all edges are drawn.

### Constellation

Cooperative pair · Cooperative · `constellation`

The stars can start in different places. The first player joins the suns, then the second joins the moons. Starting at the highlighted star, move one square up, down, left or right. Paths cannot cross or share a square. Empty spaces are allowed. A trapped star ends the attempt.


## XVIII · The Orangery · Vesper · Season 1 · The Invitation

### Brass Balance

Duel · Deduction · `scale`

Three pairs were weighed. Deduce the weight of the star from the readings. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### Sum of Stars

Duel · Arithmetic · `sum`

Count three consecutive numbers in any straight line that add up to the target. Each segment counts once in any orientation. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### The Impostor

Duel · Observation · `difference`

Find the one symbol that appears twice. All other symbols appear only once. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### The Circuit

Cooperative pair · Logic · `relay`

Work together. Alternate pressing tiles to extinguish all lights in 18 presses. Each press flips that square and each orthogonal neighbour. Pressing twice cancels.


## XIX · Clock Court · Vesper · Season 2 · The Council

### Borrowed Time

Duel · Auction · `bells`

Allocate up to 20 seconds over seven bells. Both players pay their full time bid. More time claims one bell. Ties waste the time. Players lock their choices privately. Highest score after 7 rounds wins. Equal totals draw.

### Bagh-Chal

Duel · Classic · `goats`

Goats place all twenty before moving. Tigers start in the corners. Move one step along a line, or jump a single goat along a line to capture it as a tiger. Capture five to win. Goats win by trapping all tigers. Sixty moves without capture or 180 turns draws.

### Lantern Hunt

Duel · Deduction · `hunt`

Race to uncover a hidden lantern. Take turns searching. Every miss reveals the distance to the lantern measured in horizontal and vertical steps. The first to locate it wins.

### The Rolling Die

Duel · Spatial · `cube`

Roll right or down from the top left to the opposite corner in eight steps. Both players choose in secret. Your die is light. The dark die belongs to your rival. Each die shows its top, north and east faces. Roll right to lift the opposite of east. Roll down to lift north. Opposite faces add to seven. Each roll scores the new top face. Gold squares double it. A dark dot marks a possible meeting. On the same square, the lower face takes both scores. On equal faces, each keeps their own. You always meet at the finish. Highest total wins.


## XX · The Mint · Vesper · Season 3 · The Reliquary

### Opal Exchange

Duel · Auction · `gems`

Spend 18 coins on jewels. Only the high bidder pays. Each jewel scores 1 plus 2 per earlier matching jewel you own. Ties discard the lot. Players lock their choices privately. Highest score after 8 rounds wins. Equal totals draw.

### The Quarry

Duel · Spatial · `cubes`

Each square shows a column height. Count all cubes including hidden cubes below the top layer. Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.

### Guild Marks

Duel · Auction · `bingo`

Bid from 16 coins to mark a numbered tile on a shared 3 × 3 board. Both pay. A won tile scores 1 plus 4 per line you complete. Diagonals count. Players lock their choices privately. Highest score after 9 rounds wins. Equal totals draw.

### The Ledger

Duel · Strategy · `ledger`

Claim one tile per turn for its value. Your opponent must then play on the same row or column if possible. Scores above 25 bust. After four picks each, the closest to 25 without going over wins. Two busts draw.


## XXI · South Gardens · Vesper · Season 1 · The Invitation

Walk the gardens and enter the Orangery through the central arch.

