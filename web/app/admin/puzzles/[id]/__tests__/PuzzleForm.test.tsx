import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api, AdminPuzzle } from '@/lib/api';
import PuzzleForm from '../PuzzleForm';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/api', () => ({ api: { admin: { updatePuzzle: vi.fn() } } }));
afterEach(cleanup);

it('sends an explicit empty hint when the editor clears it', async () => {
    const puzzle: AdminPuzzle = {
        id: 1,
        puzzle_date: '2026-01-01',
        puzzle_type: 'word',
        puzzle_name: 'Test puzzle',
        question: 'Question',
        answer: 'Answer',
        hint: 'Old hint',
        has_hint: true,
        total_hints: 1,
        puzzle_number: 1,
    };
    vi.mocked(api.admin.updatePuzzle).mockResolvedValue({ ...puzzle, hint: null });
    render(<PuzzleForm puzzle={puzzle} />);
    await userEvent.clear(screen.getByDisplayValue('Old hint'));
    await userEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await waitFor(() =>
        expect(api.admin.updatePuzzle).toHaveBeenCalledWith(
            1,
            expect.objectContaining({ hint: '' })
        )
    );
    const payload = vi.mocked(api.admin.updatePuzzle).mock.calls[0][1];
    expect(JSON.parse(JSON.stringify(payload))).toHaveProperty('hint', '');
});
