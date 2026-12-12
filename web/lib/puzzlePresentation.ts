const puzzleLabels: Record<string, string> = {
    'word-ladder-v2': 'Word Ladder',
    choice: 'Multiple Choice',
    ladder: 'Word Ladder',
    match: 'Match Pairs',
    numgrid: 'Number Grid',
    order: 'Put in Order',
    wordsearch: 'Word Search',
};

export function puzzleTypeLabel(type: string) {
    return (
        puzzleLabels[type] ??
        type
            .split('-')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ')
    );
}

export function formatPuzzleDate(date: string, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
        new Date(`${date}T12:00:00Z`)
    );
}
