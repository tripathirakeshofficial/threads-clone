interface SearchPaginationProps {
  currentPage: number;
  totalPages: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
}

const SearchPagination = ({
  currentPage,
  totalPages,
  isLoading,
  onPageChange,
}: SearchPaginationProps) => {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <div className="flex items-center justify-between border-t border-dark-4 pt-5">
      <button
        type="button"
        disabled={currentPage <= 1 || isLoading}
        onClick={() => onPageChange(currentPage - 1)}
        className="rounded-lg border border-dark-4 px-4 py-2 text-sm text-light-1 transition hover:bg-dark-3 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Previous
      </button>

      <span className="text-xs text-gray-500">
        Page {currentPage} of {totalPages}
      </span>

      <button
        type="button"
        disabled={currentPage >= totalPages || isLoading}
        onClick={() => onPageChange(currentPage + 1)}
        className="rounded-lg border border-dark-4 px-4 py-2 text-sm text-light-1 transition hover:bg-dark-3 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Next
      </button>
    </div>
  );
};

export default SearchPagination;
