/** Visible rule conflicts only; never compare entries to a solution. */
export function sudokuConflicts(digits: readonly string[]): string[] {
    const conflicts = Array.from({ length: 81 }, () => [] as string[]);
    if (digits.length !== 81) return conflicts.map(() => '');
    for (let unit = 0; unit < 9; unit++) {
        const groups = [
            { name: `row ${unit + 1}`, cells: Array.from({ length: 9 }, (_, i) => unit * 9 + i) },
            {
                name: `column ${unit + 1}`,
                cells: Array.from({ length: 9 }, (_, i) => i * 9 + unit),
            },
            {
                name: `box ${unit + 1}`,
                cells: Array.from(
                    { length: 9 },
                    (_, i) =>
                        Math.floor(unit / 3) * 27 + (unit % 3) * 3 + Math.floor(i / 3) * 9 + (i % 3)
                ),
            },
        ];
        for (const { name, cells } of groups) {
            const positions = new Map<string, number[]>();
            for (const cell of cells) {
                const digit = digits[cell];
                if (!/^[1-9]$/.test(digit)) continue;
                const indices = positions.get(digit) ?? [];
                indices.push(cell);
                positions.set(digit, indices);
            }
            for (const [digit, indices] of positions) {
                if (indices.length < 2) continue;
                for (const cell of indices) conflicts[cell].push(`Duplicate ${digit} in ${name}.`);
            }
        }
    }
    return conflicts.map((messages) => messages.join(' '));
}

const ALL_DIGITS = 0x3fe;

/** Count up to two solutions; reject conflicting givens before searching. */
export function countSudokuSolutions(value: string): number {
    if (!/^[0-9]{81}$/.test(value)) return 0;
    const grid = [...value].map(Number);
    const rows = Array<number>(9).fill(0);
    const cols = Array<number>(9).fill(0);
    const boxes = Array<number>(9).fill(0);
    const boxFor = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
    for (let i = 0; i < 81; i++) {
        if (!grid[i]) continue;
        const bit = 1 << grid[i];
        const r = Math.floor(i / 9),
            c = i % 9,
            b = boxFor(i);
        if ((rows[r] | cols[c] | boxes[b]) & bit) return 0;
        rows[r] |= bit;
        cols[c] |= bit;
        boxes[b] |= bit;
    }
    function search(limit: number): number {
        let cell = -1,
            candidates = 0,
            best = 10;
        for (let i = 0; i < 81; i++) {
            if (grid[i]) continue;
            const mask = ALL_DIGITS & ~(rows[Math.floor(i / 9)] | cols[i % 9] | boxes[boxFor(i)]);
            let count = 0;
            for (let bits = mask; bits; bits &= bits - 1) count++;
            if (!count) return 0;
            if (count < best) {
                cell = i;
                candidates = mask;
                best = count;
                if (count === 1) break;
            }
        }
        if (cell === -1) return 1;
        const r = Math.floor(cell / 9),
            c = cell % 9,
            b = boxFor(cell);
        let total = 0;
        for (let digit = 1; digit <= 9 && total < limit; digit++) {
            const bit = 1 << digit;
            if (!(candidates & bit)) continue;
            grid[cell] = digit;
            rows[r] |= bit;
            cols[c] |= bit;
            boxes[b] |= bit;
            total += search(limit - total);
            rows[r] ^= bit;
            cols[c] ^= bit;
            boxes[b] ^= bit;
            grid[cell] = 0;
        }
        return total;
    }
    return search(2);
}

function shuffle<T>(values: T[]): T[] {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

/** Remove clues only when uniqueness is preserved. May retain more than requested. */
export function generateSudoku(targetClues = 36): { grid: string; answer: string } {
    if (!Number.isInteger(targetClues) || targetClues < 17 || targetClues > 81) {
        throw new Error('Clue count must be an integer from 17 to 81.');
    }
    const order = () =>
        shuffle([0, 1, 2]).flatMap((band) => shuffle([0, 1, 2]).map((i) => band * 3 + i));
    const rows = order(),
        cols = order(),
        digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const answer = rows
        .flatMap((r) => cols.map((c) => digits[(r * 3 + Math.floor(r / 3) + c) % 9]))
        .join('');
    const grid = [...answer];
    let clues = 81;
    for (const i of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
        if (clues <= targetClues) break;
        const digit = grid[i];
        grid[i] = '0';
        if (countSudokuSolutions(grid.join('')) === 1) clues--;
        else grid[i] = digit;
    }
    return { grid: grid.join(''), answer };
}
