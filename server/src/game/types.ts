export type Suit = '♠' | '♥' | '♦' | '♣';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';

export interface Card {
    suit: Suit;
    rank: Rank;
    value: number;
    id: string; // Unique ID for React keys etc
}

export interface Player {
    id: string;
    name: string;
    isBot: boolean;
    score: number;
}

export interface Bid {
    winner: string | null;
    amount: number;
    trump: Suit | null;
    currentBidderIndex: number;
    passes: number;
    maxBid: number;
    movesCount: number;
}

export interface TrickCard {
    card: Card;
    playerId: string;
}

export interface GameState {
    players: string[];
    hands: Record<string, Card[]>;
    table: TrickCard[];
    currentTurn: string;
    bid: Bid;
    phase: 'BIDDING' | 'SELECT_TRUMP' | 'PLAYING' | 'SCORING' | 'GAME_OVER';
    tricksWon: Record<string, number>;
    trumpBroken: boolean;
    totalRounds: number;
    currentRound: number;
    scores: Record<string, number>;
}
