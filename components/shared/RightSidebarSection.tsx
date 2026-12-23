import type { ReactNode } from "react";

interface RightSidebarSectionProps {
  title: string;
  children?: ReactNode;
}

const RightSidebarSection = ({ title, children }: RightSidebarSectionProps) => {
  return (
    <div className="flex flex-1 flex-col gap-3 rounded-xl border border-dark-4 bg-dark-3/60 p-3 xl:p-4">
      <h3 className="leading-snug text-light-1 md:text-subtle-semibold lg:text-small-semibold xl:text-base-semibold">
        {title}
      </h3>
      <div className="flex flex-col gap-2 text-small-regular text-light-3">
        {children ?? (
          <p className="text-subtle-medium text-light-4">Coming soon</p>
        )}
      </div>
    </div>
  );
};

export default RightSidebarSection;
