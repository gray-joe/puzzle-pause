import Link from 'next/link';
import { hrefWithPage, PageSearchParams } from '@/lib/pagination';

type Props = {
    basePath: string;
    params: PageSearchParams;
    page: number;
    hasNextPage: boolean;
};

export default function PaginationControls({ basePath, params, page, hasNextPage }: Props) {
    if (page <= 1 && !hasNextPage) return null;

    return (
        <nav className="sage-admin-pagination" aria-label="Pagination">
            {page > 1 ? (
                <Link href={hrefWithPage(basePath, params, page - 1)} className="sage-secondary">
                    Previous
                </Link>
            ) : (
                <span />
            )}
            {hasNextPage && (
                <Link href={hrefWithPage(basePath, params, page + 1)} className="sage-secondary">
                    Next
                </Link>
            )}
        </nav>
    );
}
