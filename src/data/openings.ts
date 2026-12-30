/** Each move is "san|why". Only the moves you play need a why; replies may have one too. */
export interface OpeningLine { id: string; name: string; moves: string[]; after: string }
export interface Opening { id: string; name: string; side: 'w' | 'b'; versus: string; blurb: string; plan: string[]; lines: OpeningLine[] }

export const OPENINGS: Opening[] = [
  {
    id: 'italian', name: 'Italian Game', side: 'w', versus: 'after 1.e4 e5',
    blurb: 'Natural moves, quick castling and an early eye on f7. The best first opening for White.',
    plan: ['Get the king castled by move five or six.', 'Build c3 and d3 first, then push d4 when it is supported.', 'Bring the b1 knight round to f1 and g3, aiming at the enemy king.'],
    lines: [
      { id: 'italian-main', name: 'Quiet Italian', after: 'Everything is protected and your king is safe. Next comes Nbd2, Nf1 and Ng3, with d4 when you are ready.', moves: [
        'e4|Take the center and open lines for the bishop and queen.', 'e5|Black does the same.', 'Nf3|Develop and attack the e5 pawn at once.', 'Nc6|Black defends it.',
        'Bc4|The bishop looks straight at f7, the weakest square in Black\'s camp.', 'Bc5|Black mirrors you.', 'c3|Prepares d4, so a pawn can recapture in the center.', 'Nf6|Black attacks e4.',
        'd3|Solid. It protects e4 and frees the c1 bishop.', 'd6|', 'O-O|King safe, rook closer to the center.', 'O-O|', 'Re1|The rook backs up e4, so d4 becomes a real option.', 'a6|Black makes a hiding place for the bishop.', 'Bb3|Step back early so ...Na5 or ...b5 never wins time.'] },
      { id: 'italian-two', name: 'Two Knights, slow and safe', after: 'The same setup works against a different move order. That is why this is a good system to learn first.', moves: [
        'e4|Take the center.', 'e5|', 'Nf3|Attack e5.', 'Nc6|', 'Bc4|Aim at f7.', 'Nf6|Now Black attacks e4 right away.', 'd3|Protect it calmly and avoid the wild lines.', 'Be7|',
        'O-O|Castle first, choose a plan second.', 'O-O|', 'Re1|Extra support for e4.', 'd6|', 'c3|Prepares d4 and gives the bishop a retreat on c2.'] },
      { id: 'damiano', name: 'Punish 2...f6', after: 'You are winning. The black king is in the open and you already have two extra pawns.', moves: [
        'e4|Take the center.', 'e5|', 'Nf3|Attack e5.', 'f6|A natural looking mistake. It weakens the diagonal to the king.', 'Nxe5|Take it anyway! The knight is bait.', 'fxe5|',
        'Qh5+|There is no good block: ...g6 loses the rook to Qxe5+.', 'Ke7|', 'Qxe5+|', 'Kf7|', 'Bc4+|Every move brings a new attacker with check.'] },
      { id: 'philidor', name: 'Against 2...d6', after: 'More space and freer pieces. Castle next, on either side.', moves: [
        'e4|Take the center.', 'e5|', 'Nf3|Attack e5.', 'd6|Solid, but it shuts in the f8 bishop.', 'd4|Strike while Black is passive.', 'exd4|', 'Nxd4|The knight lands in the middle.', 'Nf6|',
        'Nc3|Protect e4 and develop.', 'Be7|', 'Bf4|A free square for the bishop.'] },
    ],
  },
  {
    id: 'e4-rest', name: 'e4 against everything else', side: 'w', versus: 'Sicilian, French, Caro-Kann, Scandinavian',
    blurb: 'One simple answer to each of Black\'s other replies, all leading to easy development.',
    plan: ['Open the center early and develop toward it.', 'Trade on d5 when Black offers, and keep the position simple.', 'Bishop to d3, knight to f3, castle. The same shape every time.'],
    lines: [
      { id: 'alapin', name: 'Sicilian: the c3 way', after: 'You have a pawn in the center and Black\'s queen will have to move again.', moves: [
        'e4|Take the center.', 'c5|The Sicilian. Black fights for d4 from the side.', 'c3|Prepares d4 so you can recapture with a pawn.', 'd5|Black hits back at once.', 'exd5|Take, and the queen has to come out.', 'Qxd5|',
        'd4|Your pawn center arrives. Nc3 is not available, so the queen can stay a while.', 'Nf6|', 'Nf3|Develop and guard d4.'] },
      { id: 'french', name: 'French: exchange', after: 'Equal and easy to play. Rooks go to e1, and the c1 bishop has a clear road.', moves: [
        'e4|Take the center.', 'e6|The French. Solid, but it blocks the c8 bishop.', 'd4|Take the whole center while it is offered.', 'd5|', 'exd5|Opens the position so there is less theory to remember.', 'exd5|',
        'Nf3|Develop.', 'Nf6|', 'Bd3|Aim at h7.', 'Bd6|', 'O-O|King first.', 'O-O|', 'Re1|The rook takes the only open file.'] },
      { id: 'caro', name: 'Caro-Kann: exchange', after: 'A healthy game. Your knight can head to e5 later.', moves: [
        'e4|Take the center.', 'c6|The Caro-Kann. It prepares ...d5.', 'd4|Take the space.', 'd5|', 'exd5|Keep it simple.', 'cxd5|', 'Bd3|Stops the c8 bishop from settling on f5.', 'Nc6|', 'c3|Protect d4.', 'Nf6|', 'Bf4|Develop outside the pawn chain.'] },
      { id: 'scandi', name: 'Scandinavian', after: 'You have gained time on the queen and lead in development.', moves: [
        'e4|Take the center.', 'd5|Black challenges immediately.', 'exd5|Take it.', 'Qxd5|The queen is out early.', 'Nc3|Develop with an attack on the queen. That is a free move.', 'Qa5|', 'd4|Take the center.', 'Nf6|', 'Nf3|Develop.', 'c6|', 'Bc4|Active bishop, ready to castle.'] },
    ],
  },
  {
    id: 'london', name: 'London System', side: 'w', versus: 'after 1.d4',
    blurb: 'The same reliable setup against almost anything. Great when you want to spend your time on the middlegame.',
    plan: ['Pawns on d4, e3 and c3 form a pyramid.', 'Bishop out to f4 before you play e3.', 'Put a knight on e5 and start an attack on the king.'],
    lines: [
      { id: 'london-main', name: 'The classic setup', after: 'The pyramid is built. Look for Ne5 and f4, or a push with e4.', moves: [
        'd4|Take the center. The queen already protects this pawn.', 'd5|', 'Bf4|Get the bishop out before the e-pawn locks it in.', 'Nf6|', 'e3|Open the way for the other bishop.', 'e6|', 'Nf3|Develop and watch e5.', 'Bd6|Black offers a trade.',
        'Bg3|Let Black trade if they want. You would recapture with the h-pawn and open a file for the rook.', 'O-O|', 'Bd3|Points at h7, right next to the king.', 'c5|', 'c3|Holds the pyramid together.', 'Nc6|', 'Nbd2|Supports e4 and does not block the c-pawn.'] },
      { id: 'london-qb6', name: 'When Black plays ...Qb6', after: 'The queens face each other and you are comfortable. If Black trades, your a-file opens.', moves: [
        'd4|Take the center.', 'd5|', 'Bf4|Bishop out first.', 'c5|', 'e3|Support d4.', 'Nc6|', 'c3|Support it again.', 'Qb6|The usual annoying move, hitting b2.', 'Qb3|Meet it head on. b2 is safe and a trade suits you.'] },
      { id: 'london-kid', name: 'Against the kingside fianchetto', after: 'Your setup has not changed. That is the charm of the London.', moves: [
        'd4|Take the center.', 'Nf6|', 'Bf4|Bishop out.', 'g6|', 'e3|', 'Bg7|', 'Nf3|', 'O-O|', 'Be2|Modest here, because g6 already blocks the d3 diagonal.', 'd6|', 'O-O|Castle, then use the queenside.'] },
    ],
  },
  {
    id: 'e5-black', name: 'Meeting 1.e4 with 1...e5', side: 'b', versus: 'after 1.e4',
    blurb: 'Classical chess as Black: an equal share of the center and quick development.',
    plan: ['Knights to c6 and f6, bishop to c5 or e7, castle.', 'Keep e5 protected at all times.', 'Look for the ...d5 break. When it works, your problems are solved.'],
    lines: [
      { id: 'black-italian', name: 'Against the Italian', after: 'You have equalized. Watch for ...Ba7, ...h6 and ...Re8.', moves: [
        'e4|', 'e5|Claim your share of the center.', 'Nf3|White attacks e5.', 'Nc6|Protect it with a developing move.', 'Bc4|', 'Bc5|Active bishop, looking at f2.', 'c3|White wants d4.', 'Nf6|Attack e4 so White has to respond.', 'd3|', 'd6|Protect e5 and free the c8 bishop.', 'O-O|', 'O-O|King safe.', 'Re1|', 'a6|Makes a retreat on a7 so the bishop is never trapped.'] },
      { id: 'black-ruy', name: 'Against the Ruy Lopez', after: 'A famous, healthy position that strong players still use.', moves: [
        'e4|', 'e5|', 'Nf3|', 'Nc6|', 'Bb5|Pressure on the knight that guards e5.', 'a6|Ask the bishop a question.', 'Ba4|', 'Nf6|Attack e4.', 'O-O|', 'Be7|Prepare to castle.', 'Re1|Now e5 is really threatened.', 'b5|Push the bishop away first.', 'Bb3|', 'd6|Protect e5 for good.', 'c3|', 'O-O|'] },
      { id: 'black-scotch', name: 'Against the Scotch', after: 'All your pieces are active and d4 is under pressure.', moves: [
        'e4|', 'e5|', 'Nf3|', 'Nc6|', 'd4|', 'exd4|Take, otherwise White gets a big center.', 'Nxd4|', 'Bc5|Hit the knight straight away.', 'Be3|', 'Qf6|Add a second attacker to d4. Here the early queen has a real job.', 'c3|', 'Nge7|Develop without blocking the queen.'] },
      { id: 'anti-scholar', name: 'Stop the four-move checkmate', after: 'White\'s queen is misplaced and you are developing for free. This is how you beat it every time.', moves: [
        'e4|', 'e5|', 'Qh5|The queen attacks e5 and eyes f7.', 'Nc6|Protect e5 first.', 'Bc4|Now Qxf7 would be mate!', 'g6|Block the queen and attack it.', 'Qf3|It threatens f7 again.', 'Nf6|Block again, and develop.', 'Ne2|', 'Bg7|Your king is about to be perfectly safe.'] },
      { id: 'anti-fried', name: 'Avoid the Fried Liver', after: 'You gave a pawn and got a big lead in development with White\'s pieces going backwards.', moves: [
        'e4|', 'e5|', 'Nf3|', 'Nc6|', 'Bc4|', 'Nf6|', 'Ng5|Two attackers on f7.', 'd5|The only good answer. Cut the bishop off.', 'exd5|', 'Na5|Do not recapture! Nxd5 allows the famous sacrifice on f7. Attack the bishop.', 'Bb5+|', 'c6|Block and open lines.', 'dxc6|', 'bxc6|', 'Be2|', 'h6|Chase the knight.', 'Nf3|', 'e4|Chase it again.'] },
    ],
  },
  {
    id: 'caro-black', name: 'Caro-Kann Defense', side: 'b', versus: 'after 1.e4',
    blurb: 'Rock solid. You get a strong center without locking in your light-squared bishop.',
    plan: ['Get the c8 bishop out before playing ...e6.', 'Strike at White\'s center with ...c5.', 'Trade pieces when you can. Your pawns are good in the endgame.'],
    lines: [
      { id: 'caro-adv', name: 'Advance variation', after: 'Your bishop is outside the chain and ...c5 is coming.', moves: [
        'e4|', 'c6|Prepare ...d5 with a pawn ready to recapture.', 'd4|', 'd5|Challenge the center.', 'e5|White grabs space.', 'Bf5|The key move. Out before ...e6.', 'Nf3|', 'e6|Now lock the chain.', 'Be2|', 'Nd7|Support ...c5.', 'O-O|', 'Ne7|Flexible. It can go to g6 or c6.'] },
      { id: 'caro-ex', name: 'Exchange variation', after: 'All your pieces have good squares.', moves: [
        'e4|', 'c6|', 'd4|', 'd5|', 'exd5|', 'cxd5|Recapture toward the center.', 'Bd3|', 'Nc6|Attack d4.', 'c3|', 'Nf6|', 'Bf4|', 'Bg4|Bishop out before ...e6, as always.'] },
      { id: 'caro-classical', name: 'Classical variation', after: 'A trusted main line. Follow with ...Ngf6, ...e6 and castling.', moves: [
        'e4|', 'c6|', 'd4|', 'd5|', 'Nc3|', 'dxe4|Give up the center pawn to free your game.', 'Nxe4|', 'Bf5|Develop and hit the knight.', 'Ng3|', 'Bg6|Tuck the bishop away safely.', 'h4|White wants to trap it with h5.', 'h6|Give it a home on h7.', 'Nf3|', 'Nd7|Stops Ne5.'] },
    ],
  },
  {
    id: 'qgd', name: 'Queen\'s Gambit Declined', side: 'b', versus: 'after 1.d4',
    blurb: 'A dependable answer to 1.d4 that also covers the London.',
    plan: ['Hold d5 firmly and castle.', 'Free your game with ...c5.', 'Solve the c8 bishop with ...b6 and ...Bb7.'],
    lines: [
      { id: 'qgd-main', name: 'Main line', after: 'Solid as a wall. ...Bb7 and ...c5 come next.', moves: [
        'd4|', 'd5|Take your share of the center.', 'c4|The gambit. White tempts your pawn away.', 'e6|Decline and hold d5.', 'Nc3|', 'Nf6|Extra protection for d5.', 'Bg5|', 'Be7|Break the pin.', 'e3|', 'O-O|King safe.', 'Nf3|', 'h6|Ask the bishop to decide.', 'Bh4|', 'b6|The c8 bishop will live on b7.'] },
      { id: 'qgd-london', name: 'Against the London', after: 'You are fully equal, and ...c5 puts pressure on White\'s pyramid.', moves: [
        'd4|', 'd5|', 'Bf4|', 'Nf6|Develop.', 'e3|', 'c5|Strike at the center right away.', 'c3|', 'Nc6|Pressure on d4.', 'Nf3|', 'e6|', 'Nbd2|', 'Bd6|Challenge the London bishop.', 'Bg3|', 'O-O|'] },
    ],
  },
]

export const RULES = [
  ['Take the center', 'Start with a pawn on e4, d4, e5 or d5. Pieces in the middle reach everything.'],
  ['Develop with purpose', 'Knights and bishops first. Move each piece once before moving any piece twice.'],
  ['Castle early', 'By move eight if you can. An open center with a king in it loses games.'],
  ['Keep the queen home', 'She gets chased around by cheaper pieces when she leaves too soon.'],
  ['Connect the rooks', 'When only king and rooks are on the back rank, the opening is over.'],
]
