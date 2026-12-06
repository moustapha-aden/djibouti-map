import { ContestFooter } from "@/components/contest/ContestFooter";
import { ContestHeader } from "@/components/contest/ContestHeader";

/** Public pages of the contest: site header and footer (flag, photo credits). */
export default function ContestSiteLayout({ children }: LayoutProps<"/patrimoine">) {
  return (
    <>
      <ContestHeader />
      <main className="flex-1">{children}</main>
      <ContestFooter />
    </>
  );
}
