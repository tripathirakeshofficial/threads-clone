import SearchResults from "@/components/search/SearchResults";

type SearchTab = "top" | "people" | "usernames" | "threads";

interface SearchPageProps {
  searchParams: Promise<{
    q?: string;
    tab?: string;
    page?: string;
  }>;
}

const parseTab = (value?: string): SearchTab => {
  const validTabs: SearchTab[] = ["top", "people", "usernames", "threads"];

  return validTabs.includes(value as SearchTab)
    ? (value as SearchTab)
    : "top";
};

const parsePage = (value?: string) => {
  const page = Number(value);

  return Number.isSafeInteger(page) && page > 0 && page <= 1000
    ? page
    : 1;
};

const SearchPage = async ({ searchParams }: SearchPageProps) => {
  const params = await searchParams;

  const query = typeof params.q === "string" ? params.q : "";

  return (
    <section>
      <h1 className="head-text text-left">Search</h1>

      <div className="mt-6">
        <SearchResults
          initialQuery={query}
          initialTab={parseTab(params.tab)}
          initialPage={parsePage(params.page)}
        />
      </div>
    </section>
  );
};

export default SearchPage;
