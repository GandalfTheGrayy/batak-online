import { Card, GameState, Player, Suit, Rank, TrickCard } from './types.js';

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const VALUES: Record<Rank, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14 };

export function generateDeck(): Card[] {
    const deck: Card[] = [];
    for (const suit of SUITS) {
        for (const rank of RANKS) {
            deck.push({
                suit,
                rank,
                value: VALUES[rank],
                id: `${suit}${rank}`
            });
        }
    }
    // Shuffle
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

export function dealInitial(playerIds: string[], deck: Card[], totalRounds: number, currentRound: number, currentScores: Record<string, number>): GameState {
    const hands: Record<string, Card[]> = {};
    const tricksWon: Record<string, number> = {};

    // Batak: Deal 13 to each of 4 players
    playerIds.forEach((pid, i) => {
        hands[pid] = deck.slice(i * 13, (i + 1) * 13);
        hands[pid].sort((a, b) => {
            if (a.suit !== b.suit) return SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit);
            return b.value - a.value;
        });
        tricksWon[pid] = 0;
    });

    const firstBidderIndex = (currentRound - 1 + 1) % 4; // Start at P1 for Round 1

    return {
        players: playerIds,
        hands,
        table: [],
        currentTurn: playerIds[firstBidderIndex],
        bid: {
            winner: null,
            amount: 0,
            trump: null,
            currentBidderIndex: firstBidderIndex,
            passes: 0,
            maxBid: 4,
            movesCount: 0
        },
        phase: 'BIDDING',
        tricksWon,
        trumpBroken: false,
        totalRounds,
        currentRound,
        scores: currentScores
    };
}

export function isValidMove(card: Card, hand: Card[], table: TrickCard[], trumpSuit: Suit | null, trumpBroken: boolean): boolean {
    // 1. First card of trick (Leading)
    if (table.length === 0) {
        // "Koz Çıkma Yasağı": Cannot lead trump unless trumpBroken OR hand contains ONLY trump.

        // If leading with Trump...
        if (trumpSuit && card.suit === trumpSuit) {
            // If trumps are NOT broken...
            if (!trumpBroken) {
                // Check if player has ANY other suit
                const hasNonTrump = hand.some(c => c.suit !== trumpSuit);
                if (hasNonTrump) {
                    // You have other cards, you CANNOT lead trump.
                    return false;
                }
                // If you only have trumps, you are allowed (forced).
                return true;
            }
            // If trumps are broken, you can lead trump.
            return true;
        }
        // If leading with non-trump, always allowed.
        return true;
    }

    const leadCard = table[0].card;
    const leadSuit = leadCard.suit;

    // 2. Must follow suit
    const hasLeadSuit = hand.some(c => c.suit === leadSuit);
    if (hasLeadSuit) {
        if (card.suit !== leadSuit) return false;

        // Strict Raise Obligation (Lead Suit)
        // User Rule: "Oynanan renkte yükseltme zorunluluğu"
        const cardsOnTable = table.filter(t => t.card.suit === leadSuit);
        if (cardsOnTable.length > 0) {
            const maxLeadVal = Math.max(...cardsOnTable.map(t => t.card.value));

            // If my played card doesn't beat the table...
            if (card.value <= maxLeadVal) {
                // ...check if I COULD have beaten it
                const canBeat = hand.some(c => c.suit === leadSuit && c.value > maxLeadVal);
                if (canBeat) return false; // Must play bigger
            }
        }

        return true;
    }

    // 3. Void of lead suit -> MUST TRUMP (Çakma Zorunluluğu)
    if (!trumpSuit) return true; // No trump decided? Should not happen playing.

    const hasTrump = hand.some(c => c.suit === trumpSuit);

    if (hasTrump) {
        if (card.suit !== trumpSuit) {
            // Player has trump but played something else on a non-lead-suit turn.
            // Rule: "Yere atılan sembolden elinizde yoksa, Koz atmak (Çakmak) zorundasınız."
            // Exception: If you have NO trumps either? Handled by !hasTrump check below.
            return false;
        }

        // 4. Over-Trump Rule
        // "Elinizde yerdeki kozdan daha büyük bir koz varsa, büyütmek zorundasınız."
        // "Elinizde yerdeki kozdan daha büyük koz yoksa, yine de elinizdeki küçük kozu atmak zorundasınız."

        const trumpsOnTable = table.filter(tc => tc.card.suit === trumpSuit);
        if (trumpsOnTable.length > 0) {
            const maxTrumpVal = Math.max(...trumpsOnTable.map(t => t.card.value));

            // Check if I can beat it
            const canOverTrump = hand.some(c => c.suit === trumpSuit && c.value > maxTrumpVal);

            if (canOverTrump) {
                if (card.value > maxTrumpVal) return true;
                return false; // Must beat it
            } else {
                return true; // Use any trump (forced to under-trump, which is allowed/forced)
            }
        }

        return true; // First to trump this trick
    }

    // Void of lead suit AND void of trump -> Play anything
    return true;
}

export function determineTrickWinner(table: TrickCard[], trumpSuit: Suit | null): string {
    if (table.length === 0) return '';

    const leadSuit = table[0].card.suit;
    let winner = table[0];

    for (let i = 1; i < table.length; i++) {
        const current = table[i];

        if (current.card.suit === trumpSuit && winner.card.suit !== trumpSuit) {
            winner = current;
            continue;
        }
        if (current.card.suit === trumpSuit && winner.card.suit === trumpSuit) {
            if (current.card.value > winner.card.value) winner = current;
            continue;
        }
        if (winner.card.suit === leadSuit && current.card.suit === leadSuit) {
            if (current.card.value > winner.card.value) winner = current;
            continue;
        }
    }
    return winner.playerId;
}

export function nextIndex(playerIds: string[], currentId: string): number {
    const idx = playerIds.indexOf(currentId);
    return (idx + 1) % playerIds.length;
}

export function calculateScores(
    bidWinnerId: string,
    bidAmount: number,
    tricksWon: Record<string, number>,
    players: string[]
): Record<string, number> {
    const roundScores: Record<string, number> = {};

    players.forEach(pid => {
        const taken = tricksWon[pid] || 0;
        let score = 0;

        if (pid === bidWinnerId) {
            // Bidder
            if (taken >= bidAmount) {
                score = taken * 10;
            } else {
                score = bidAmount * -10; // Ceza
            }
        } else {
            // Others
            if (taken === 0) {
                // "Yan Batış/Çizilme": İhale bedeli kadar ceza
                // Assuming "İhale bedeli" means the Bid Amount (positive value) applied as penalty? 
                // "İhale Sayısı x -10" usually means standard sinking.
                // User said: "İhaleyi alan kişinin ihale bedeli kadar cez" -> Interpretation: Bid Winner's Bid * -10? 
                // Usually regular batak rule: taken 0 => -Bid.
                // Or taken 0 => -100 fixed?
                // Let's use: -1 * (Bidder's Bid * 10)? Or just -Bid?
                // Standard Batak: If Bid is 5, sinking penalty is 50.
                // Let's assume penalty is Bid * 10.
                score = bidAmount * -10;
            } else {
                score = taken * 10;
            }
        }
        roundScores[pid] = score;
    });

    return roundScores;
}
