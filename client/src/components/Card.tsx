import React from 'react';
import clsx from 'clsx';
import './Card.css';

interface CardProps {
    suit: string; // ♠, ♥, ♦, ♣
    rank: string; // 2-10, J, Q, K, A
    style?: 'Classic' | 'Modern';
    onClick?: () => void;
    isSelected?: boolean;
    isPlayable?: boolean;
    className?: string;
}

const Card: React.FC<CardProps> = ({
    suit,
    rank,
    style = 'Classic',
    onClick,
    isSelected,
    isPlayable = true,
    className
}) => {
    const getSuitPrefix = (s: string) => {
        switch (s) {
            case '♠': return 's';
            case '♥': return 'h';
            case '♦': return 'd';
            case '♣': return 'c';
            default: return '';
        }
    };

    const getRankSuffix = (r: string) => {
        const rankMap: { [key: string]: string } = {
            'A': '01',
            '2': '02',
            '3': '03',
            '4': '04',
            '5': '05',
            '6': '06',
            '7': '07',
            '8': '08',
            '9': '09',
            '10': '10',
            'J': '11',
            'Q': '12',
            'K': '13'
        };
        return rankMap[r] || '01';
    };

    const imagePath = `/cards/${style}/${getSuitPrefix(suit)}${getRankSuffix(rank)}.png`;

    return (
        <div
            className={clsx(
                'card',
                isSelected && 'selected',
                !isPlayable && 'unplayable',
                className
            )}
            onClick={isPlayable ? onClick : undefined}
        >
            <div className="card-face">
                <img src={imagePath} alt={`${rank}${suit}`} className="card-image" onError={(e) => e.currentTarget.style.display = 'none'} />
                <span className={clsx('card-text-fallback', suit === '♥' || suit === '♦' ? 'red' : 'black')}>
                    {rank}{suit}
                </span>
            </div>
        </div>
    );
};

export default Card;
