export type Step =
  | { kind: 'show'; fen: string; text: string; arrows?: [string, string][]; marks?: string[] }
  | { kind: 'solve'; fen: string; ask: string; answer: string[]; hint: string; done: string }
  | { kind: 'play'; fen: string; ask: string; goal: 'mate' | 'promote' | 'draw' | 'win'; tip: string }
export interface Lesson { id: string; name: string; group: string; blurb: string; theme?: string; steps: Step[] }

export const MIDDLEGAME: Lesson[] = [
  { id: 'safety', name: 'The safety check', group: 'Every move', theme: 'free', blurb: 'The habit that wins the most games: look before you land.', steps: [
    { kind: 'show', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', text: 'Before every move ask three questions. What did their last move attack? What can they take after mine? Do I have a check or a capture? It takes ten seconds and removes most blunders.', arrows: [['c4', 'f7'], ['f3', 'e5']] },
    { kind: 'solve', fen: '6k1/ppp2ppp/3p4/8/4P3/5N2/PPP2PPP/6K1 w - - 0 1', ask: 'Your knight can jump to e5. Is it safe there? Play any move that loses nothing.', answer: ['e4e5', 'f3d4', 'f3g5', 'f3h4', 'f3e1', 'f3d2', 'a2a3', 'a2a4', 'b2b3', 'b2b4', 'c2c3', 'c2c4', 'g2g3', 'g2g4', 'h2h3', 'h2h4', 'g1h1', 'g1f1'], hint: 'Look at the black pawn on d6. Which squares does it attack?', done: 'Good. You saw that the pawn guards e5 and kept your knight. That one look is the whole habit.' },
    { kind: 'solve', fen: '3r2k1/pp3ppp/8/8/3b4/5N2/PP3PPP/3R2K1 w - - 0 1', ask: 'Count attackers and defenders on d4. Can you win something?', answer: ['f3d4', 'd1d4'], hint: 'Two of your pieces hit d4. Only one of theirs guards it.', done: 'Two attackers beat one defender. When you have a choice, start with the cheaper piece.' },
  ] },
  { id: 'cct', name: 'Checks, captures, threats', group: 'Every move', theme: 'mate', blurb: 'A search order that finds tactics for you.', steps: [
    { kind: 'show', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', text: 'Look at forcing moves first, in this order: checks, captures, threats. Your opponent has few replies to them, so they are the easiest to calculate.', arrows: [['d1', 'd8']] },
    { kind: 'solve', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ask: 'You have one check. Follow it to the end.', answer: ['d1d8'], hint: 'The black king has no air behind its pawns.', done: 'Back-rank mate. Three pawns that never moved became a cage.' },
    { kind: 'solve', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', ask: 'Two pieces aim at the same square next to the king. Finish it.', answer: ['h5f7'], hint: 'f7 is protected only by the king.', done: 'Checkmate. The bishop protects the queen, so the king cannot take her.' },
  ] },
  { id: 'fork', name: 'Forks', group: 'Tactics', theme: 'fork', blurb: 'One piece, two targets.', steps: [
    { kind: 'show', fen: '4k3/8/8/3N4/8/8/8/4K3 w - - 0 1', text: 'Any piece can fork, but knights are best at it, because no other piece can hit back along the same path. Look for enemy pieces standing a knight move away from one shared square.', marks: ['c7', 'e7', 'b6', 'f6', 'b4', 'f4', 'c3', 'e3'] },
    { kind: 'solve', fen: 'r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1', ask: 'Find the square that touches both the king and the rook.', answer: ['d5c7'], hint: 'Which square is a knight move from both e8 and a8?', done: 'The king has to move, then you take the rook in the corner.' },
    { kind: 'solve', fen: '4k3/pp3ppp/8/2r1n3/8/3P4/PPP2PPP/3RK2R w K - 0 1', ask: 'Pawns fork too. Hit two pieces with one step.', answer: ['d3d4'], hint: 'Your d-pawn attacks diagonally.', done: 'A pawn is worth one, so whatever it takes is a profit.' },
  ] },
  { id: 'pin', name: 'Pins and skewers', group: 'Tactics', theme: 'pin', blurb: 'Two pieces on one line.', steps: [
    { kind: 'show', fen: '4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', text: 'A pinned piece cannot move without exposing something bigger behind it. Here the knight may not move at all, because the king is behind it. Attack a pinned piece again, ideally with a pawn.', arrows: [['b5', 'e8']] },
    { kind: 'solve', fen: '4k3/pp3ppp/2n5/1B6/3P4/8/PP3PPP/4K3 w - - 0 1', ask: 'The knight on c6 is pinned. Add a cheap attacker.', answer: ['d4d5'], hint: 'A pawn is the best attacker, because any trade favours it.', done: 'The knight may not move, so the pawn simply takes it next turn.' },
    { kind: 'solve', fen: '3q4/8/8/3k4/8/8/6PP/R5K1 w - - 0 1', ask: 'King in front, queen behind. That is a skewer.', answer: ['a1d1'], hint: 'Give check along the d-file.', done: 'The king must step aside and the queen falls.' },
  ] },
  { id: 'discover', name: 'Discovered attacks', group: 'Tactics', theme: 'discovered', blurb: 'Move one piece to unleash another.', steps: [
    { kind: 'show', fen: '3qk3/8/8/8/3B4/8/8/3RK3 w - - 0 1', text: 'When one of your pieces blocks another\'s line, moving it creates two threats in one turn. If the piece that moves gives check, the opponent has no time to save the other target.', arrows: [['d1', 'd8']] },
    { kind: 'solve', fen: '3q2k1/5pp1/8/8/8/3B4/5PPP/3R2K1 w - - 0 1', ask: 'Your bishop is in the way of your rook. Move it with check.', answer: ['d3h7'], hint: 'Which bishop move gives check?', done: 'The king has to deal with the bishop, and the rook takes the queen.' },
  ] },
  { id: 'trade', name: 'When to trade', group: 'Strategy', blurb: 'Ahead in material? Trade pieces. Behind? Keep them.', steps: [
    { kind: 'show', fen: '3r2k1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1', text: 'Being one piece up matters more as the board empties. Five against four is a fight. One against none is a win. When you are ahead, trade pieces but keep pawns.', arrows: [['d2', 'd8']] },
    { kind: 'solve', fen: '3r2k1/pp3ppp/8/8/8/8/PP1R1PPP/3R2K1 w - - 0 1', ask: 'You have an extra rook. Simplify.', answer: ['d2d8'], hint: 'Capture on d8. What can Black do?', done: 'Mate, as it happens! Offering trades often wins on its own, because the other side has to avoid them.' },
    { kind: 'play', fen: '3r2k1/pp3ppp/2n5/8/8/2N1B3/PP3PPP/3R2K1 w - - 0 1', ask: 'You are a bishop ahead. Trade what you can and bring it home.', goal: 'win', tip: 'Offer the rooks first. Then win pawns and promote.' },
  ] },
  { id: 'files', name: 'Rooks and open files', group: 'Strategy', blurb: 'Rooks need roads. Find them one.', steps: [
    { kind: 'show', fen: 'r4rk1/pp3ppp/2p5/8/8/2P5/PP3PPP/R4RK1 w - - 0 1', text: 'A file with no pawns is an open file. The first rook to take it can march to the seventh rank, attacking pawns from the side and locking the king in.', marks: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'] },
    { kind: 'solve', fen: '5rk1/p4ppp/1p6/8/8/1P6/P4PPP/3R2K1 w - - 0 1', ask: 'Your rook controls the open file. Make it count.', answer: ['d1d7'], hint: 'The seventh rank is full of pawns.', done: 'On the seventh, the rook attacks a7 and Black is tied to defending.' },
  ] },
  { id: 'attack', name: 'Attacking the king', group: 'Strategy', theme: 'mate', blurb: 'Bring more attackers than they have defenders.', steps: [
    { kind: 'show', fen: 'r1bq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/R2QK2R w KQ - 0 1', text: 'An attack needs about three pieces near the king. Count yours and theirs in that corner. If you have more, look for a way to break the pawn cover. If not, bring another piece first.', arrows: [['d3', 'h7'], ['f3', 'g5'], ['d1', 'h5']] },
    { kind: 'solve', fen: 'r1b2rk1/pppn1p1p/4p1p1/6N1/8/3B3Q/PPP2PPP/R5K1 w - - 0 1', ask: 'Queen and knight look at the same pawn. Finish the attack.', answer: ['h3h7'], hint: 'The knight on g5 protects one square next to the king.', done: 'Queen and knight work beautifully together: the knight protects her while she takes away every escape.' },
  ] },
  { id: 'worst', name: 'Improve your worst piece', group: 'Strategy', blurb: 'What to do when there is nothing to do.', steps: [
    { kind: 'show', fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1', text: 'No tactics? Find the piece doing the least and give it a job. Here it is the c1 bishop and the a1 rook behind it. One small improvement each turn adds up to a winning position.', arrows: [['c1', 'g5'], ['c1', 'e3']] },
    { kind: 'play', fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1', ask: 'Play on from here. Each turn, name your worst piece and improve it.', goal: 'win', tip: 'Bishops want long diagonals, knights want central squares no pawn can attack, rooks want open files.' },
  ] },
]

export const ENDGAMES: Lesson[] = [
  { id: 'ladder', name: 'Two-rook ladder', group: 'Checkmates', blurb: 'The easiest mate to learn. Do it until it is boring.', steps: [
    { kind: 'show', fen: '8/8/8/4k3/7R/R7/8/4K3 w - - 0 1', text: 'One rook guards a rank like a fence. The other gives check on the next rank, and the king has to step back. Repeat until it runs out of board.', arrows: [['a3', 'a5']] },
    { kind: 'solve', fen: '4k3/7R/R7/8/8/8/8/4K3 w - - 0 1', ask: 'The king is on the last rank and one rook guards the seventh. Finish.', answer: ['a6a8'], hint: 'Check on the eighth rank.', done: 'That is the whole technique.' },
    { kind: 'play', fen: '8/8/8/4k3/8/8/8/RR2K3 w - - 0 1', ask: 'Your turn. Walk the king to the edge and mate it.', goal: 'mate', tip: 'If the king attacks a rook, slide that rook to the far side of the same rank.' },
  ] },
  { id: 'kq', name: 'King and queen', group: 'Checkmates', blurb: 'Box the king in, bring yours, avoid stalemate.', steps: [
    { kind: 'show', fen: '8/8/8/3k4/8/4Q3/8/4K3 w - - 0 1', text: 'Keep your queen a knight move away from the king. Each time it steps, copy the step. Its box shrinks until it is stuck on the edge. Then stop and walk your own king over.', marks: ['e3'] },
    { kind: 'solve', fen: '7k/8/5K2/8/8/8/6Q1/8 w - - 0 1', ask: 'Mate in one. Careful: one tempting move is stalemate.', answer: ['g2g7'], hint: 'Your king protects g7.', done: 'With the king close by, the queen can stand right next to the enemy king.' },
    { kind: 'play', fen: '8/8/8/3k4/8/8/8/2Q1K3 w - - 0 1', ask: 'Mate from the middle of the board.', goal: 'mate', tip: 'Before each queen move, check that the enemy king still has a legal move unless it is in check.' },
  ] },
  { id: 'kr', name: 'King and rook', group: 'Checkmates', blurb: 'The mate every player needs.', steps: [
    { kind: 'show', fen: '8/8/8/3k4/8/3K4/8/7R w - - 0 1', text: 'The rook makes a wall. Your king walks opposite theirs. When the kings face each other with one square between, a check from the side pushes theirs back a rank.', arrows: [['h1', 'h5']] },
    { kind: 'solve', fen: '3k4/8/3K4/8/8/8/8/7R w - - 0 1', ask: 'Kings face each other and theirs is on the edge.', answer: ['h1h8'], hint: 'Check from the side.', done: 'Your king covers the three squares in front. The rook covers the rank.' },
    { kind: 'play', fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', ask: 'Do the whole thing.', goal: 'mate', tip: 'When nothing works, make a waiting move with the rook along its wall.' },
  ] },
  { id: 'opposition', name: 'The opposition', group: 'Pawn endings', blurb: 'The secret behind every king and pawn ending.', steps: [
    { kind: 'show', fen: '4k3/8/4K3/4P3/8/8/8/8 b - - 0 1', text: 'When the kings face each other with one square between, whoever does NOT have to move holds the opposition. The other king must give way.', marks: ['e7'] },
    { kind: 'solve', fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', ask: 'Take the opposition.', answer: ['e5e6'], hint: 'Stand directly opposite the king.', done: 'Black has to step aside, and your king escorts the pawn home.' },
    { kind: 'play', fen: '4k3/8/8/8/4K3/4P3/8/8 w - - 0 1', ask: 'Promote the pawn. Lead with the king, not the pawn.', goal: 'promote', tip: 'Get your king two ranks in front of the pawn and keep facing the enemy king.' },
    { kind: 'play', fen: '8/8/8/4k3/8/4P3/4K3/8 b - - 0 1', ask: 'Now defend. You are Black, a pawn down. Hold the draw.', goal: 'draw', tip: 'Stay in front of the pawn. When you have to retreat, go straight back, never diagonally.' },
  ] },
  { id: 'square', name: 'The square of the pawn', group: 'Pawn endings', blurb: 'Know at a glance if a king can catch a pawn.', steps: [
    { kind: 'show', fen: '8/8/8/P3k3/8/8/8/7K w - - 0 1', text: 'Draw a square from the pawn to its promotion rank. If the enemy king can step inside it, the pawn is caught. Here the square runs from a5 to d8. With White to move, the pawn steps first, the square shrinks, and the king on e5 is left outside.', marks: ['a5', 'b5', 'c5', 'd5', 'a6', 'b6', 'c6', 'd6', 'a7', 'b7', 'c7', 'd7', 'a8', 'b8', 'c8', 'd8'] },
    { kind: 'solve', fen: '8/8/8/P3k3/8/8/8/7K w - - 0 1', ask: 'Trust the square.', answer: ['a5a6'], hint: 'Do not bring your king. Just run.', done: 'The king is always one step short. Wait a single move and it would have stepped inside.' },
  ] },
  { id: 'breakthrough', name: 'Pawn breakthrough', group: 'Pawn endings', blurb: 'Give two pawns to queen the third.', steps: [
    { kind: 'show', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', text: 'Three pawns face three pawns, and all of yours are further up the board. One of them can always get through, if you push the right one first.', arrows: [['b5', 'b6']] },
    { kind: 'solve', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', ask: 'Start with the middle pawn.', answer: ['b5b6'], hint: 'If the a-pawn takes, push the c-pawn. If the c-pawn takes, push the a-pawn.', done: 'Whichever way Black captures, a path opens on the other side.' },
    { kind: 'play', fen: '6k1/ppp5/8/PPP5/8/8/8/6K1 w - - 0 1', ask: 'Now carry it through.', goal: 'promote', tip: 'After b6, answer ...axb6 with c6, and ...cxb6 with a6.' },
  ] },
  { id: 'lucena', name: 'Building a bridge', group: 'Rook endings', blurb: 'The Lucena position: how to win with rook and pawn.', steps: [
    { kind: 'show', fen: '3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1', text: 'Your king stands in front of its own pawn. If it steps out, the rook gives endless checks. The answer is to put your rook on the fourth rank, where it can block those checks.', marks: ['e4'] },
    { kind: 'solve', fen: '3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1', ask: 'Prepare the bridge.', answer: ['e1e4', 'e1f1'], hint: 'Fourth rank.', done: 'Next the king comes out, and when the checks start, the rook drops in to block.' },
    { kind: 'play', fen: '3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1', ask: 'Win it.', goal: 'promote', tip: 'Re4, then Ke7 or Kc7 at the right moment. Block the last check with the rook.' },
  ] },
  { id: 'philidor', name: 'The third-rank defense', group: 'Rook endings', blurb: 'The Philidor position: how to draw a pawn down.', steps: [
    { kind: 'show', fen: '3k4/7R/1r6/3KP3/8/8/8/8 b - - 0 1', text: 'You are Black. Keep the rook on the sixth rank so the white king cannot come forward. As soon as the pawn steps to e6, run your rook to the far end and check from behind.', marks: ['a6', 'b6', 'c6', 'd6', 'e6', 'f6', 'g6', 'h6'] },
    { kind: 'play', fen: '3k4/7R/1r6/3KP3/8/8/8/8 b - - 0 1', ask: 'Hold the draw for twenty moves.', goal: 'draw', tip: 'Shuffle along the sixth rank. When the pawn reaches e6, go to b1 and check from behind.' },
  ] },
]
